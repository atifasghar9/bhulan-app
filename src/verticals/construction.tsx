import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { api } from '../lib/api'
import { errMsg, fmtDate, pkr } from '../lib/format'
import { useCompany } from '../lib/session'
import { useLoad } from '../lib/useLoad'
import { Alert, Badge, PageHead, Spinner } from '../components/ui'
import { register, num, sum, refLabel } from '../generic/registry'
import { Hello, Kpis, ListCard } from '../generic/Dash'
import { monthStart, todayIso } from '../school/data'
import { tr } from '../i18n'
import { ChartCard, ColumnChart, dayLabel, lastDays, lastMonths, monLabel, rsShort } from '../components/charts'
import type { Ctx, Rec } from '../generic/types'
import type { Vertical } from './types'

const today = () => todayIso()
const STATUS = [{ value: 'active', label: 'Active', tone: 'green' as const }, { value: 'hold', label: 'On hold', tone: 'amber' as const }, { value: 'done', label: 'Completed', tone: 'grey' as const }]
const TRADES = ['Mason', 'Labour', 'Steel fixer', 'Carpenter', 'Electrician', 'Plumber', 'Painter', 'Supervisor'].map((x) => ({ value: x, label: x }))
const sites = (c: Ctx) => c.con_sites ?? []

export function siteCost(c: Ctx, id: string) {
  const labour = sum((c.con_attendance ?? []).filter((a) => a.site_id === id), 'wage')
  const material = (c.con_mat_moves ?? []).filter((m) => m.site_id === id && m.type === 'received').reduce((s, m) => s + num(m.qty) * num(m.rate), 0)
  const sub = sum((c.con_sub_bills ?? []).filter((b) => (c.con_subcontractors ?? []).find((x) => x.id === b.sub_id)?.site_id === id), 'amount')
  const other = sum((c.con_site_exp ?? []).filter((e) => e.site_id === id), 'amount')
  const before = num((c.con_sites ?? []).find((x) => x.id === id)?.cost_bf)
  return { labour, material, sub, other: other + before, total: labour + material + sub + other + before }
}
const ALL = ['con_attendance', 'con_mat_moves', 'con_sub_bills', 'con_subcontractors', 'con_site_exp', 'con_client_bills']

register(
  {
    key: 'con_sites', title: 'Projects & sites', one: 'site', label: 'name', order: 'start', needs: ALL,
    sub: (r) => `${r.client ?? ''} · ${r.location ?? ''}`,
    fields: [
      { key: 'name', label: 'Project / site', required: true }, { key: 'client', label: 'Client' }, { key: 'location', label: 'Location' },
      { key: 'contract_value', label: 'Contract value', type: 'money', list: true }, { key: 'budget', label: 'Cost budget', type: 'money' },
      { key: 'start', label: 'Start date', type: 'date' }, { key: 'end', label: 'Target finish', type: 'date' },
      { key: 'cost_bf', label: 'Cost before this system', type: 'money', hint: 'Spent before you started using Bhulan' },
      { key: 'progress', label: 'Progress %', type: 'number', list: true }, { key: 'manager', label: 'Site engineer' },
      { key: 'status', label: 'Status', type: 'select', options: STATUS, list: true, filter: true, default: 'active' },
    ],
    cols: [
      { label: 'Cost to date', num: true, render: (r, c) => pkr(siteCost(c, r.id).total) },
      { label: 'Budget used', num: true, render: (r, c) => { const p = (siteCost(c, r.id).total / Math.max(1, num(r.budget))) * 100; return <strong className={p > num(r.progress) + 10 ? 'neg' : ''}>{Math.round(p)}%</strong> } },
    ],
    kpis: (rows, c) => [
      { label: 'Active sites', value: String(rows.filter((r) => r.status === 'active').length) },
      { label: 'Contract value', value: pkr(sum(rows, 'contract_value')) },
      { label: 'Cost to date', value: pkr(rows.reduce((s, r) => s + siteCost(c, r.id).total, 0)) },
      { label: 'To receive from clients', value: pkr((c.con_client_bills ?? []).reduce((s, b) => s + num(b.amount) - num(b.received), 0)), tone: 'amber' },
    ],
    children: [{ entity: 'con_workers', fk: 'site_id', title: 'Labour on site' }, { entity: 'con_client_bills', fk: 'site_id', title: 'Client bills (IPC)' }, { entity: 'con_subcontractors', fk: 'site_id', title: 'Subcontractors' }, { entity: 'con_mat_moves', fk: 'site_id', title: 'Materials' }, { entity: 'con_site_exp', fk: 'site_id', title: 'Site expenses' }],
  },
  {
    key: 'con_workers', title: 'Labour', one: 'worker', label: 'name', order: 'name',
    sub: (r) => `${r.trade ?? ''} · ${r.phone ?? ''}`,
    fields: [
      { key: 'name', label: 'Name', required: true }, { key: 'trade', label: 'Trade', type: 'select', options: TRADES, list: true, filter: true },
      { key: 'site_id', label: 'Site', type: 'ref', ref: 'con_sites', list: true, filter: true }, { key: 'daily_wage', label: 'Daily wage', type: 'money', list: true },
      { key: 'phone', label: 'Phone', type: 'phone' }, { key: 'cnic', label: 'CNIC' },
    ],
    kpis: (rows) => [{ label: 'Workers', value: String(rows.length) }, { label: 'Daily wage bill', value: pkr(sum(rows, 'daily_wage')), foot: 'If everyone comes' }],
    actions: [{ label: 'Mark attendance', to: '/labour' }],
  },
  {
    key: 'con_materials', title: 'Materials', one: 'material', label: 'name', order: 'name', needs: ['con_mat_moves'],
    fields: [{ key: 'name', label: 'Material', required: true }, { key: 'unit', label: 'Unit', list: true }, { key: 'rate', label: 'Usual rate', type: 'money', list: true }],
    cols: [{ label: 'At sites (received − used)', num: true, render: (r, c) => String((c.con_mat_moves ?? []).filter((m) => m.material_id === r.id).reduce((s, m) => s + (m.type === 'received' ? 1 : -1) * num(m.qty), 0)) }],
  },
  {
    key: 'con_mat_moves', title: 'Material in / out', one: 'entry', label: 'date', order: 'date', desc: true,
    sub: (r, c) => `${refLabel(c, 'con_materials', r.material_id)} · ${refLabel(c, 'con_sites', r.site_id)}`,
    fields: [
      { key: 'date', label: 'Date', type: 'date', default: today, required: true }, { key: 'site_id', label: 'Site', type: 'ref', ref: 'con_sites', required: true, list: true, filter: true },
      { key: 'material_id', label: 'Material', type: 'ref', ref: 'con_materials', required: true, list: true, filter: true },
      { key: 'type', label: 'Type', type: 'select', options: [{ value: 'received', label: 'Received at site', tone: 'green' }, { value: 'used', label: 'Used / issued', tone: 'navy' }], list: true, default: 'received' },
      { key: 'qty', label: 'Qty', type: 'number', required: true, list: true }, { key: 'rate', label: 'Rate', type: 'money' }, { key: 'supplier', label: 'Supplier' },
    ],
    cols: [{ label: 'Value', num: true, render: (r) => (r.type === 'received' ? pkr(num(r.qty) * num(r.rate)) : '-') }],
  },
  {
    key: 'con_subcontractors', title: 'Subcontractors', one: 'subcontractor', label: 'name', needs: ['con_sub_bills'],
    sub: (r, c) => `${r.trade ?? ''} · ${refLabel(c, 'con_sites', r.site_id)}`,
    fields: [
      { key: 'name', label: 'Name', required: true }, { key: 'trade', label: 'Work', list: true }, { key: 'site_id', label: 'Site', type: 'ref', ref: 'con_sites', filter: true },
      { key: 'contract_amount', label: 'Contract amount', type: 'money', list: true }, { key: 'retention_pct', label: 'Retention %', type: 'number', default: 5 }, { key: 'phone', label: 'Phone', type: 'phone' },
    ],
    cols: [
      { label: 'Billed', num: true, render: (r, c) => pkr(sum((c.con_sub_bills ?? []).filter((b) => b.sub_id === r.id), 'amount')) },
      { label: 'Balance to pay', num: true, render: (r, c) => { const bs = (c.con_sub_bills ?? []).filter((b) => b.sub_id === r.id); return <strong>{pkr(bs.reduce((s, b) => s + num(b.amount) * (1 - num(r.retention_pct) / 100) - num(b.paid), 0))}</strong> } },
    ],
    children: [{ entity: 'con_sub_bills', fk: 'sub_id', title: 'Bills' }],
  },
  {
    key: 'con_sub_bills', title: 'Subcontractor bills', one: 'bill', label: 'bill_no', order: 'date', desc: true,
    fields: [{ key: 'bill_no', label: 'Bill no.', required: true }, { key: 'sub_id', label: 'Subcontractor', type: 'ref', ref: 'con_subcontractors', required: true, list: true }, { key: 'date', label: 'Date', type: 'date', default: today, list: true }, { key: 'amount', label: 'Amount', type: 'money', list: true }, { key: 'paid', label: 'Paid', type: 'money', list: true }],
  },
  {
    key: 'con_client_bills', title: 'Client bills (IPC)', one: 'bill', label: 'bill_no', order: 'date', desc: true,
    fields: [{ key: 'bill_no', label: 'IPC no.', required: true }, { key: 'site_id', label: 'Site', type: 'ref', ref: 'con_sites', required: true, list: true, filter: true }, { key: 'date', label: 'Date', type: 'date', default: today, list: true }, { key: 'amount', label: 'Amount', type: 'money', list: true }, { key: 'received', label: 'Received', type: 'money', list: true }],
    cols: [{ label: 'Status', render: (r) => (num(r.received) >= num(r.amount) ? <Badge tone="green">Received</Badge> : <Badge tone="amber">Pending</Badge>) }],
    kpis: (rows) => [{ label: 'Billed', value: pkr(sum(rows, 'amount')) }, { label: 'Received', value: pkr(sum(rows, 'received')) }, { label: 'Pending', value: pkr(sum(rows, 'amount') - sum(rows, 'received')), tone: 'amber' }],
  },
  {
    key: 'con_site_exp', title: 'Site expenses', one: 'expense', label: 'category', order: 'date', desc: true,
    fields: [{ key: 'category', label: 'Type', type: 'select', required: true, filter: true, options: ['Fuel', 'Machinery rent', 'Transport', 'Petty cash', 'Water / electricity', 'Other'].map((x) => ({ value: x, label: x })) }, { key: 'site_id', label: 'Site', type: 'ref', ref: 'con_sites', required: true, list: true, filter: true }, { key: 'date', label: 'Date', type: 'date', default: today, list: true }, { key: 'amount', label: 'Amount', type: 'money', required: true, list: true }, { key: 'note', label: 'Note', wide: true }],
  },
)

function Labour() {
  const { company } = useCompany()
  const cid = company.id
  const [site, setSite] = useState('')
  const [date, setDate] = useState(today())
  const { data, error, loading, reload } = useLoad(async () => {
    const [s, w, a] = await Promise.all(['con_sites', 'con_workers', 'con_attendance'].map((t) => api.t.list<Rec>(t, cid, t === 'con_workers' ? { order: 'name' } : undefined)))
    return { s, w, a }
  }, [cid])
  const [marks, setMarks] = useState<Record<string, string>>({})
  const [msg, setMsg] = useState<{ kind: 'ok' | 'error'; text: string } | null>(null)
  useEffect(() => { if (data && !site) setSite(data.s.find((x) => x.status === 'active')?.id ?? '') }, [data, site])
  useEffect(() => {
    if (!data) return
    setMarks(Object.fromEntries(data.a.filter((x) => x.date === date && x.site_id === site).map((x) => [String(x.worker_id), String(x.status)])))
    setMsg(null)
  }, [data, date, site])
  if (loading && !data) return <Spinner />
  if (error) return <Alert>{error}</Alert>
  const workers = data!.w.filter((w) => w.site_id === site)
  const wage = (w: Rec, st: string) => (st === 'present' ? num(w.daily_wage) : st === 'half' ? num(w.daily_wage) / 2 : 0)
  const total = workers.reduce((s, w) => s + wage(w, marks[w.id] ?? ''), 0)
  async function save() {
    try {
      await api.t.upsert('con_attendance', cid, workers.filter((w) => marks[w.id]).map((w) => ({ worker_id: w.id, site_id: site, date, status: marks[w.id], wage: wage(w, marks[w.id]) })), ['worker_id', 'date'])
      setMsg({ kind: 'ok', text: `${tr('Saved')}. ${tr('Wages for the day')}: ${pkr(total)}` }); reload()
    } catch (er) { setMsg({ kind: 'error', text: errMsg(er) }) }
  }
  return (
    <>
      <PageHead title={tr('Labour attendance')} sub={tr('Mark who came to site today. Daily wages add to the site cost.')} />
      <div className="filters">
        <select value={site} onChange={(e) => setSite(e.target.value)}>{data!.s.map((s) => <option key={s.id} value={s.id}>{String(s.name)}</option>)}</select>
        <input type="date" className="w-auto" value={date} max={today()} onChange={(e) => setDate(e.target.value)} />
        <button className="btn btn-ghost btn-sm" onClick={() => setMarks(Object.fromEntries(workers.map((w) => [w.id, marks[w.id] ?? 'present'])))}>{tr('Mark rest present')}</button>
      </div>
      <section className="card">
        <ul className="att-list">
          {workers.map((w) => (
            <li key={w.id}>
              <div><strong>{String(w.name)}</strong><span className="muted small block">{String(w.trade)} · {pkr(num(w.daily_wage))}/{tr('day')}</span></div>
              <div className="seg">
                {[['present', 'P'], ['half', '½'], ['absent', 'A']].map(([v, l]) => <button key={v} className={marks[w.id] === v ? 'on' : ''} onClick={() => setMarks({ ...marks, [w.id]: v })}>{l}</button>)}
              </div>
            </li>
          ))}
        </ul>
        {msg && <Alert kind={msg.kind}>{msg.text}</Alert>}
        <div className="sticky-actions"><button className="btn btn-primary btn-block" onClick={save}>{tr('Save attendance')} · {Object.values(marks).filter((v) => v !== 'absent').length}/{workers.length} · {pkr(total)}</button></div>
      </section>
    </>
  )
}

function ConstructionDashboard() {
  const { company } = useCompany()
  const cid = company.id
  const { data, error, loading } = useLoad(async () => {
    const keys = ['con_sites', 'con_workers', ...ALL]
    const lists = await Promise.all(keys.map((t) => api.t.list<Rec>(t, cid)))
    return Object.fromEntries(keys.map((k, i) => [k, lists[i]])) as Ctx
  }, [cid])
  if (loading) return <Spinner />
  if (error) return <Alert>{error}</Alert>
  const c = data!
  const td = today(), ms = monthStart(td)
  const present = (c.con_attendance ?? []).filter((a) => a.date === td && a.status !== 'absent')
  const monthCost = sum((c.con_attendance ?? []).filter((a) => String(a.date) >= ms), 'wage') + (c.con_mat_moves ?? []).filter((m) => String(m.date) >= ms && m.type === 'received').reduce((s, m) => s + num(m.qty) * num(m.rate), 0) + sum((c.con_site_exp ?? []).filter((e) => String(e.date) >= ms), 'amount')
  const pending = (c.con_client_bills ?? []).filter((b) => num(b.received) < num(b.amount))
  return (
    <>
      <Hello actions={<><Link to="/x/con_mat_moves?new=1" className="btn btn-ghost">Material entry</Link><Link to="/labour" className="btn btn-primary">Labour attendance</Link></>} />
      <Kpis items={[
        { label: 'Active sites', value: String(sites(c).filter((s) => s.status === 'active').length), to: '/x/con_sites' },
        { label: 'Labour on site today', value: `${present.length}/${(c.con_workers ?? []).length}`, foot: `${pkr(sum(present, 'wage'))} wages`, tone: present.length ? undefined : 'amber', to: '/labour' },
        { label: 'Spent this month', value: pkr(monthCost), foot: 'Labour, material, site costs' },
        { label: 'To receive from clients', value: pkr(pending.reduce((s, b) => s + num(b.amount) - num(b.received), 0)), foot: `${pending.length} bills`, tone: 'red', to: '/x/con_client_bills' },
      ]} />
      <div className="chart-row">
        <ChartCard title="Labour on site per day" sub={tr('Last 2 weeks, all sites')} to="/labour" link="Labour attendance">
          <ColumnChart label="Labour on site per day" rows={lastDays(14).map((day) => { const n = (c.con_attendance ?? []).filter((a) => a.date === day && a.status !== 'absent').length; return { key: day, label: dayLabel(day), value: n, tip: `${dayLabel(day)}: ${n} ${tr('workers')}` } })} />
        </ChartCard>
        <ChartCard title="Spent per month" sub={tr('Labour, material, site costs')}>
          <ColumnChart label="Spent per month" fmt={rsShort} rows={lastMonths(6).map((m) => {
            const inM = (d: unknown) => String(d).slice(0, 7) === m.slice(0, 7)
            const v = sum((c.con_attendance ?? []).filter((a) => inM(a.date)), 'wage') + (c.con_mat_moves ?? []).filter((x) => inM(x.date) && x.type === 'received').reduce((s, x) => s + num(x.qty) * num(x.rate), 0) + sum((c.con_site_exp ?? []).filter((e) => inM(e.date)), 'amount')
            return { key: m, label: monLabel(m), value: v, tip: `${monLabel(m)}: ${pkr(v)}` }
          }).filter((x, i, a) => x.value > 0 || a.slice(0, i).some((y) => y.value > 0))} />
        </ChartCard>
      </div>
      <div className="grid-2">
        <section className="card">
          <h2>{tr('Budget vs cost by site')}</h2>
          {sites(c).map((s) => {
            const k = siteCost(c, s.id), used = (k.total / Math.max(1, num(s.budget))) * 100
            return (
              <Link key={s.id} to={`/x/con_sites/${s.id}`} className="site-row">
                <div className="site-top"><strong>{String(s.name)}</strong><span className="muted small">{tr('Progress')} {num(s.progress)}% · {tr('budget used')} {Math.round(used)}%</span></div>
                <div className="bar-track two"><span className="bar-fill" style={{ width: `${Math.min(100, num(s.progress))}%` }} /><span className={'bar-cost' + (used > num(s.progress) + 10 ? ' over' : '')} style={{ width: `${Math.min(100, used)}%` }} /></div>
                <div className="muted small">{tr('Labour')} {pkr(k.labour)} · {tr('Material')} {pkr(k.material)} · {tr('Subcontract')} {pkr(k.sub)} · {tr('Other & earlier')} {pkr(k.other)}</div>
              </Link>
            )
          })}
        </section>
        <ListCard title="Client bills pending" to="/x/con_client_bills" items={pending.slice(0, 6).map((b) => ({ key: b.id, to: `/x/con_client_bills/${b.id}`, main: `${b.bill_no} · ${refLabel(c, 'con_sites', b.site_id)}`, sub: fmtDate(String(b.date)), right: <Badge tone="amber">{pkr(num(b.amount) - num(b.received))}</Badge> }))} />
      </div>
    </>
  )
}

export const construction: Vertical = {
  id: 'construction', name: 'Construction', match: /construct|builder|contract/i,
  Dashboard: ConstructionDashboard,
  nav: [
    { to: '/x/con_sites', label: 'Projects & sites', short: 'Sites', icon: 'site', main: true },
    { to: '/labour', label: 'Labour attendance', short: 'Labour', icon: 'check', main: true },
    { to: '/x/con_mat_moves', label: 'Materials in / out', short: 'Material', icon: 'box', main: true },
    { to: '/x/con_workers', label: 'Labour list', short: 'Workers', icon: 'people' },
    { to: '/x/con_materials', label: 'Material list', short: 'Items', icon: 'grid' },
    { to: '/x/con_subcontractors', label: 'Subcontractors', short: 'Subs', icon: 'truck' },
    { to: '/x/con_client_bills', label: 'Client bills (IPC)', short: 'IPC', icon: 'cash' },
    { to: '/x/con_site_exp', label: 'Site expenses', short: 'Site exp.', icon: 'wallet' },
  ],
  routes: [{ path: '/labour', element: Labour }],
  expenseCats: ['Fuel', 'Machinery rent', 'Transport', 'Petty cash', 'Water / electricity', 'Office', 'Other'],
}
