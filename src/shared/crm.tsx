// CRM (customers, leads, follow-ups) and Tasks: shared by every industry.
import { useState } from 'react'
import { Link } from 'react-router-dom'
import { api } from '../lib/api'
import { errMsg, fmtDate, pkr } from '../lib/format'
import { useCompany } from '../lib/session'
import { useLoad } from '../lib/useLoad'
import { Alert, Badge, PageHead, Spinner } from '../components/ui'
import { register, num } from '../generic/registry'
import { todayIso } from '../school/data'
import { tr } from '../i18n'
import type { Rec } from '../generic/types'
import { BarList, ChartCard, rsShort } from '../components/charts'
import { isSchool } from '../industries'
import { AdmissionsBoard } from './admissions'

/** The /crm page: schools get admissions, every other business gets the sales pipeline. */
export function CrmHome() {
  const { company } = useCompany()
  return isSchool(company) ? <AdmissionsBoard /> : <Pipeline />
}

const today = () => todayIso()
export const STAGES = [
  { value: 'lead', label: 'New lead', tone: 'grey' as const }, { value: 'contacted', label: 'Contacted', tone: 'navy' as const },
  { value: 'quote', label: 'Quotation sent', tone: 'amber' as const }, { value: 'won', label: 'Customer (won)', tone: 'green' as const }, { value: 'lost', label: 'Lost', tone: 'red' as const },
]
export const TASK = [{ value: 'todo', label: 'To do', tone: 'grey' as const }, { value: 'doing', label: 'In progress', tone: 'navy' as const }, { value: 'done', label: 'Done', tone: 'green' as const }]
const PRIO = [{ value: 'high', label: 'High', tone: 'red' as const }, { value: 'normal', label: 'Normal', tone: 'grey' as const }, { value: 'low', label: 'Low', tone: 'grey' as const }]

register(
  {
    key: 'crm_contacts', title: 'Customers & leads', one: 'contact', label: 'name', order: 'name', needs: ['crm_followups'],
    sub: (r) => [r.company_name, r.city].filter(Boolean).join(' · '),
    fields: [
      { key: 'name', label: 'Name', required: true }, { key: 'company_name', label: 'Business / organisation', list: true }, { key: 'phone', label: 'Phone', type: 'phone', list: true },
      { key: 'city', label: 'City' }, { key: 'source', label: 'Source', type: 'select', filter: true, options: ['Walk-in', 'Phone call', 'WhatsApp', 'Facebook', 'Referral', 'Website'].map((v) => ({ value: v, label: v })) },
      { key: 'stage', label: 'Stage', type: 'select', options: STAGES, list: true, filter: true, default: 'lead' }, { key: 'value', label: 'Expected business', type: 'money', list: true },
      { key: 'owner', label: 'Handled by' }, { key: 'need', label: 'What they need', type: 'textarea', wide: true },
    ],
    cols: [{ label: 'Next follow-up', render: (r, c) => { const f = (c.crm_followups ?? []).filter((x) => x.contact_id === r.id && !x.done).sort((a, b) => String(a.due).localeCompare(String(b.due)))[0]; return f ? <Badge tone={String(f.due) < today() ? 'red' : 'grey'}>{fmtDate(String(f.due))}</Badge> : '' } }],
    kpis: (rows, c) => [
      { label: 'Open leads', value: String(rows.filter((r) => ['lead', 'contacted', 'quote'].includes(String(r.stage))).length), foot: pkr(rows.filter((r) => ['lead', 'contacted', 'quote'].includes(String(r.stage))).reduce((s, r) => s + num(r.value), 0)) },
      { label: 'Customers', value: String(rows.filter((r) => r.stage === 'won').length) },
      { label: 'Follow-ups overdue', value: String((c.crm_followups ?? []).filter((f) => !f.done && String(f.due) < today()).length), tone: 'red', to: '/crm' },
    ],
    children: [{ entity: 'crm_followups', fk: 'contact_id', title: 'Follow-ups and notes' }],
    actions: [{ label: 'Sales pipeline', to: '/crm' }],
  },
  {
    key: 'crm_followups', title: 'Follow-ups', one: 'follow-up', label: 'note', order: 'due', needs: ['crm_contacts'],
    fields: [{ key: 'contact_id', label: 'Contact', type: 'ref', ref: 'crm_contacts', required: true, list: true }, { key: 'due', label: 'Due', type: 'date', default: today, list: true }, { key: 'kind', label: 'Type', type: 'select', list: true, options: ['Call', 'Visit', 'WhatsApp', 'Send quotation', 'Meeting'].map((v) => ({ value: v, label: v })), default: 'Call' }, { key: 'note', label: 'Note', required: true, list: true, wide: true }, { key: 'done', label: 'Done', type: 'bool', list: true }],
  },
  {
    key: 'tasks', title: 'Tasks', one: 'task', label: 'title', order: 'due',
    sub: (r) => `${r.assigned_to ?? ''} · ${fmtDate(String(r.due))}`,
    fields: [{ key: 'title', label: 'Task', required: true, wide: true }, { key: 'assigned_to', label: 'Assigned to', list: true, filter: true }, { key: 'due', label: 'Due date', type: 'date', default: today, list: true }, { key: 'priority', label: 'Priority', type: 'select', options: PRIO, default: 'normal', list: true, filter: true }, { key: 'status', label: 'Status', type: 'select', options: TASK, default: 'todo', list: true, filter: true }, { key: 'notes', label: 'Notes', type: 'textarea', wide: true }],
    actions: [{ label: 'Task board', to: '/tasks' }],
  },
)

function Pipeline() {
  const { company } = useCompany()
  const cid = company.id
  const [tick, setTick] = useState(0)
  const [err, setErr] = useState('')
  const { data, error, loading } = useLoad(async () => {
    const [contacts, follow] = await Promise.all([api.t.list<Rec>('crm_contacts', cid), api.t.list<Rec>('crm_followups', cid, { order: 'due' })])
    return { contacts, follow }
  }, [cid, tick])
  if (loading && !data) return <Spinner />
  if (error) return <Alert>{error}</Alert>
  const move = async (r: Rec, dir: 1 | -1) => {
    const i = STAGES.findIndex((s) => s.value === r.stage)
    const next = STAGES[Math.min(STAGES.length - 1, Math.max(0, i + dir))]
    try { await api.t.update('crm_contacts', r.id, { stage: next.value }); setTick((t) => t + 1) } catch (e) { setErr(errMsg(e)) }
  }
  const due = data!.follow.filter((f) => !f.done && String(f.due) <= today())
  const nameOf = (id: unknown) => String(data!.contacts.find((c) => c.id === id)?.name ?? '')
  const open = data!.contacts.filter((c) => ['lead', 'contacted', 'quote'].includes(String(c.stage)))
  return (
    <>
      <PageHead title={tr('Sales pipeline (CRM)')} sub={tr('Every customer and lead, from first call to won. Move cards along as the deal moves.')}
        actions={<><Link to="/x/crm_contacts" className="btn btn-ghost">{tr('List view')}</Link><Link to="/x/crm_contacts?new=1" className="btn btn-primary">+ {tr('New lead')}</Link></>} />
      {err && <Alert>{err}</Alert>}
      <div className="chart-row">
        <ChartCard title="Deal value at each stage" sub={`${tr('Open deals')}: ${pkr(open.reduce((s, r) => s + num(r.value), 0))}`}>
          <BarList rows={STAGES.map((s) => ({ key: s.value, label: tr(s.label), value: data!.contacts.filter((c) => c.stage === s.value).reduce((t, c) => t + num(c.value), 0) }))} fmt={rsShort} />
        </ChartCard>
        <ChartCard title="Where leads come from">
          <BarList rows={[...new Set(data!.contacts.map((c) => String(c.source ?? '')).filter(Boolean))].map((src) => ({ label: tr(src), value: data!.contacts.filter((c) => c.source === src).length })).sort((a, b) => b.value - a.value)} />
        </ChartCard>
      </div>
      {due.length > 0 && (
        <div className="card due-card">
          <strong>{tr('Follow up today')} ({due.length})</strong>
          {due.slice(0, 6).map((f) => (
            <div key={f.id} className="due-row">
              <Badge tone={String(f.due) < today() ? 'red' : 'amber'}>{tr(String(f.kind))}</Badge>
              <Link to={`/x/crm_contacts/${f.contact_id}`}>{nameOf(f.contact_id)}</Link>
              <span className="muted">{String(f.note)}</span>
              <button className="btn btn-sm btn-ghost" onClick={async () => { await api.t.update('crm_followups', f.id, { done: true }); setTick((t) => t + 1) }}>{tr('Done')}</button>
            </div>
          ))}
        </div>
      )}
      <div className="board board-5">
        {STAGES.map((s) => {
          const list = data!.contacts.filter((c) => c.stage === s.value)
          return (
            <div key={s.value} className="board-col">
              <h3>{tr(s.label)} <span className="muted">({list.length})</span></h3>
              {list.slice(0, 30).map((c) => (
                <div key={c.id} className="board-card">
                  <Link to={`/x/crm_contacts/${c.id}`}><strong>{String(c.name)}</strong></Link>
                  {!!c.company_name && <small className="muted">{String(c.company_name)}</small>}
                  {num(c.value) > 0 && <span>{pkr(num(c.value))}</span>}
                  <div className="row-actions">
                    {s.value !== 'lead' && <button className="btn btn-sm btn-ghost" onClick={() => move(c, -1)} aria-label="Back">‹</button>}
                    {s.value !== 'lost' && s.value !== 'won' && <button className="btn btn-sm btn-ghost" onClick={() => move(c, 1)}>{tr('Next')} ›</button>}
                  </div>
                </div>
              ))}
            </div>
          )
        })}
      </div>
    </>
  )
}

export function TaskBoard() {
  const { company } = useCompany()
  const cid = company.id
  const [tick, setTick] = useState(0)
  const [who, setWho] = useState('')
  const { data, error, loading } = useLoad(() => api.t.list<Rec>('tasks', cid, { order: 'due' }), [cid, tick])
  if (loading && !data) return <Spinner />
  if (error) return <Alert>{error}</Alert>
  const people = [...new Set(data!.map((t) => String(t.assigned_to ?? '')).filter(Boolean))].sort()
  const rows = data!.filter((t) => !who || t.assigned_to === who)
  const set = async (t: Rec, status: string) => { await api.t.update('tasks', t.id, { status }); setTick((x) => x + 1) }
  return (
    <>
      <PageHead title={tr('Tasks')} sub={`${rows.filter((t) => t.status !== 'done' && String(t.due) < today()).length} ${tr('overdue')}`}
        actions={<><select style={{ width: 'auto' }} value={who} onChange={(e) => setWho(e.target.value)}><option value="">{tr('Everyone')}</option>{people.map((p) => <option key={p}>{p}</option>)}</select><Link to="/x/tasks?new=1" className="btn btn-primary">+ {tr('New task')}</Link></>} />
      <div className="board">
        {TASK.map((s) => (
          <div key={s.value} className="board-col">
            <h3>{tr(s.label)} <span className="muted">({rows.filter((t) => t.status === s.value).length})</span></h3>
            {rows.filter((t) => t.status === s.value).map((t) => {
              const late = s.value !== 'done' && String(t.due) < today()
              return (
                <div key={t.id} className="board-card">
                  <Link to={`/x/tasks/${t.id}`}><strong>{String(t.title)}</strong></Link>
                  <small className="muted">{String(t.assigned_to ?? '')} · <span className={late ? 'neg' : ''}>{fmtDate(String(t.due))}</span> {t.priority === 'high' && <Badge tone="red">{tr('High')}</Badge>}</small>
                  <div className="row-actions">
                    {s.value === 'todo' && <button className="btn btn-sm btn-ghost" onClick={() => set(t, 'doing')}>{tr('Start')}</button>}
                    {s.value !== 'done' && <button className="btn btn-sm btn-primary" onClick={() => set(t, 'done')}>{tr('Mark done')}</button>}
                    {s.value === 'done' && <button className="btn btn-sm btn-ghost" onClick={() => set(t, 'todo')}>{tr('Reopen')}</button>}
                  </div>
                </div>
              )
            })}
          </div>
        ))}
      </div>
    </>
  )
}
