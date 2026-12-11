import { useState } from 'react'
import { Link } from 'react-router-dom'
import { api } from '../lib/api'
import { errMsg, fmtDate, pkr } from '../lib/format'
import { useCompany } from '../lib/session'
import { useLoad } from '../lib/useLoad'
import { Alert, Badge, PageHead, Spinner } from '../components/ui'
import { register, num, sum, refLabel } from '../generic/registry'
import { Bars, Hello, Kpis, ListCard } from '../generic/Dash'
import { monthStart, todayIso } from '../school/data'
import { tr } from '../i18n'
import { BarList, ChartCard, ColumnChart, lastMonths, monLabel, rsShort } from '../components/charts'
import type { Ctx, Rec } from '../generic/types'
import type { Vertical } from './types'

const today = () => todayIso()
const soon = (d: unknown, days = 30) => { const x = new Date(); x.setDate(x.getDate() + days); return !!d && String(d) <= x.toISOString().slice(0, 10) }
const ROLES = ['Security guard', 'Armed guard', 'Supervisor', 'Janitor', 'Driver', 'Gardener', 'Lady searcher'].map((v) => ({ value: v, label: v }))
const deployed = (c: Ctx, siteId: string) => (c.mp_workers ?? []).filter((w) => w.site_id === siteId && w.status !== 'left')
const invTotal = (r: Rec) => num(r.heads) * num(r.rate) + num(r.extra)

register(
  {
    key: 'mp_clients', title: 'Clients', one: 'client', label: 'name', order: 'name', needs: ['mp_sites', 'mp_invoices'],
    sub: (r) => String(r.city ?? ''),
    fields: [{ key: 'name', label: 'Client', required: true }, { key: 'contact', label: 'Contact person', list: true }, { key: 'phone', label: 'Phone', type: 'phone' }, { key: 'city', label: 'City', list: true }, { key: 'contract_end', label: 'Contract ends', type: 'date', list: true }],
    cols: [{ label: 'Sites', num: true, render: (r, c) => String((c.mp_sites ?? []).filter((s) => s.client_id === r.id).length) }, { label: 'Outstanding', num: true, render: (r, c) => pkr((c.mp_invoices ?? []).filter((i) => i.client_id === r.id).reduce((s, i) => s + invTotal(i) - num(i.received), 0)) }],
    children: [{ entity: 'mp_sites', fk: 'client_id', title: 'Sites' }, { entity: 'mp_invoices', fk: 'client_id', title: 'Invoices' }],
  },
  {
    key: 'mp_sites', title: 'Sites / posts', one: 'site', label: 'name', order: 'name', needs: ['mp_clients', 'mp_workers'],
    sub: (r, c) => refLabel(c, 'mp_clients', r.client_id),
    fields: [{ key: 'name', label: 'Site', required: true }, { key: 'client_id', label: 'Client', type: 'ref', ref: 'mp_clients', required: true, list: true, filter: true }, { key: 'address', label: 'Address' }, { key: 'required', label: 'Staff required', type: 'number', list: true }, { key: 'rate', label: 'Rate per head / month', type: 'money', list: true }, { key: 'shift', label: 'Shifts', type: 'select', options: ['Day', 'Night', '24 hours'].map((v) => ({ value: v, label: v })) }],
    cols: [{ label: 'Deployed', num: true, render: (r, c) => String(deployed(c, r.id).length) }, { label: 'Status', render: (r, c) => { const g = num(r.required) - deployed(c, r.id).length; return g > 0 ? <Badge tone="red">{g} short</Badge> : <Badge tone="green">Full</Badge> } }],
    children: [{ entity: 'mp_workers', fk: 'site_id', title: 'Staff on this site' }],
  },
  {
    key: 'mp_workers', title: 'Guards & workers', one: 'worker', label: 'name', order: 'name', needs: ['mp_sites'],
    sub: (r, c) => `${r.role} · ${refLabel(c, 'mp_sites', r.site_id) || 'Reserve'}`,
    fields: [{ key: 'name', label: 'Name', required: true }, { key: 'cnic', label: 'CNIC' }, { key: 'phone', label: 'Phone', type: 'phone' }, { key: 'role', label: 'Role', type: 'select', options: ROLES, list: true, filter: true }, { key: 'site_id', label: 'Posted at', type: 'ref', ref: 'mp_sites', list: true, filter: true }, { key: 'salary', label: 'Salary', type: 'money', list: true }, { key: 'police_verif', label: 'Police verification valid till', type: 'date' }, { key: 'licence_expiry', label: 'Weapon licence expiry', type: 'date' }, { key: 'uniform', label: 'Uniform issued', type: 'bool' }, { key: 'status', label: 'Status', type: 'select', options: [{ value: 'active', label: 'On duty', tone: 'green' }, { value: 'leave', label: 'On leave', tone: 'amber' }, { value: 'left', label: 'Left', tone: 'grey' }], default: 'active', filter: true }],
    cols: [{ label: 'Documents', render: (r) => (soon(r.police_verif) || (r.role === 'Armed guard' && soon(r.licence_expiry)) ? <Badge tone="red">Renew</Badge> : <Badge tone="green">OK</Badge>) }],
    kpis: (rows) => [{ label: 'On duty', value: String(rows.filter((r) => r.status === 'active').length) }, { label: 'Reserve (no site)', value: String(rows.filter((r) => !r.site_id && r.status === 'active').length) }, { label: 'Documents to renew', value: String(rows.filter((r) => soon(r.police_verif) || (r.role === 'Armed guard' && soon(r.licence_expiry))).length), tone: 'red' }],
  },
  {
    key: 'mp_invoices', title: 'Client invoices', one: 'invoice', label: 'invoice_no', order: 'month', desc: true, needs: ['mp_clients'],
    sub: (r, c) => `${refLabel(c, 'mp_clients', r.client_id)} · ${fmtDate(String(r.month))}`,
    fields: [{ key: 'invoice_no', label: 'Invoice no.', required: true }, { key: 'client_id', label: 'Client', type: 'ref', ref: 'mp_clients', required: true, list: true, filter: true }, { key: 'month', label: 'Month', type: 'date', list: true }, { key: 'heads', label: 'Heads', type: 'number', list: true }, { key: 'rate', label: 'Average rate', type: 'money' }, { key: 'extra', label: 'Overtime / extra', type: 'money' }, { key: 'received', label: 'Received', type: 'money' }],
    cols: [{ label: 'Amount', num: true, render: (r) => pkr(invTotal(r)) }, { label: 'Status', render: (r) => (num(r.received) >= invTotal(r) ? <Badge tone="green">Paid</Badge> : num(r.received) > 0 ? <Badge tone="amber">Part paid</Badge> : <Badge tone="red">Unpaid</Badge>) }],
    kpis: (rows) => [{ label: 'Billed this month', value: pkr(rows.filter((r) => String(r.month) >= monthStart(today())).reduce((s, r) => s + invTotal(r), 0)) }, { label: 'Outstanding', value: pkr(rows.reduce((s, r) => s + invTotal(r) - num(r.received), 0)), tone: 'red' }],
    actions: [{ label: 'Make this month\'s invoices', to: '/deployment' }],
  },
)

async function loadAll(cid: string): Promise<Ctx> {
  const keys = ['mp_clients', 'mp_sites', 'mp_workers', 'mp_invoices']
  const all = await Promise.all(keys.map((k) => api.t.list<Rec>(k, cid)))
  return Object.fromEntries(keys.map((k, i) => [k, all[i]]))
}

function Deployment() {
  const { company } = useCompany()
  const cid = company.id
  const [tick, setTick] = useState(0)
  const [msg, setMsg] = useState<{ ok: boolean; t: string } | null>(null)
  const { data: c, error, loading } = useLoad(() => loadAll(cid), [cid, tick])
  if (loading && !c) return <Spinner />
  if (error) return <Alert>{error}</Alert>
  const month = monthStart(today())
  const done = new Set(c!.mp_invoices.filter((i) => i.month === month).map((i) => i.client_id))
  const generate = async () => {
    setMsg(null)
    try {
      const rows = c!.mp_clients.filter((cl) => !done.has(cl.id)).map((cl, k) => {
        const sites = c!.mp_sites.filter((s) => s.client_id === cl.id)
        const heads = sites.reduce((s, x) => s + Math.min(num(x.required), deployed(c!, x.id).length), 0)
        const amount = sites.reduce((s, x) => s + Math.min(num(x.required), deployed(c!, x.id).length) * num(x.rate), 0)
        return { invoice_no: `INV-${month.slice(0, 7).replace('-', '')}-${String(k + 1).padStart(2, '0')}`, client_id: cl.id, month, heads, rate: heads ? Math.round(amount / heads) : 0, extra: 0, received: 0 }
      }).filter((r) => r.heads > 0)
      if (rows.length) await api.t.insert('mp_invoices', cid, rows)
      setMsg({ ok: true, t: `${rows.length} ${tr('invoices made for this month, based on staff actually posted.')}` })
      setTick((t) => t + 1)
    } catch (e) { setMsg({ ok: false, t: errMsg(e) }) }
  }
  return (
    <>
      <PageHead title={tr('Deployment & billing')} sub={tr('Staff required vs posted at each site. Invoices bill only the staff actually posted.')}
        actions={<button className="btn btn-primary" disabled={done.size >= c!.mp_clients.length} onClick={generate}>{done.size >= c!.mp_clients.length ? tr('This month invoiced') : tr("Make this month's invoices")}</button>} />
      {msg && <Alert kind={msg.ok ? 'ok' : 'error'}>{msg.t}</Alert>}
      <div className="board">
        {c!.mp_clients.map((cl) => (
          <div key={cl.id} className="board-col">
            <h3><Link to={`/x/mp_clients/${cl.id}`}>{String(cl.name)}</Link></h3>
            {c!.mp_sites.filter((s) => s.client_id === cl.id).map((s) => {
              const ws = deployed(c!, s.id), gap = num(s.required) - ws.length
              return (
                <div key={s.id} className="board-card">
                  <Link to={`/x/mp_sites/${s.id}`}><strong>{String(s.name)}</strong></Link>
                  <span>{ws.length} / {num(s.required)} {tr('posted')} · {String(s.shift ?? '')} {gap > 0 ? <Badge tone="red">{gap} {tr('short')}</Badge> : <Badge tone="green">{tr('Full')}</Badge>}</span>
                  <small className="muted">{ws.slice(0, 4).map((w) => String(w.name)).join(', ')}{ws.length > 4 ? ` +${ws.length - 4}` : ''}</small>
                </div>
              )
            })}
            {done.has(cl.id) && <Badge tone="green">{tr('Invoiced this month')}</Badge>}
          </div>
        ))}
      </div>
    </>
  )
}

function ManpowerDashboard() {
  const { company } = useCompany()
  const cid = company.id
  const { data: c, error, loading } = useLoad(() => loadAll(cid), [cid])
  if (loading) return <Spinner />
  if (error) return <Alert>{error}</Alert>
  const d = c!
  const active = d.mp_workers.filter((w) => w.status === 'active')
  const req = d.mp_sites.reduce((s, x) => s + num(x.required), 0)
  const posted = d.mp_sites.reduce((s, x) => s + Math.min(num(x.required), deployed(d, x.id).length), 0)
  const billing = d.mp_sites.reduce((s, x) => s + Math.min(num(x.required), deployed(d, x.id).length) * num(x.rate), 0)
  const payroll = active.reduce((s, w) => s + num(w.salary), 0)
  const owe = d.mp_clients.map((cl) => ({ cl, b: d.mp_invoices.filter((i) => i.client_id === cl.id).reduce((s, i) => s + invTotal(i) - num(i.received), 0) })).filter((x) => x.b > 0).sort((a, b) => b.b - a.b)
  const docs = d.mp_workers.filter((w) => w.status !== 'left' && (soon(w.police_verif) || (w.role === 'Armed guard' && soon(w.licence_expiry))))
  const short = d.mp_sites.map((s) => ({ s, g: num(s.required) - deployed(d, s.id).length })).filter((x) => x.g > 0)
  return (
    <>
      <Hello actions={<><Link to="/x/mp_workers?new=1" className="btn btn-ghost">{tr('Add guard')}</Link><Link to="/deployment" className="btn btn-primary">{tr('Deployment & billing')}</Link></>} />
      <Kpis items={[
        { label: 'Staff posted', value: `${posted} / ${req}`, foot: `${short.reduce((s, x) => s + x.g, 0)} posts short`, tone: short.length ? 'amber' : undefined, to: '/deployment' },
        { label: 'Monthly billing', value: pkr(billing), foot: `Salaries ${pkr(payroll)}` },
        { label: 'Gross margin', value: pkr(billing - payroll), foot: `${Math.round(((billing - payroll) / Math.max(1, billing)) * 100)}% of billing` },
        { label: 'To collect', value: pkr(owe.reduce((s, x) => s + x.b, 0)), foot: `${owe.length} clients`, tone: 'red', to: '/x/mp_invoices' },
      ]} />
      <div className="chart-row">
        <ChartCard title="Invoiced per month" sub={tr('Invoices raised to clients, and how much was received')} to="/x/mp_invoices" link="Invoices">
          <ColumnChart label="Invoiced per month" fmt={rsShort} rows={lastMonths(6).map((m) => {
            const inv = d.mp_invoices.filter((i) => String(i.month).slice(0, 7) === m.slice(0, 7))
            const v = inv.reduce((s, i) => s + invTotal(i), 0), got = sum(inv, 'received')
            return { key: m, label: monLabel(m), value: v, tip: `${monLabel(m)}: ${pkr(v)} ${tr('invoiced')}, ${pkr(got)} ${tr('received')}` }
          }).filter((x, i, a) => x.value > 0 || a.slice(0, i).some((y) => y.value > 0))} />
        </ChartCard>
        <ChartCard title="Staff posted vs required" sub={tr('By site')} to="/deployment" link="Deployment & billing">
          <BarList fmt={(n) => `${n}%`} rows={d.mp_sites.map((s) => { const got = Math.min(num(s.required), deployed(d, s.id).length); return { key: s.id, label: String(s.name), value: Math.round((got / Math.max(1, num(s.required))) * 100), tip: `${got} / ${num(s.required)}` } }).sort((a, b) => a.value - b.value)} />
        </ChartCard>
      </div>
      <div className="grid-2">
        <Bars title="Billing by client (monthly)" rows={d.mp_clients.map((cl) => ({ label: String(cl.name), value: d.mp_sites.filter((s) => s.client_id === cl.id).reduce((s, x) => s + Math.min(num(x.required), deployed(d, x.id).length) * num(x.rate), 0) })).sort((a, b) => b.value - a.value)} fmt={pkr} />
        <div className="stack">
          <ListCard title="Sites short of staff" to="/deployment" items={short.map(({ s, g }) => ({ key: s.id, to: `/x/mp_sites/${s.id}`, main: String(s.name), sub: refLabel(d, 'mp_clients', s.client_id), right: <Badge tone="red">{g} short</Badge> }))} empty="All posts covered" />
          <ListCard title="Verification / licence to renew" to="/x/mp_workers" items={docs.slice(0, 6).map((w) => ({ key: w.id, to: `/x/mp_workers/${w.id}`, main: String(w.name), sub: `${w.role} · police verif. ${fmtDate(String(w.police_verif))}`, right: <Badge tone="red">Renew</Badge> }))} empty="All documents valid" />
          <ListCard title="Clients who owe" to="/x/mp_invoices" items={owe.slice(0, 5).map(({ cl, b }) => ({ key: cl.id, to: `/x/mp_clients/${cl.id}`, main: String(cl.name), right: <Badge tone="red">{pkr(b)}</Badge> }))} empty="Nothing outstanding" />
        </div>
      </div>
    </>
  )
}

export const manpower: Vertical = {
  id: 'manpower', name: 'Manpower & security', match: /manpower|security|facilit|staffing|guard/i,
  Dashboard: ManpowerDashboard,
  nav: [
    { to: '/deployment', label: 'Deployment & billing', short: 'Deploy', icon: 'guard', main: true },
    { to: '/x/mp_workers', label: 'Guards & workers', short: 'Guards', icon: 'team', main: true },
    { to: '/x/mp_sites', label: 'Sites / posts', short: 'Sites', icon: 'pin', main: true },
    { to: '/x/mp_clients', label: 'Clients', short: 'Clients', icon: 'site' },
    { to: '/x/mp_invoices', label: 'Client invoices', short: 'Invoices', icon: 'sale' },
  ],
  routes: [{ path: '/deployment', element: Deployment }],
  expenseCats: ['Uniforms', 'Weapons & ammunition', 'Transport', 'Police verification fees', 'Training', 'Office', 'Other'],
}
