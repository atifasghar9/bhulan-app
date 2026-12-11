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
import { ChartCard, ColumnChart, dayLabel, lastDays, lastMonths, monLabel, rsShort } from '../components/charts'
import type { Ctx, Rec } from '../generic/types'
import type { Vertical } from './types'

const today = () => todayIso()
const ORDER = [{ value: 'planned', label: 'Planned', tone: 'grey' as const }, { value: 'running', label: 'Running', tone: 'navy' as const }, { value: 'done', label: 'Completed', tone: 'green' as const }]

register(
  {
    key: 'mfg_materials', title: 'Raw materials', one: 'material', label: 'name', order: 'name',
    fields: [{ key: 'name', label: 'Material', required: true }, { key: 'unit', label: 'Unit', list: true }, { key: 'stock', label: 'In stock', type: 'number', list: true }, { key: 'cost', label: 'Cost per unit', type: 'money', list: true }, { key: 'reorder', label: 'Reorder at', type: 'number' }],
    cols: [{ label: 'Value', num: true, render: (r) => pkr(num(r.stock) * num(r.cost)) }, { label: 'Status', render: (r) => (num(r.stock) <= num(r.reorder) ? <Badge tone="red">Reorder</Badge> : <Badge tone="green">OK</Badge>) }],
    kpis: (rows) => [{ label: 'Materials', value: String(rows.length) }, { label: 'Stock value', value: pkr(rows.reduce((s, r) => s + num(r.stock) * num(r.cost), 0)) }, { label: 'Low stock', value: String(rows.filter((r) => num(r.stock) <= num(r.reorder)).length), tone: 'amber' }],
  },
  {
    key: 'mfg_products', title: 'Finished goods', one: 'product', label: 'name', order: 'name', needs: ['mfg_bom', 'mfg_materials'],
    sub: (r) => String(r.sku ?? ''),
    fields: [{ key: 'name', label: 'Product', required: true }, { key: 'sku', label: 'Code' }, { key: 'price', label: 'Sale price', type: 'money', list: true }, { key: 'stock', label: 'In stock', type: 'number', list: true }],
    cols: [{ label: 'Material cost / unit', num: true, render: (r, c) => pkr(unitCost(c, r.id)) }, { label: 'Margin', num: true, render: (r, c) => `${Math.round(((num(r.price) - unitCost(c, r.id)) / Math.max(1, num(r.price))) * 100)}%` }],
    children: [{ entity: 'mfg_bom', fk: 'product_id', title: 'Recipe (bill of materials)' }, { entity: 'mfg_orders', fk: 'product_id', title: 'Production orders' }],
  },
  {
    key: 'mfg_bom', title: 'Recipes (BOM)', one: 'recipe line', label: 'line', needs: ['mfg_products', 'mfg_materials'],
    fields: [{ key: 'line', label: 'Line', default: 'Material' }, { key: 'product_id', label: 'Product', type: 'ref', ref: 'mfg_products', required: true, list: true, filter: true }, { key: 'material_id', label: 'Material', type: 'ref', ref: 'mfg_materials', required: true, list: true }, { key: 'qty', label: 'Qty per unit', type: 'number', required: true, list: true }],
  },
  {
    key: 'mfg_orders', title: 'Production orders', one: 'order', label: 'order_no', order: 'date', desc: true,
    sub: (r, c) => `${refLabel(c, 'mfg_products', r.product_id)} · ${fmtDate(String(r.date))}`,
    fields: [{ key: 'order_no', label: 'Order no.', required: true }, { key: 'product_id', label: 'Product', type: 'ref', ref: 'mfg_products', required: true, list: true, filter: true }, { key: 'qty', label: 'Qty to make', type: 'number', required: true, list: true }, { key: 'date', label: 'Planned date', type: 'date', default: today }, { key: 'wastage_pct', label: 'Wastage %', type: 'number', default: 3 }, { key: 'status', label: 'Status', type: 'select', options: ORDER, list: true, filter: true, default: 'planned' }, { key: 'cost', label: 'Material cost', type: 'money', list: true }],
    actions: [{ label: 'Production board', to: '/production' }],
  },
  {
    key: 'mfg_sales', title: 'Sales orders', one: 'sales order', label: 'order_no', order: 'date', desc: true,
    sub: (r, c) => `${r.customer} · ${refLabel(c, 'mfg_products', r.product_id)}`,
    fields: [{ key: 'order_no', label: 'Order no.', required: true }, { key: 'customer', label: 'Customer', required: true }, { key: 'product_id', label: 'Product', type: 'ref', ref: 'mfg_products', required: true }, { key: 'qty', label: 'Qty', type: 'number', list: true }, { key: 'rate', label: 'Rate', type: 'money' }, { key: 'date', label: 'Date', type: 'date', default: today, list: true }, { key: 'status', label: 'Status', type: 'select', options: [{ value: 'pending', label: 'Pending', tone: 'amber' }, { value: 'dispatched', label: 'Dispatched', tone: 'green' }], list: true, filter: true, default: 'pending' }, { key: 'paid', label: 'Received', type: 'money' }],
    cols: [{ label: 'Amount', num: true, render: (r) => pkr(num(r.qty) * num(r.rate)) }],
    kpis: (rows) => [{ label: 'Orders pending', value: String(rows.filter((r) => r.status === 'pending').length), tone: 'amber' }, { label: 'Sales this month', value: pkr(rows.filter((r) => String(r.date) >= monthStart(today())).reduce((s, r) => s + num(r.qty) * num(r.rate), 0)) }, { label: 'To receive', value: pkr(rows.reduce((s, r) => s + num(r.qty) * num(r.rate) - num(r.paid), 0)), tone: 'red' }],
  },
  {
    key: 'mfg_machines', title: 'Machines & maintenance', one: 'machine', label: 'name',
    fields: [{ key: 'name', label: 'Machine', required: true }, { key: 'type', label: 'Type', list: true }, { key: 'last_service', label: 'Last service', type: 'date', list: true }, { key: 'next_service', label: 'Next service', type: 'date', list: true }, { key: 'status', label: 'Status', type: 'select', list: true, options: [{ value: 'running', label: 'Running', tone: 'green' }, { value: 'maintenance', label: 'In maintenance', tone: 'amber' }, { value: 'down', label: 'Breakdown', tone: 'red' }], default: 'running' }],
    cols: [{ label: 'Service', render: (r) => (String(r.next_service) < today() ? <Badge tone="red">Overdue</Badge> : <Badge tone="green">OK</Badge>) }],
  },
)

function unitCost(c: Ctx, productId: string) {
  return (c.mfg_bom ?? []).filter((b) => b.product_id === productId).reduce((s, b) => s + num(b.qty) * num((c.mfg_materials ?? []).find((m) => m.id === b.material_id)?.cost), 0)
}
async function loadAll(cid: string): Promise<Ctx> {
  const keys = ['mfg_materials', 'mfg_products', 'mfg_bom', 'mfg_orders', 'mfg_sales', 'mfg_machines']
  const lists = await Promise.all(keys.map((k) => api.t.list<Rec>(k, cid)))
  return Object.fromEntries(keys.map((k, i) => [k, lists[i]]))
}

function Production() {
  const { company } = useCompany()
  const cid = company.id
  const { data, error, loading, reload } = useLoad(() => loadAll(cid), [cid])
  const [msg, setMsg] = useState<{ kind: 'ok' | 'error'; text: string } | null>(null)
  if (loading && !data) return <Spinner />
  if (error) return <Alert>{error}</Alert>
  const c = data!
  const need = (o: Rec) => (c.mfg_bom ?? []).filter((b) => b.product_id === o.product_id).map((b) => {
    const m = (c.mfg_materials ?? []).find((x) => x.id === b.material_id)!
    const q = num(b.qty) * num(o.qty) * (1 + num(o.wastage_pct) / 100)
    return { m, q, ok: num(m?.stock) >= q }
  })
  async function complete(o: Rec) {
    setMsg(null)
    const n = need(o)
    if (n.some((x) => !x.ok)) { setMsg({ kind: 'error', text: tr('Not enough material in stock for this order.') }); return }
    try {
      for (const x of n) await api.t.update('mfg_materials', x.m.id, { stock: Math.round((num(x.m.stock) - x.q) * 100) / 100 })
      const p = (c.mfg_products ?? []).find((x) => x.id === o.product_id)!
      await api.t.update('mfg_products', p.id, { stock: num(p.stock) + num(o.qty) })
      await api.t.update('mfg_orders', o.id, { status: 'done', done_on: today(), cost: Math.round(n.reduce((s, x) => s + x.q * num(x.m.cost), 0)) })
      setMsg({ kind: 'ok', text: `${o.order_no}: ${num(o.qty)} × ${p.name} ${tr('added to stock, materials deducted.')}` }); reload()
    } catch (er) { setMsg({ kind: 'error', text: errMsg(er) }) }
  }
  const cols = ORDER.map((s) => ({ s, list: (c.mfg_orders ?? []).filter((o) => o.status === s.value).slice(0, s.value === 'done' ? 6 : 50) }))
  return (
    <>
      <PageHead title={tr('Production board')} sub={tr('Completing an order takes materials out by the recipe and adds finished goods to stock.')} actions={<Link to="/x/mfg_orders?new=1" className="btn btn-primary">+ {tr('New order')}</Link>} />
      {msg && <Alert kind={msg.kind}>{msg.text}</Alert>}
      <div className="board">
        {cols.map(({ s, list }) => (
          <section key={s.value} className="board-col">
            <h3>{tr(s.label)} <span className="muted">({list.length})</span></h3>
            {list.map((o) => (
              <div key={o.id} className="board-card">
                <Link to={`/x/mfg_orders/${o.id}`}><strong>{String(o.order_no)}</strong></Link>
                <span>{num(o.qty).toLocaleString()} × {refLabel(c, 'mfg_products', o.product_id)}</span>
                {s.value !== 'done' ? (
                  <>
                    <ul className="need">{need(o).map((x) => <li key={String(x.m?.id)} className={x.ok ? '' : 'neg'}>{String(x.m?.name ?? "")}: {Math.round(x.q).toLocaleString()} {String(x.m?.unit ?? "")}</li>)}</ul>
                    <div className="row-actions">
                      {s.value === 'planned' && <button className="btn btn-sm btn-ghost" onClick={async () => { await api.t.update('mfg_orders', o.id, { status: 'running' }); reload() }}>{tr('Start')}</button>}
                      <button className="btn btn-sm btn-primary" onClick={() => complete(o)}>{tr('Complete')}</button>
                    </div>
                  </>
                ) : <span className="muted small">{fmtDate(String(o.done_on ?? o.date))} · {pkr(num(o.cost))}</span>}
              </div>
            ))}
          </section>
        ))}
      </div>
    </>
  )
}

function MfgDashboard() {
  const { company } = useCompany()
  const { data, error, loading } = useLoad(() => loadAll(company.id), [company.id])
  if (loading) return <Spinner />
  if (error) return <Alert>{error}</Alert>
  const c = data!
  const ms = monthStart(today())
  const made = (c.mfg_orders ?? []).filter((o) => o.status === 'done' && String(o.done_on ?? o.date) >= ms)
  const pend = (c.mfg_sales ?? []).filter((s) => s.status === 'pending')
  const low = (c.mfg_materials ?? []).filter((m) => num(m.stock) <= num(m.reorder))
  const service = (c.mfg_machines ?? []).filter((m) => String(m.next_service) <= today() || m.status !== 'running')
  const byProduct = (c.mfg_products ?? []).map((p) => ({ label: String(p.name), value: sum(made.filter((o) => o.product_id === p.id), 'qty') }))
  return (
    <>
      <Hello actions={<><Link to="/x/mfg_sales?new=1" className="btn btn-ghost">New sales order</Link><Link to="/production" className="btn btn-primary">Production board</Link></>} />
      <Kpis items={[
        { label: 'Made this month', value: sum(made, 'qty').toLocaleString(), foot: `${made.length} orders · ${pkr(sum(made, 'cost'))} material`, to: '/production' },
        { label: 'Orders running', value: String((c.mfg_orders ?? []).filter((o) => o.status !== 'done').length), to: '/production' },
        { label: 'Sales orders pending', value: String(pend.length), foot: pkr(pend.reduce((s, x) => s + num(x.qty) * num(x.rate), 0)), tone: 'amber', to: '/x/mfg_sales' },
        { label: 'Finished goods value', value: pkr((c.mfg_products ?? []).reduce((s, p) => s + num(p.stock) * num(p.price), 0)), to: '/x/mfg_products' },
      ]} />
      <div className="chart-row">
        <ChartCard title="Units made per day" sub={tr('Last 4 weeks, finished orders')} to="/production" link="Production board">
          <ColumnChart label="Units made per day" fmt={(n) => n.toLocaleString()} rows={lastDays(28).map((day) => { const v = sum((c.mfg_orders ?? []).filter((o) => o.status === 'done' && String(o.done_on ?? o.date) === day), 'qty'); return { key: day, label: dayLabel(day), value: v, tip: `${dayLabel(day)}: ${v.toLocaleString()} ${tr('units')}` } })} />
        </ChartCard>
        <ChartCard title="Sales orders per month" to="/x/mfg_sales" link="Sales orders">
          <ColumnChart label="Sales orders per month" fmt={rsShort} rows={lastMonths(6).map((m) => { const v = (c.mfg_sales ?? []).filter((x) => String(x.date).slice(0, 7) === m.slice(0, 7)).reduce((s, x) => s + num(x.qty) * num(x.rate), 0); return { key: m, label: monLabel(m), value: v, tip: `${monLabel(m)}: ${pkr(v)}` } }).filter((x, i, a) => x.value > 0 || a.slice(0, i).some((y) => y.value > 0))} />
        </ChartCard>
      </div>
      <div className="grid-2">
        <Bars title="Production this month (units)" rows={byProduct} fmt={(n) => n.toLocaleString()} />
        <div className="stack">
          <ListCard title="Raw material to reorder" to="/x/mfg_materials" items={low.map((m) => ({ key: m.id, main: String(m.name), sub: `${num(m.stock)} ${m.unit} left`, right: <Badge tone="red">Reorder</Badge> }))} empty="Stock is fine" />
          <ListCard title="Machines needing attention" to="/x/mfg_machines" items={service.map((m) => ({ key: m.id, to: `/x/mfg_machines/${m.id}`, main: String(m.name), sub: `${tr('Next service')} ${fmtDate(String(m.next_service))}`, right: <Badge tone={m.status === 'down' ? 'red' : 'amber'}>{m.status === 'running' ? 'Service due' : String(m.status)}</Badge> }))} empty="All machines fine" />
        </div>
      </div>
    </>
  )
}

export const manufacturing: Vertical = {
  id: 'manufacturing', name: 'Manufacturing', match: /manufact|factory|industr/i,
  Dashboard: MfgDashboard,
  nav: [
    { to: '/production', label: 'Production board', short: 'Production', icon: 'factory', main: true },
    { to: '/x/mfg_products', label: 'Finished goods', short: 'Goods', icon: 'box', main: true },
    { to: '/x/mfg_materials', label: 'Raw materials', short: 'Materials', icon: 'grid', main: true },
    { to: '/x/mfg_bom', label: 'Recipes (BOM)', short: 'BOM', icon: 'book' },
    { to: '/x/mfg_orders', label: 'Production orders', short: 'Orders', icon: 'task' },
    { to: '/x/mfg_sales', label: 'Sales orders', short: 'Sales', icon: 'sale' },
    { to: '/x/mfg_machines', label: 'Machines', short: 'Machines', icon: 'gear' },
  ],
  routes: [{ path: '/production', element: Production }],
  expenseCats: ['Electricity', 'Fuel', 'Repairs', 'Transport', 'Staff food', 'Packing', 'Other'],
}
