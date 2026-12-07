import { useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import { errMsg, fmtDate } from '../lib/format'
import { useCompany } from '../lib/session'
import { useLoad } from '../lib/useLoad'
import { Alert, Badge, ConfirmButton, Empty, Field, PageHead, Spinner } from '../components/ui'
import { addDays, ageDays, loadFarm, n0, shedName, stock, t, todayIso, type FarmData, type Flock, type Health } from './data'

/** Farm-wide vaccination and medicine schedule: overdue, today, coming up. */
export default function HealthSchedule() {
  const { company } = useCompany()
  const { data, error, loading, reload } = useLoad(() => loadFarm(company.id), [company.id])
  if (loading && !data) return <Spinner />
  if (error) return <Alert>{error}</Alert>
  const d = data!
  const today = todayIso()
  const active = new Set(d.flocks.filter((f) => f.status === 'active').map((f) => f.id))
  const open = d.health.filter((h) => !h.done_on && active.has(h.flock_id))
  const groups: [string, Health[], 'red' | 'amber' | 'navy'][] = [
    ['Overdue', open.filter((h) => h.due_on < today), 'red'],
    ['Due today', open.filter((h) => h.due_on === today), 'amber'],
    ['Next 7 days', open.filter((h) => h.due_on > today && h.due_on <= addDays(today, 7)), 'navy'],
  ]
  const recent = d.health.filter((h) => h.done_on && h.done_on >= addDays(today, -14)).sort((a, b) => b.done_on!.localeCompare(a.done_on!))
  return (
    <>
      <PageHead title="Vaccines & medicine" sub="Schedule for all active flocks by bird age" />
      <div className="kpis">
        {groups.map(([l, list, tone]) => <div key={l} className={'kpi' + (tone === 'red' && list.length ? ' kpi-red' : tone === 'amber' && list.length ? ' kpi-amber' : '')}><span className="kpi-label">{l}</span><span className="kpi-value">{list.length}</span><span className="kpi-foot">tasks</span></div>)}
        <div className="kpi"><span className="kpi-label">Done in last 14 days</span><span className="kpi-value">{recent.length}</span><span className="kpi-foot">tasks</span></div>
      </div>
      <div className="grid-2">
        <div className="stack">
          {groups.map(([l, list, tone]) => (
            <section key={l} className="card">
              <h2>{l}</h2>
              {list.length === 0 ? <p className="muted">Nothing {l.toLowerCase()}.</p> : <TaskList d={d} list={list} tone={tone} onDone={reload} showFlock />}
            </section>
          ))}
        </div>
        <section className="card">
          <h2>Recently done</h2>
          {recent.length === 0 ? <p className="muted">No tasks marked done in the last 14 days.</p> : (
            <ul className="alert-list">
              {recent.map((h) => {
                const f = d.flocks.find((x) => x.id === h.flock_id)
                return <li key={h.id}><div><div><strong>{h.name}</strong><span className="muted">{f?.code} · {h.method || h.kind}</span></div><Badge tone="green">{fmtDate(h.done_on)}</Badge></div></li>
              })}
            </ul>
          )}
          <p className="muted small" style={{ marginTop: 12 }}>The standard schedule is a starting point used on many Pakistani farms. Your vet should confirm it for your area and breed.</p>
        </section>
      </div>
    </>
  )
}

function TaskList({ d, list, tone, onDone, showFlock }: { d: FarmData; list: Health[]; tone: 'red' | 'amber' | 'navy' | 'grey' | 'green'; onDone: () => void; showFlock?: boolean }) {
  const { company } = useCompany()
  const meds = stock(d).filter((s) => s.item.category === 'medicine' || s.item.category === 'vaccine')
  const [open, setOpen] = useState<string | null>(null)
  const [use, setUse] = useState({ item: '', qty: '' as number | '' })
  const [msg, setMsg] = useState('')
  async function done(h: Health) {
    setMsg('')
    try {
      const today = todayIso()
      if (use.item && use.qty) {
        const st = meds.find((m) => m.item.id === use.item)
        await t.insert('store_moves', company.id, [{ item_id: use.item, date: today, qty: -Number(use.qty), rate: st?.avgRate ?? 0, flock_id: h.flock_id, note: h.name }])
      }
      await t.update('flock_health', h.id, { done_on: today })
      setOpen(null); setUse({ item: '', qty: '' }); onDone()
    } catch (er) { setMsg(errMsg(er)) }
  }
  return (
    <ul className="task-list">
      {msg && <Alert>{msg}</Alert>}
      {list.map((h) => {
        const f = d.flocks.find((x) => x.id === h.flock_id)!
        return (
          <li key={h.id}>
            <div className="task-row">
              <div>
                <strong>{h.name}</strong>
                <span className="muted block small">{showFlock && <><Link to={`/flocks/${f.id}?tab=health`}>{f.code}</Link> · {shedName(d, f.shed_id)} · </>}day {ageDays(f, h.due_on)} · {h.method || h.kind}</span>
              </div>
              <Badge tone={h.done_on ? 'green' : tone}>{h.done_on ? `Done ${fmtDate(h.done_on)}` : fmtDate(h.due_on)}</Badge>
              {!h.done_on && <button className="btn btn-sm btn-primary" onClick={() => setOpen(open === h.id ? null : h.id)}>Mark done</button>}
              {h.done_on && <button className="btn btn-sm btn-ghost" onClick={async () => { await t.update('flock_health', h.id, { done_on: null }); onDone() }}>Undo</button>}
            </div>
            {open === h.id && (
              <div className="task-done">
                <span className="small muted">Take it from the store? (optional)</span>
                <div className="inline-form">
                  <select value={use.item} onChange={(e) => setUse({ ...use, item: e.target.value })}>
                    <option value="">Do not deduct stock</option>
                    {meds.map((m) => <option key={m.item.id} value={m.item.id}>{m.item.name} ({n0(m.qty)} {m.item.unit})</option>)}
                  </select>
                  <input type="number" min={0} step="0.5" placeholder="Qty" value={use.qty} onChange={(e) => setUse({ ...use, qty: e.target.value === '' ? '' : Number(e.target.value) })} />
                  <button className="btn btn-primary" onClick={() => done(h)}>Done today</button>
                </div>
              </div>
            )}
          </li>
        )
      })}
    </ul>
  )
}

/** Schedule for one flock, with a form to add a custom task. */
export function HealthList({ d, flock, onDone }: { d: FarmData; flock: Flock; onDone: () => void }) {
  const { company } = useCompany()
  const list = d.health.filter((h) => h.flock_id === flock.id)
  const today = todayIso()
  const [f, setF] = useState({ due_on: today, kind: 'medicine' as Health['kind'], name: '', method: '' })
  const [msg, setMsg] = useState('')
  async function add(e: FormEvent) {
    e.preventDefault(); setMsg('')
    try { await t.insert('flock_health', company.id, [{ ...f, flock_id: flock.id }]); setF({ ...f, name: '', method: '' }); onDone() } catch (er) { setMsg(errMsg(er)) }
  }
  return (
    <div className="grid-2 wide-left">
      <section className="card">
        {list.length === 0 ? <Empty title="No health tasks" /> : (
          <>
            <TaskList d={d} list={list.filter((h) => !h.done_on)} tone="amber" onDone={onDone} />
            {list.some((h) => h.done_on) && <><h2 style={{ marginTop: 16 }}>Done</h2><TaskList d={d} list={list.filter((h) => h.done_on)} tone="green" onDone={onDone} /></>}
          </>
        )}
        <div className="row-actions" style={{ marginTop: 10 }}>
          {list.filter((h) => !h.done_on && h.due_on < today).length > 0 && <span className="muted small">Overdue tasks are shown in the farm schedule.</span>}
        </div>
      </section>
      <section className="card">
        <h2>Add a task</h2>
        {msg && <Alert>{msg}</Alert>}
        <form onSubmit={add} className="stack">
          <div className="form-grid tight">
            <Field label="Due date"><input type="date" required value={f.due_on} onChange={(e) => setF({ ...f, due_on: e.target.value })} /></Field>
            <Field label="Type"><select value={f.kind} onChange={(e) => setF({ ...f, kind: e.target.value as Health['kind'] })}><option value="vaccine">Vaccine</option><option value="medicine">Medicine</option><option value="other">Other</option></select></Field>
          </div>
          <Field label="Name"><input required value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} placeholder="e.g. Antibiotic course (vet advice)" /></Field>
          <Field label="How / dose"><input value={f.method} onChange={(e) => setF({ ...f, method: e.target.value })} placeholder="e.g. 1 ml per litre, 5 days" /></Field>
          <button className="btn btn-primary btn-block">Add task</button>
        </form>
        {list.length > 0 && <ConfirmButton className="btn btn-sm btn-danger-ghost" label="Remove all open tasks" confirmLabel="Click again to remove" onConfirm={async () => { for (const h of list.filter((x) => !x.done_on)) await t.remove('flock_health', h.id); onDone() }} />}
      </section>
    </div>
  )
}
