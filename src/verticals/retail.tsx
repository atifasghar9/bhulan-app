import { Link } from 'react-router-dom'
import { api } from '../lib/api'
import { fmtDate, pkr } from '../lib/format'
import { useCompany } from '../lib/session'
import { useLoad } from '../lib/useLoad'
import { Alert, Badge, Spinner } from '../components/ui'
import { register, num, sum, refLabel } from '../generic/registry'
import { Bars, Hello, Kpis, ListCard } from '../generic/Dash'
import { ChartCard, ColumnChart, dayLabel, rsShort } from '../components/charts'
import Pos from '../generic/Pos'
import { localIso, monthStart, todayIso } from '../school/data'
import type { Ctx, Rec } from '../generic/types'
import type { Vertical } from './types'

const today = () => todayIso()
const custBalance = (c: Ctx, id: string) =>
  (c.rt_sales ?? []).filter((s) => s.customer_id === id).reduce((a, s) => a + num(s.total) - num(s.paid), 0) -
  sum((c.rt_payments ?? []).filter((p) => p.customer_id === id), 'amount')

register(
  {
    key: 'products', table: 'rt_products', title: 'Products', one: 'product', label: 'name', order: 'name',
    sub: (r) => `${r.barcode ?? ''} · ${r.category ?? ''}`,
    fields: [
      { key: 'name', label: 'Name', required: true },
      { key: 'barcode', label: 'Barcode', hint: 'Scan or type the code on the pack' },
      { key: 'category', label: 'Category', filter: true, type: 'select', options: ['Grocery', 'Beverages', 'Dairy', 'Snacks', 'Personal care', 'Household'].map((x) => ({ value: x, label: x })) },
      { key: 'unit', label: 'Unit', default: 'pcs' },
      { key: 'cost', label: 'Cost price', type: 'money', list: true },
      { key: 'price', label: 'Sale price', type: 'money', list: true, required: true },
      { key: 'stock', label: 'In stock', type: 'number', list: true, default: 0 },
      { key: 'reorder', label: 'Reorder at', type: 'number', default: 10 },
    ],
    cols: [{ label: 'Stock value', num: true, render: (r) => pkr(num(r.stock) * num(r.cost)) },
      { label: 'Status', render: (r) => (num(r.stock) <= num(r.reorder) ? <Badge tone="red">Reorder</Badge> : <Badge tone="green">OK</Badge>) }],
    kpis: (rows) => [
      { label: 'Products', value: String(rows.length) },
      { label: 'Stock value', value: pkr(rows.reduce((s, r) => s + num(r.stock) * num(r.cost), 0)), foot: 'At cost price' },
      { label: 'Low stock', value: String(rows.filter((r) => num(r.stock) <= num(r.reorder)).length), tone: rows.some((r) => num(r.stock) <= num(r.reorder)) ? 'red' : undefined },
      { label: 'Profit margin', value: `${Math.round((rows.reduce((s, r) => s + num(r.price) - num(r.cost), 0) / Math.max(1, rows.reduce((s, r) => s + num(r.price), 0))) * 100)}%`, foot: 'Average on price' },
    ],
    actions: [{ label: 'Purchases', to: '/x/rt_purchases' }],
  },
  {
    key: 'rt_customers', title: 'Customers (udhaar)', one: 'customer', label: 'name', order: 'name', needs: ['rt_sales', 'rt_payments'],
    sub: (r) => `${r.phone ?? ''} · ${r.area ?? ''}`,
    fields: [
      { key: 'name', label: 'Name', required: true }, { key: 'phone', label: 'Phone', type: 'phone', list: true },
      { key: 'area', label: 'Area' }, { key: 'credit_limit', label: 'Credit limit', type: 'money' },
    ],
    cols: [{ label: 'Udhaar balance', num: true, render: (r, c) => { const b = custBalance(c, r.id); return <strong className={b > 0 ? 'neg' : ''}>{pkr(b)}</strong> } }],
    kpis: (rows, c) => {
      const bal = rows.map((r) => custBalance(c, r.id))
      return [
        { label: 'Customers', value: String(rows.length) },
        { label: 'Total udhaar', value: pkr(bal.reduce((s, b) => s + Math.max(0, b), 0)), tone: 'red', foot: `${bal.filter((b) => b > 0).length} owe money` },
        { label: 'Received this month', value: pkr(sum((c.rt_payments ?? []).filter((p) => String(p.date) >= monthStart(today())), 'amount')) },
      ]
    },
    children: [{ entity: 'rt_sales', fk: 'customer_id', title: 'Bills' }, { entity: 'rt_payments', fk: 'customer_id', title: 'Payments received' }],
    actions: [{ label: 'Receive payment', to: '/x/rt_payments?new=1' }],
  },
  {
    key: 'rt_sales', title: 'Bills', one: 'bill', label: 'bill_no', order: 'date', desc: true,
    sub: (r, c) => `${fmtDate(String(r.date))} · ${r.customer_id ? refLabel(c, 'rt_customers', r.customer_id) : 'Walk-in'}`,
    fields: [
      { key: 'bill_no', label: 'Bill no.' }, { key: 'date', label: 'Date', type: 'date', default: today },
      { key: 'customer_id', label: 'Customer', type: 'ref', ref: 'rt_customers', filter: true },
      { key: 'items_count', label: 'Items', type: 'number', list: true },
      { key: 'total', label: 'Total', type: 'money', list: true }, { key: 'paid', label: 'Paid', type: 'money', list: true },
      { key: 'method', label: 'Paid by', type: 'select', filter: true, options: [{ value: 'cash', label: 'Cash' }, { value: 'card', label: 'Card' }, { value: 'easypaisa', label: 'Easypaisa' }, { value: 'jazzcash', label: 'JazzCash' }, { value: 'bank', label: 'Bank' }] },
    ],
    cols: [{ label: 'Status', render: (r) => (num(r.paid) >= num(r.total) ? <Badge tone="green">Paid</Badge> : <Badge tone="red">Udhaar</Badge>) }],
    kpis: (rows) => {
      const t = rows.filter((r) => r.date === today()), m = rows.filter((r) => String(r.date) >= monthStart(today()))
      return [
        { label: 'Sales today', value: pkr(sum(t, 'total')), foot: `${t.length} bills` },
        { label: 'This month', value: pkr(sum(m, 'total')), foot: `${m.length} bills` },
        { label: 'Credit given this month', value: pkr(m.reduce((s, r) => s + num(r.total) - num(r.paid), 0)), tone: 'amber' },
      ]
    },
    children: [{ entity: 'rt_sale_lines', fk: 'sale_id', title: 'Items' }],
    actions: [{ label: 'New sale (POS)', to: '/pos' }],
  },
  {
    key: 'rt_sale_lines', title: 'Bill items', one: 'item', label: 'name',
    fields: [{ key: 'sale_id', label: 'Bill', type: 'ref', ref: 'rt_sales' }, { key: 'name', label: 'Item' }, { key: 'qty', label: 'Qty', type: 'number', list: true }, { key: 'rate', label: 'Rate', type: 'money', list: true }, { key: 'amount', label: 'Amount', type: 'money', list: true }],
  },
  {
    key: 'rt_payments', title: 'Udhaar payments', one: 'payment', label: 'customer_name', order: 'date', desc: true, needs: ['rt_customers'],
    fields: [
      { key: 'customer_id', label: 'Customer', type: 'ref', ref: 'rt_customers', required: true, list: true },
      { key: 'customer_name', label: 'Received from' },
      { key: 'date', label: 'Date', type: 'date', default: today, list: true }, { key: 'amount', label: 'Amount', type: 'money', required: true, list: true },
      { key: 'method', label: 'Method', default: 'cash' },
    ],
    afterInsert: async (r) => {
      const cs = await api.t.list<Rec>('rt_customers', String(r.company_id), { eq: { id: String(r.customer_id) } })
      if (cs[0] && !r.customer_name) await api.t.update('rt_payments', r.id, { customer_name: cs[0].name })
    },
  },
  {
    key: 'rt_purchases', title: 'Purchases', one: 'purchase', label: 'supplier', order: 'date', desc: true,
    intro: 'Stock bought from suppliers. Saving adds it to stock.',
    fields: [
      { key: 'supplier', label: 'Supplier', required: true }, { key: 'date', label: 'Date', type: 'date', default: today, list: true },
      { key: 'product_id', label: 'Product', type: 'ref', ref: 'products', required: true, list: true },
      { key: 'qty', label: 'Qty', type: 'number', required: true, list: true }, { key: 'cost', label: 'Cost each', type: 'money', required: true },
      { key: 'total', label: 'Total', type: 'money', list: true, hint: 'Leave empty to work it out' },
    ],
    afterInsert: async (r) => {
      const [p] = await api.t.list<Rec>('rt_products', String(r.company_id), { eq: { id: String(r.product_id) } })
      if (p) await api.t.update('rt_products', p.id, { stock: num(p.stock) + num(r.qty), cost: num(r.cost) })
      if (!r.total) await api.t.update('rt_purchases', r.id, { total: num(r.qty) * num(r.cost) })
    },
  },
  {
    key: 'rt_cash', title: 'Daily cash closing', one: 'closing', label: 'date', order: 'date', desc: true, needs: ['rt_sales', 'rt_payments'],
    intro: 'Count the drawer at closing and compare with what the system expects.',
    fields: [
      { key: 'date', label: 'Date', type: 'date', default: today, required: true },
      { key: 'opening', label: 'Opening cash', type: 'money', list: true }, { key: 'expenses', label: 'Paid from drawer', type: 'money', list: true },
      { key: 'counted', label: 'Cash counted', type: 'money', list: true, required: true }, { key: 'note', label: 'Note', wide: true },
    ],
    cols: [
      { label: 'Expected', num: true, render: (r, c) => pkr(expected(r, c)) },
      { label: 'Difference', num: true, render: (r, c) => { const d = num(r.counted) - expected(r, c); return <strong className={d < 0 ? 'neg' : d > 0 ? 'pos' : ''}>{pkr(d)}</strong> } },
    ],
  },
)

function expected(r: Rec, c: Ctx) {
  const day = String(r.date)
  const cashSales = (c.rt_sales ?? []).filter((s) => s.date === day && s.method === 'cash').reduce((a, s) => a + num(s.paid), 0)
  const cashIn = (c.rt_payments ?? []).filter((p) => p.date === day && p.method === 'cash').reduce((a, p) => a + num(p.amount), 0)
  return num(r.opening) + cashSales + cashIn - num(r.expenses)
}

function RetailDashboard() {
  const { company } = useCompany()
  const cid = company.id
  const { data, error, loading } = useLoad(async () => {
    const [products, sales, lines, customers, payments] = await Promise.all(['rt_products', 'rt_sales', 'rt_sale_lines', 'rt_customers', 'rt_payments'].map((t) => api.t.list<Rec>(t, cid)))
    return { products, rt_sales: sales, lines, customers, rt_payments: payments }
  }, [cid])
  if (loading) return <Spinner />
  if (error) return <Alert>{error}</Alert>
  const d = data!
  const td = today(), ms = monthStart(td)
  const tSales = d.rt_sales.filter((s) => s.date === td)
  const mSales = d.rt_sales.filter((s) => String(s.date) >= ms)
  const owe = d.customers.map((c) => ({ c, b: custBalance(d as unknown as Ctx, c.id) })).filter((x) => x.b > 0).sort((a, b) => b.b - a.b)
  const low = d.products.filter((p) => num(p.stock) <= num(p.reorder))
  const weekIds = new Set(d.rt_sales.filter((s) => String(s.date) >= dayOffset(-7)).map((s) => s.id))
  const top = new Map<string, number>()
  for (const l of d.lines) if (weekIds.has(String(l.sale_id))) top.set(String(l.name), (top.get(String(l.name)) ?? 0) + num(l.amount))
  const profit = mSales.reduce((s, x) => s + num(x.total), 0) - d.lines.filter((l) => mSales.some((s) => s.id === l.sale_id)).reduce((s, l) => s + num(l.qty) * num(d.products.find((p) => p.id === l.item_id)?.cost), 0)
  return (
    <>
      <Hello actions={<><Link to="/x/rt_cash" className="btn btn-ghost">Cash closing</Link><Link to="/pos" className="btn btn-primary">New sale</Link></>} />
      <Kpis items={[
        { label: 'Sales today', value: pkr(sum(tSales, 'total')), foot: `${tSales.length} bills`, to: '/x/rt_sales' },
        { label: 'This month', value: pkr(sum(mSales, 'total')), foot: `Gross profit about ${pkr(profit)}` },
        { label: 'Udhaar to collect', value: pkr(owe.reduce((s, x) => s + x.b, 0)), foot: `${owe.length} customers`, tone: 'red', to: '/x/rt_customers' },
        { label: 'Low stock', value: String(low.length), foot: 'Items to reorder', tone: low.length ? 'amber' : undefined, to: '/x/products' },
      ]} />
      <div className="chart-row">
        <ChartCard title="Sales per day, last 2 weeks" to="/x/rt_sales" link="All sales">
          <ColumnChart rows={Array.from({ length: 14 }, (_, i) => dayOffset(i - 13)).map((day) => { const v = sum(d.rt_sales.filter((s) => s.date === day), 'total'); return { key: day, label: dayLabel(day), value: v, tip: `${dayLabel(day)}: ${pkr(v)}` } })} fmt={rsShort} label="Sales per day, last 2 weeks" />
        </ChartCard>
        <Bars title="Best sellers this week" rows={[...top.entries()].sort((a, b) => b[1] - a[1]).slice(0, 8).map(([label, value]) => ({ label, value }))} fmt={pkr} />
      </div>
      <div className="grid-2">
        <ListCard title="Udhaar: who owes" to="/x/rt_customers" items={owe.slice(0, 6).map(({ c, b }) => ({ key: c.id, to: `/x/rt_customers/${c.id}`, main: String(c.name), sub: String(c.phone ?? ''), right: <Badge tone="red">{pkr(b)}</Badge> }))} />
        <ListCard title="Reorder soon" to="/x/products" items={low.slice(0, 6).map((p) => ({ key: p.id, to: `/x/products/${p.id}`, main: String(p.name), sub: `${num(p.stock)} ${p.unit ?? ''} left`, right: <Badge tone="amber">Reorder</Badge> }))} empty="Stock is fine" />
      </div>
    </>
  )
}
function dayOffset(n: number) { const d = new Date(); d.setDate(d.getDate() + n); return localIso(d) }

const PosPage = () => <Pos cfg={{ title: 'Point of sale', items: 'rt_products', nameKey: 'name', priceKey: 'price', stockKey: 'stock', codeKey: 'barcode', groupKey: 'category', sales: 'rt_sales', lines: 'rt_sale_lines', customers: 'rt_customers', prefix: 'INV' }} />

export const retail: Vertical = {
  id: 'retail', name: 'Shop / retail', match: /retail|shop|store|mart/i,
  Dashboard: RetailDashboard,
  nav: [
    { to: '/pos', label: 'Point of sale', short: 'POS', icon: 'scan', main: true },
    { to: '/x/products', label: 'Products & stock', short: 'Stock', icon: 'box', main: true },
    { to: '/x/rt_sales', label: 'Bills', short: 'Bills', icon: 'sale', main: true },
    { to: '/x/rt_customers', label: 'Udhaar (credit)', short: 'Udhaar', icon: 'crm' },
    { to: '/x/rt_purchases', label: 'Purchases', short: 'Purchases', icon: 'truck' },
    { to: '/x/rt_cash', label: 'Daily cash closing', short: 'Cash', icon: 'cash' },
  ],
  routes: [{ path: '/pos', element: PosPage }],
  expenseCats: ['Rent', 'Electricity', 'Staff food', 'Transport', 'Packing', 'Repairs', 'Other'],
}
