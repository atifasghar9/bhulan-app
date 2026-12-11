// Admissions for schools: parents' inquiries, from first call to enrolled.
// Schools see this instead of the sales CRM (no quotations or deal values).
import { useState } from 'react'
import { Link } from 'react-router-dom'
import { api } from '../lib/api'
import { errMsg, fmtDate, pkr } from '../lib/format'
import { useCompany } from '../lib/session'
import { useLoad } from '../lib/useLoad'
import { Alert, Badge, PageHead, Spinner } from '../components/ui'
import { BarList, ChartCard } from '../components/charts'
import { register } from '../generic/registry'
import { todayIso } from '../school/data'
import { tr } from '../i18n'
import type { Opt, Rec } from '../generic/types'

const today = () => todayIso()
export const ADM_STAGES: Required<Opt>[] = [
  { value: 'inquiry', label: 'Inquiry', tone: 'grey' }, { value: 'visit', label: 'Campus visit', tone: 'navy' },
  { value: 'test', label: 'Admission test', tone: 'amber' }, { value: 'offered', label: 'Admission offered', tone: 'amber' },
  { value: 'enrolled', label: 'Enrolled', tone: 'green' }, { value: 'not_joined', label: 'Not joined', tone: 'red' },
]
const OPEN = ['inquiry', 'visit', 'test', 'offered']
export const ADM_CLASSES = ['Play Group', 'Nursery', 'Prep', ...Array.from({ length: 10 }, (_, i) => `Class ${i + 1}`), '1st Year', '2nd Year']
export const ADM_SOURCES = ['Walk-in', 'Phone call', 'WhatsApp', 'Facebook', 'Referral', 'Sibling in school', 'Banner / flyer']
const opts = (a: string[]) => a.map((v) => ({ value: v, label: v }))

register(
  {
    key: 'admissions', title: 'Admission inquiries', one: 'inquiry', label: 'child_name', order: 'child_name', needs: ['admission_followups'],
    sub: (r) => [r.parent_name, r.class_for].filter(Boolean).join(' · '),
    intro: 'Parents who asked about admission. Track each child from first inquiry to enrolled.',
    fields: [
      { key: 'child_name', label: 'Child’s name', required: true }, { key: 'parent_name', label: 'Parent / guardian', list: true },
      { key: 'phone', label: 'Phone', type: 'phone', list: true },
      { key: 'class_for', label: 'Class applying for', type: 'select', options: opts(ADM_CLASSES), list: true, filter: true },
      { key: 'prev_school', label: 'Current / previous school' },
      { key: 'source', label: 'How they heard about us', type: 'select', filter: true, options: opts(ADM_SOURCES) },
      { key: 'stage', label: 'Stage', type: 'select', options: ADM_STAGES, list: true, filter: true, default: 'inquiry' },
      { key: 'test_date', label: 'Test / visit date', type: 'date' },
      { key: 'monthly_fee', label: 'Monthly fee (expected)', type: 'money' },
      { key: 'handled_by', label: 'Handled by' }, { key: 'notes', label: 'Notes', type: 'textarea', wide: true },
    ],
    cols: [{ label: 'Next follow-up', render: (r, c) => { const f = (c.admission_followups ?? []).filter((x) => x.inquiry_id === r.id && !x.done).sort((a, b) => String(a.due).localeCompare(String(b.due)))[0]; return f ? <Badge tone={String(f.due) < today() ? 'red' : 'grey'}>{fmtDate(String(f.due))}</Badge> : '' } }],
    kpis: (rows, c) => [
      { label: 'Open inquiries', value: String(rows.filter((r) => OPEN.includes(String(r.stage))).length) },
      { label: 'Enrolled', value: String(rows.filter((r) => r.stage === 'enrolled').length), foot: joinRate(rows) },
      { label: 'Follow-ups overdue', value: String((c.admission_followups ?? []).filter((f) => !f.done && String(f.due) < today()).length), tone: 'red', to: '/crm' },
    ],
    children: [{ entity: 'admission_followups', fk: 'inquiry_id', title: 'Follow-ups and notes' }],
    actions: [{ label: 'Admissions board', to: '/crm' }],
  },
  {
    key: 'admission_followups', title: 'Admission follow-ups', one: 'follow-up', label: 'note', order: 'due', needs: ['admissions'],
    fields: [
      { key: 'inquiry_id', label: 'Inquiry', type: 'ref', ref: 'admissions', required: true, list: true }, { key: 'due', label: 'Due', type: 'date', default: today, list: true },
      { key: 'kind', label: 'Type', type: 'select', list: true, options: opts(['Call', 'WhatsApp', 'Campus visit', 'Admission test', 'Meeting with principal', 'Fee discussion']), default: 'Call' },
      { key: 'note', label: 'Note', required: true, list: true, wide: true }, { key: 'done', label: 'Done', type: 'bool', list: true },
    ],
  },
)

/** "8 of 11 decided joined (73%)": of the families who decided, how many joined. */
function joinRate(rows: Rec[]) {
  const yes = rows.filter((r) => r.stage === 'enrolled').length
  const decided = yes + rows.filter((r) => r.stage === 'not_joined').length
  return decided ? `${Math.round((yes / decided) * 100)}% ${tr('of decided families joined')}` : ''
}

export function AdmissionsBoard() {
  const { company } = useCompany()
  const cid = company.id
  const [tick, setTick] = useState(0)
  const [err, setErr] = useState('')
  const { data, error, loading } = useLoad(async () => {
    const [rows, follow] = await Promise.all([api.t.list<Rec>('admissions', cid), api.t.list<Rec>('admission_followups', cid, { order: 'due' })])
    return { rows, follow }
  }, [cid, tick])
  if (loading && !data) return <Spinner />
  if (error) return <Alert>{error}</Alert>
  const set = async (r: Rec, stage: string) => {
    try { await api.t.update('admissions', r.id, { stage }); setTick((t) => t + 1) } catch (e) { setErr(errMsg(e)) }
  }
  const step = (r: Rec, dir: 1 | -1) => {
    const i = OPEN.indexOf(String(r.stage))
    if (dir === 1) return set(r, i === OPEN.length - 1 ? 'enrolled' : OPEN[i + 1])
    return set(r, i > 0 ? OPEN[i - 1] : 'offered') // from enrolled / not joined, go back to "offered"
  }
  const { rows, follow } = data!
  const due = follow.filter((f) => !f.done && String(f.due) <= today())
  const nameOf = (id: unknown) => String(rows.find((c) => c.id === id)?.child_name ?? '')
  const count = (s: string) => rows.filter((r) => r.stage === s).length
  const bySource = ADM_SOURCES.map((s) => ({ label: tr(s), value: rows.filter((r) => r.source === s).length })).filter((x) => x.value).sort((a, b) => b.value - a.value)
  const byClass = ADM_CLASSES.map((c) => ({ label: c, value: rows.filter((r) => r.class_for === c && OPEN.includes(String(r.stage))).length })).filter((x) => x.value)
  const addStudent = (r: Rec) => `/students/new?${new URLSearchParams({ name: String(r.child_name ?? ''), father: String(r.parent_name ?? '').replace(/^(Mr|Mrs|Ms|Dr)\.?\s+/i, ''), phone: String(r.phone ?? ''), class: String(r.class_for ?? '') })}`

  return (
    <>
      <PageHead title={tr('Admissions')} sub={tr('Every parent who asked about admission, from first inquiry to enrolled.')}
        actions={<><Link to="/x/admissions" className="btn btn-ghost">{tr('List view')}</Link><Link to="/x/admissions?new=1" className="btn btn-primary">+ {tr('New inquiry')}</Link></>} />
      {err && <Alert>{err}</Alert>}
      <div className="chart-row">
        <ChartCard title="Where inquiries stand" sub={joinRate(rows)}>
          <BarList rows={ADM_STAGES.map((s) => ({ key: s.value, label: tr(s.label), value: count(s.value) }))} />
        </ChartCard>
        <ChartCard title="How parents heard about us">
          <BarList rows={bySource} />
        </ChartCard>
      </div>
      {due.length > 0 && (
        <div className="card due-card">
          <strong>{tr('Follow up today')} ({due.length})</strong>
          {due.slice(0, 6).map((f) => (
            <div key={f.id} className="due-row">
              <Badge tone={String(f.due) < today() ? 'red' : 'amber'}>{tr(String(f.kind))}</Badge>
              <Link to={`/x/admissions/${f.inquiry_id}`}>{nameOf(f.inquiry_id)}</Link>
              <span className="muted">{String(f.note)}</span>
              <button className="btn btn-sm btn-ghost" onClick={async () => { await api.t.update('admission_followups', f.id, { done: true }); setTick((t) => t + 1) }}>{tr('Done')}</button>
            </div>
          ))}
        </div>
      )}
      <div className="board board-6">
        {ADM_STAGES.map((s) => {
          const list = rows.filter((c) => c.stage === s.value)
          return (
            <div key={s.value} className="board-col">
              <h3>{tr(s.label)} <span className="muted">({list.length})</span></h3>
              {list.slice(0, 30).map((c) => (
                <div key={c.id} className="board-card">
                  <Link to={`/x/admissions/${c.id}`}><strong>{String(c.child_name)}</strong></Link>
                  <small className="muted adm-meta">{[c.class_for, c.parent_name].filter(Boolean).join(' · ')}</small>
                  {!!c.test_date && OPEN.includes(s.value) && <small><Badge tone={String(c.test_date) < today() ? 'grey' : 'navy'}><bdi dir="ltr">{fmtDate(String(c.test_date))}</bdi></Badge></small>}
                  {s.value === 'enrolled' && Number(c.monthly_fee) > 0 && <small className="muted">{pkr(Number(c.monthly_fee))} / {tr('month')}</small>}
                  <div className="adm-actions">
                    {OPEN.includes(s.value) ? <button className="adm-drop" onClick={() => set(c, 'not_joined')} title={tr('Mark as not joined')}>{tr('Not joined')}</button> : <span />}
                    <span className="adm-move">
                      {s.value !== 'inquiry' && <button className="btn btn-sm btn-ghost" onClick={() => step(c, -1)} aria-label="Back">‹</button>}
                      {OPEN.includes(s.value) && <button className="btn btn-sm btn-ghost" onClick={() => step(c, 1)}>{tr(s.value === 'offered' ? 'Enrolled' : 'Next')} ›</button>}
                    </span>
                  </div>
                  {s.value === 'enrolled' && <Link className="btn btn-sm btn-primary" to={addStudent(c)}>+ {tr('Add as student')}</Link>}
                </div>
              ))}
            </div>
          )
        })}
      </div>
      {byClass.length > 0 && (
        <div className="chart-row" style={{ marginTop: 14 }}>
          <ChartCard title="Open inquiries by class"><BarList rows={byClass} /></ChartCard>
        </div>
      )}
    </>
  )
}
