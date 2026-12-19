import { Link } from 'react-router-dom'
import { api } from '../lib/api'
import { fmtDate, pkr } from '../lib/format'
import { useCompany } from '../lib/session'
import { useLoad } from '../lib/useLoad'
import { Alert, Badge, Spinner } from '../components/ui'
import { register, num, sum, refLabel } from '../generic/registry'
import { Bars, Hello, Kpis, ListCard } from '../generic/Dash'
import { monthStart, todayIso } from '../school/data'
import { tr } from '../i18n'
import { ChartCard, ColumnChart, Donut, lastMonths, monLabel, rsShort } from '../components/charts'
import type { Ctx, Rec } from '../generic/types'
import type { Vertical } from './types'

const today = () => todayIso()
const addDays = (iso: string, n: number) => { const d = new Date(iso + 'T00:00:00'); d.setDate(d.getDate() + n); return d.toISOString().slice(0, 10) }
const opts = (a: string[]) => a.map((v) => ({ value: v, label: v }))
const autoNo = (p: string) => () => `${p}-${String(Date.now()).slice(-6)}`

export const SERVICES = ['Air ticket', 'Umrah package', 'Hajj package', 'Visa', 'Hotel', 'Tour package', 'Transport', 'Travel insurance', 'Other']
const STATUS = [
  { value: 'enquiry', label: 'Enquiry', tone: 'grey' as const },
  { value: 'confirmed', label: 'Confirmed', tone: 'amber' as const },
  { value: 'issued', label: 'Ticket issued', tone: 'navy' as const },
  { value: 'travelled', label: 'Travelled', tone: 'green' as const },
  { value: 'cancelled', label: 'Cancelled', tone: 'red' as const },
]
const VISA = [
  { value: 'documents', label: 'Documents pending', tone: 'grey' as const },
  { value: 'submitted', label: 'Submitted', tone: 'amber' as const },
  { value: 'approved', label: 'Approved', tone: 'green' as const },
  { value: 'rejected', label: 'Rejected', tone: 'red' as const },
  { value: 'collected', label: 'Passport returned', tone: 'navy' as const },
]
const METHODS = opts(['Cash', 'Bank transfer', 'Easypaisa', 'JazzCash', 'Cheque', 'Card'])

/** Enquiries don't count. A cancelled booking counts only for the charges kept. */
export const billed = (b: Rec) => b.status === 'enquiry' ? 0 : b.status === 'cancelled' ? num(b.cancel_charge) : num(b.price)
export const costOf = (b: Rec) => b.status === 'enquiry' || b.status === 'cancelled' ? 0 : num(b.cost)
const counts = (b: Rec) => b.status !== 'enquiry' && !(b.status === 'cancelled' && !num(b.cancel_charge))
/** A refund paid back to the customer reduces what they have paid. */
const signed = (p: Rec) => (p.kind === 'refund' ? -1 : 1) * num(p.amount)

export const receivedFor = (c: Ctx, key: 'booking_id' | 'customer_id', id: string) => (c.trv_payments ?? []).filter((p) => p[key] === id).reduce((s, p) => s + signed(p), 0)
export const customerOwes = (c: Ctx, id: string) => (c.trv_bookings ?? []).filter((b) => b.customer_id === id).reduce((s, b) => s + billed(b), 0) - receivedFor(c, 'customer_id', id)
export const supplierOwed = (c: Ctx, s: Rec) =>
  num(s.opening_balance) + (c.trv_bookings ?? []).filter((b) => b.supplier_id === s.id).reduce((t, b) => t + costOf(b), 0) - sum((c.trv_supplier_payments ?? []).filter((p) => p.supplier_id === s.id), 'amount')
const expiresSoon = (r: Rec) => !!r.passport_expiry && String(r.passport_expiry) <= addDays(today(), 182)

register(
  {
    key: 'trv_customers', title: 'Customers', one: 'customer', label: 'name', order: 'name', needs: ['trv_bookings', 'trv_payments'],
    sub: (r) => [r.phone, r.city].filter(Boolean).join(' · '),
    fields: [
      { key: 'name', label: 'Full name (as on passport)', required: true },
      { key: 'phone', label: 'Phone / WhatsApp', type: 'phone', list: true },
      { key: 'cnic', label: 'CNIC' },
      { key: 'passport_no', label: 'Passport no.', list: true },
      { key: 'passport_expiry', label: 'Passport expiry', type: 'date', list: true },
      { key: 'date_of_birth', label: 'Date of birth', type: 'date' },
      { key: 'city', label: 'City' },
      { key: 'type', label: 'Customer type', type: 'select', options: opts(['Individual', 'Family', 'Corporate', 'Sub-agent']), default: 'Individual', filter: true },
      { key: 'notes', label: 'Notes', type: 'textarea' },
    ],
    cols: [
      { label: 'Passport', render: (r) => !r.passport_expiry ? '-' : String(r.passport_expiry) < today() ? <Badge tone="red">{tr('Expired')}</Badge> : expiresSoon(r) ? <Badge tone="amber">{tr('Expires soon')}</Badge> : <Badge tone="green">{tr('Valid')}</Badge> },
      { label: 'Balance due', num: true, render: (r, c) => pkr(customerOwes(c, r.id)) },
    ],
    children: [{ entity: 'trv_bookings', fk: 'customer_id', title: 'Bookings' }, { entity: 'trv_payments', fk: 'customer_id', title: 'Payments' }, { entity: 'trv_visas', fk: 'customer_id', title: 'Visas' }],
    kpis: (rows, c) => [
      { label: 'Customers', value: String(rows.length) },
      { label: 'Passports expiring in 6 months', value: String(rows.filter(expiresSoon).length), tone: 'amber' },
      { label: 'Customers owe you', value: pkr(rows.reduce((s, r) => s + Math.max(0, customerOwes(c, r.id)), 0)), tone: 'red' },
    ],
  },
  {
    key: 'trv_suppliers', title: 'Suppliers', one: 'supplier', label: 'name', order: 'name', needs: ['trv_bookings', 'trv_supplier_payments'],
    intro: 'Airlines, ticketing consolidators, hotels, visa agents and transport',
    sub: (r) => String(r.type ?? ''),
    fields: [
      { key: 'name', label: 'Name', required: true },
      { key: 'type', label: 'Type', type: 'select', options: opts(['Airline / consolidator', 'Hotel', 'Visa agent', 'Umrah / Hajj operator', 'Transport', 'Insurance', 'Other']), list: true, filter: true },
      { key: 'phone', label: 'Phone', type: 'phone', list: true },
      { key: 'account', label: 'Account / IATA code' },
      { key: 'opening_balance', label: 'Opening balance you owe', type: 'money' },
      { key: 'notes', label: 'Notes', type: 'textarea' },
    ],
    cols: [{ label: 'You owe', num: true, render: (r, c) => pkr(supplierOwed(c, r)) }],
    children: [{ entity: 'trv_bookings', fk: 'supplier_id', title: 'Bookings' }, { entity: 'trv_supplier_payments', fk: 'supplier_id', title: 'Payments made' }],
    kpis: (rows, c) => [{ label: 'You owe suppliers', value: pkr(rows.reduce((s, r) => s + Math.max(0, supplierOwed(c, r)), 0)), tone: 'red' }],
  },
  {
    key: 'trv_bookings', title: 'Bookings', one: 'booking', label: 'ref_no', order: 'date', desc: true, needs: ['trv_customers', 'trv_suppliers', 'trv_payments'],
    sub: (r, c) => `${refLabel(c, 'trv_customers', r.customer_id)} · ${tr(String(r.service ?? ''))}${r.sector ? ' · ' + r.sector : ''}`,
    fields: [
      { key: 'ref_no', label: 'Booking no.', required: true, default: autoNo('B') },
      { key: 'date', label: 'Booking date', type: 'date', default: today },
      { key: 'customer_id', label: 'Customer', type: 'ref', ref: 'trv_customers', required: true, filter: true },
      { key: 'service', label: 'Service', type: 'select', options: opts(SERVICES), required: true, default: 'Air ticket', list: true, filter: true },
      { key: 'supplier_id', label: 'Supplier', type: 'ref', ref: 'trv_suppliers', filter: true },
      { key: 'airline', label: 'Airline / hotel' },
      { key: 'sector', label: 'Route / sector', hint: 'e.g. LHE-JED-LHE' },
      { key: 'pnr', label: 'PNR' },
      { key: 'ticket_no', label: 'Ticket / voucher no.' },
      { key: 'travel_date', label: 'Travel date', type: 'date', list: true },
      { key: 'return_date', label: 'Return date', type: 'date' },
      { key: 'pax', label: 'Passengers', type: 'number', default: 1 },
      { key: 'cost', label: 'Cost (paid to supplier)', type: 'money' },
      { key: 'price', label: 'Selling price (to customer)', type: 'money', required: true },
      { key: 'status', label: 'Status', type: 'select', options: STATUS, default: 'confirmed', list: true, filter: true },
      { key: 'cancel_charge', label: 'Charges kept if cancelled', type: 'money', hint: 'Only for cancelled bookings' },
      { key: 'notes', label: 'Notes', type: 'textarea' },
    ],
    cols: [
      { label: 'Price', num: true, render: (r) => pkr(billed(r)) },
      { label: 'Profit', num: true, render: (r) => pkr(billed(r) - costOf(r)) },
      { label: 'Balance due', num: true, render: (r, c) => { const due = billed(r) - receivedFor(c, 'booking_id', r.id); return due > 0 ? <Badge tone="red">{pkr(due)}</Badge> : pkr(due) } },
    ],
    children: [{ entity: 'trv_payments', fk: 'booking_id', title: 'Payments' }],
    kpis: (rows) => {
      const ms = monthStart(today()), m = rows.filter((r) => String(r.date) >= ms)
      return [
        { label: 'Sales this month', value: pkr(m.reduce((s, r) => s + billed(r), 0)) },
        { label: 'Profit this month', value: pkr(m.reduce((s, r) => s + billed(r) - costOf(r), 0)) },
        { label: 'Travelling in next 7 days', value: String(rows.filter((r) => counts(r) && r.status !== 'cancelled' && r.travel_date && String(r.travel_date) >= today() && String(r.travel_date) <= addDays(today(), 7)).length), tone: 'amber' },
      ]
    },
  },
  {
    key: 'trv_payments', title: 'Payments received', one: 'payment', label: 'receipt_no', order: 'date', desc: true, needs: ['trv_customers', 'trv_bookings'],
    sub: (r, c) => `${refLabel(c, 'trv_customers', r.customer_id)} · ${fmtDate(String(r.date))}`,
    fields: [
      { key: 'receipt_no', label: 'Receipt no.', required: true, default: autoNo('R') },
      { key: 'date', label: 'Date', type: 'date', default: today, list: true },
      { key: 'customer_id', label: 'Customer', type: 'ref', ref: 'trv_customers', required: true, filter: true },
      { key: 'booking_id', label: 'For booking', type: 'ref', ref: 'trv_bookings', list: true },
      { key: 'kind', label: 'Type', type: 'select', options: [{ value: 'received', label: 'Received from customer', tone: 'green' }, { value: 'refund', label: 'Refund paid back', tone: 'red' }], default: 'received', required: true, list: true, filter: true },
      { key: 'amount', label: 'Amount', type: 'money', required: true, list: true },
      { key: 'method', label: 'Paid by', type: 'select', options: METHODS, default: 'Cash', list: true, filter: true },
      { key: 'note', label: 'Note' },
    ],
    kpis: (rows) => {
      const td = today(), ms = monthStart(td)
      return [
        { label: 'Received today', value: pkr(rows.filter((r) => r.date === td).reduce((s, r) => s + signed(r), 0)) },
        { label: 'Received this month', value: pkr(rows.filter((r) => String(r.date) >= ms).reduce((s, r) => s + signed(r), 0)) },
      ]
    },
  },
  {
    key: 'trv_supplier_payments', title: 'Supplier payments', one: 'supplier payment', label: 'date', order: 'date', desc: true, needs: ['trv_suppliers'],
    sub: (r, c) => refLabel(c, 'trv_suppliers', r.supplier_id),
    fields: [
      { key: 'date', label: 'Date', type: 'date', default: today, required: true },
      { key: 'supplier_id', label: 'Supplier', type: 'ref', ref: 'trv_suppliers', required: true, list: true, filter: true },
      { key: 'amount', label: 'Amount', type: 'money', required: true, list: true },
      { key: 'method', label: 'Paid by', type: 'select', options: METHODS, default: 'Bank transfer', list: true },
      { key: 'note', label: 'Note' },
    ],
    kpis: (rows) => [{ label: 'Paid this month', value: pkr(sum(rows.filter((r) => String(r.date) >= monthStart(today())), 'amount')) }],
  },
  {
    key: 'trv_visas', title: 'Visa tracking', one: 'visa file', label: 'country', order: 'applied_on', desc: true, needs: ['trv_customers'],
    sub: (r, c) => `${refLabel(c, 'trv_customers', r.customer_id)} · ${tr(String(r.visa_type ?? ''))}`,
    fields: [
      { key: 'country', label: 'Country', required: true },
      { key: 'customer_id', label: 'Customer', type: 'ref', ref: 'trv_customers', required: true, list: true, filter: true },
      { key: 'visa_type', label: 'Visa type', type: 'select', options: opts(['Visit', 'Tourist', 'Umrah', 'Business', 'Work', 'Student', 'Family']), list: true, filter: true },
      { key: 'applied_on', label: 'Applied on', type: 'date', default: today, list: true },
      { key: 'expected_on', label: 'Expected by', type: 'date', list: true },
      { key: 'status', label: 'Status', type: 'select', options: VISA, default: 'documents', list: true, filter: true },
      { key: 'notes', label: 'Notes', type: 'textarea' },
    ],
    kpis: (rows) => [
      { label: 'In process', value: String(rows.filter((r) => r.status === 'documents' || r.status === 'submitted').length), tone: 'amber' },
      { label: 'Approved, passport to return', value: String(rows.filter((r) => r.status === 'approved').length) },
    ],
  },
)

function TravelDashboard() {
  const { company } = useCompany()
  const cid = company.id
  const { data, error, loading } = useLoad(async () => {
    const keys = ['trv_customers', 'trv_suppliers', 'trv_bookings', 'trv_payments', 'trv_supplier_payments', 'trv_visas']
    const lists = await Promise.all(keys.map((t) => api.t.list<Rec>(t, cid)))
    return Object.fromEntries(keys.map((k, i) => [k, lists[i]])) as Ctx
  }, [cid])
  if (loading) return <Spinner />
  if (error) return <Alert>{error}</Alert>
  const c = data!, td = today(), ms = monthStart(td)
  const month = c.trv_bookings.filter((b) => String(b.date) >= ms)
  const sales = month.reduce((s, b) => s + billed(b), 0)
  const profit = month.reduce((s, b) => s + billed(b) - costOf(b), 0)
  const owing = c.trv_customers.map((r) => ({ r, due: customerOwes(c, r.id) })).filter((x) => x.due > 0).sort((a, b) => b.due - a.due)
  const payable = c.trv_suppliers.reduce((s, r) => s + Math.max(0, supplierOwed(c, r)), 0)
  const soon = c.trv_bookings.filter((b) => counts(b) && b.status !== 'cancelled' && b.status !== 'travelled' && b.travel_date && String(b.travel_date) >= td && String(b.travel_date) <= addDays(td, 7))
    .sort((a, b) => String(a.travel_date).localeCompare(String(b.travel_date)))
  const visas = c.trv_visas.filter((v) => v.status === 'documents' || v.status === 'submitted' || v.status === 'approved')
  const passports = c.trv_customers.filter(expiresSoon).sort((a, b) => String(a.passport_expiry).localeCompare(String(b.passport_expiry)))
  const byService = new Map<string, number>()
  for (const b of month) if (billed(b)) byService.set(String(b.service), (byService.get(String(b.service)) ?? 0) + billed(b))
  return (
    <>
      <Hello actions={<><Link to="/x/trv_payments?new=1" className="btn btn-ghost">{tr('Receive payment')}</Link><Link to="/x/trv_bookings?new=1" className="btn btn-primary">+ {tr('New booking')}</Link></>} />
      <Kpis items={[
        { label: 'Sales this month', value: pkr(sales), foot: `${month.filter(counts).length} ${tr('bookings')}`, to: '/x/trv_bookings' },
        { label: 'Profit this month', value: pkr(profit), foot: sales ? `${Math.round((profit / sales) * 100)}% ${tr('margin')}` : undefined, to: '/x/trv_bookings' },
        { label: 'Customers owe you', value: pkr(owing.reduce((s, x) => s + x.due, 0)), foot: `${owing.length} ${tr('customers')}`, tone: 'red', to: '/x/trv_customers' },
        { label: 'You owe suppliers', value: pkr(payable), tone: 'amber', to: '/x/trv_suppliers' },
      ]} />
      <div className="chart-row">
        <ChartCard title="Sales and profit by month" sub={tr('Last 6 months')} to="/x/trv_bookings" link="Bookings">
          <ColumnChart label="Sales by month" fmt={rsShort} rows={lastMonths(6).map((m) => {
            const rows = c.trv_bookings.filter((b) => String(b.date).slice(0, 7) === m.slice(0, 7))
            const v = rows.reduce((s, b) => s + billed(b), 0), p = rows.reduce((s, b) => s + billed(b) - costOf(b), 0)
            return { key: m, label: monLabel(m), value: v, tip: `${monLabel(m)}: ${pkr(v)} · ${tr('Profit')} ${pkr(p)}` }
          })} />
        </ChartCard>
        <ChartCard title="Sales by service this month" to="/x/trv_bookings" link="Bookings">
          <Donut label="Sales by service this month" fmt={rsShort} center={rsShort(sales)} rows={[...byService.entries()].sort((a, b) => b[1] - a[1]).map(([k, v]) => ({ key: k, label: tr(k), value: v, tip: `${tr(k)}: ${pkr(v)}` }))} />
        </ChartCard>
      </div>
      <div className="grid-2">
        <div className="stack">
          <ListCard title="Travelling in the next 7 days" to="/x/trv_bookings" empty="No departures this week" items={soon.slice(0, 10).map((b) => ({
            key: b.id, to: `/x/trv_bookings/${b.id}`, main: refLabel(c, 'trv_customers', b.customer_id),
            sub: [fmtDate(String(b.travel_date)), tr(String(b.service)), b.sector, b.pnr && `PNR ${b.pnr}`].filter(Boolean).join(' · '),
            right: billed(b) - receivedFor(c, 'booking_id', b.id) > 0 ? <Badge tone="red">{pkr(billed(b) - receivedFor(c, 'booking_id', b.id))} {tr('due')}</Badge> : <Badge tone="green">{tr('Paid')}</Badge>,
          }))} />
          <ListCard title="Visa files in process" to="/x/trv_visas" empty="No visa files open" items={visas.slice(0, 8).map((v) => {
            const st = VISA.find((s) => s.value === v.status)!
            return { key: v.id, to: `/x/trv_visas/${v.id}`, main: `${refLabel(c, 'trv_customers', v.customer_id)} · ${v.country}`, sub: v.expected_on ? `${tr('Expected by')} ${fmtDate(String(v.expected_on))}` : tr(String(v.visa_type ?? '')), right: <Badge tone={st.tone}>{tr(st.label)}</Badge> }
          })} />
        </div>
        <div className="stack">
          <Bars title="Customers who owe the most" fmt={rsShort} rows={owing.slice(0, 8).map((x) => ({ label: String(x.r.name), value: x.due }))} />
          <ListCard title="Passports expiring in 6 months" to="/x/trv_customers" empty="No passports expiring soon" items={passports.slice(0, 8).map((r) => ({
            key: r.id, to: `/x/trv_customers/${r.id}`, main: String(r.name), sub: [r.passport_no, r.phone].filter(Boolean).join(' · '),
            right: <Badge tone={String(r.passport_expiry) < td ? 'red' : 'amber'}>{fmtDate(String(r.passport_expiry))}</Badge>,
          }))} />
        </div>
      </div>
    </>
  )
}

export const travel: Vertical = {
  id: 'travel', name: 'Travel agency', match: /travel|tour|umrah|hajj|ticketing/i, live: true,
  Dashboard: TravelDashboard,
  nav: [
    { to: '/x/trv_bookings', label: 'Bookings & tickets', short: 'Bookings', icon: 'plane', main: true },
    { to: '/x/trv_customers', label: 'Customers', short: 'Customers', icon: 'people', main: true },
    { to: '/x/trv_payments', label: 'Payments received', short: 'Payments', icon: 'cash', main: true },
    { to: '/x/trv_visas', label: 'Visa tracking', short: 'Visas', icon: 'book' },
    { to: '/x/trv_suppliers', label: 'Suppliers', short: 'Suppliers', icon: 'truck' },
    { to: '/x/trv_supplier_payments', label: 'Supplier payments', short: 'Supplier pay', icon: 'pay' },
  ],
  routes: [],
  expenseCats: ['Office rent', 'Electricity', 'Internet & phone', 'Advertising', 'GDS / portal fees', 'Bank charges', 'Staff travel', 'Other'],
}
