import { useState } from 'react'
import { Link } from 'react-router-dom'
import { api } from '../lib/api'
import { errMsg, fmtDate, pkr } from '../lib/format'
import { useCompany } from '../lib/session'
import { useLoad } from '../lib/useLoad'
import { Alert, Badge, PageHead, Spinner } from '../components/ui'
import { register, num, sum, refLabel } from '../generic/registry'
import { Bars, Hello, Kpis, ListCard } from '../generic/Dash'
import Pos from '../generic/Pos'
import { monthStart, todayIso } from '../school/data'
import { tr } from '../i18n'
import { ChartCard, ColumnChart, LineChart, dayLabel, lastDays, rsShort } from '../components/charts'
import type { Rec } from '../generic/types'
import type { Vertical } from './types'

const today = () => todayIso()
const ROOM = [{ value: 'vacant', label: 'Vacant', tone: 'green' as const }, { value: 'occupied', label: 'Occupied', tone: 'navy' as const }, { value: 'cleaning', label: 'Cleaning', tone: 'amber' as const }, { value: 'maintenance', label: 'Maintenance', tone: 'red' as const }]
const BOOK = [{ value: 'booked', label: 'Booked', tone: 'amber' as const }, { value: 'in', label: 'Checked in', tone: 'navy' as const }, { value: 'out', label: 'Checked out', tone: 'green' as const }, { value: 'cancelled', label: 'Cancelled', tone: 'grey' as const }]
const nights = (a: unknown, b: unknown) => Math.max(1, Math.round((new Date(String(b)).getTime() - new Date(String(a)).getTime()) / 864e5))
const bill = (b: Rec) => nights(b.check_in, b.check_out) * num(b.rate) + num(b.extras)

register(
  {
    key: 'htl_rooms', title: 'Rooms', one: 'room', label: 'number', order: 'number',
    sub: (r) => `${r.type} · ${pkr(num(r.rate))} / night`,
    fields: [{ key: 'number', label: 'Room no.', required: true }, { key: 'type', label: 'Type', type: 'select', list: true, filter: true, options: ['Standard', 'Deluxe', 'Family suite', 'Executive'].map((v) => ({ value: v, label: v })) }, { key: 'floor', label: 'Floor', list: true }, { key: 'rate', label: 'Rate per night', type: 'money', list: true }, { key: 'status', label: 'Status', type: 'select', options: ROOM, list: true, filter: true, default: 'vacant' }],
    children: [{ entity: 'htl_bookings', fk: 'room_id', title: 'Bookings' }],
    actions: [{ label: 'Room board', to: '/rooms' }],
  },
  {
    key: 'htl_bookings', title: 'Bookings', one: 'booking', label: 'guest', order: 'check_in', desc: true, needs: ['htl_rooms'],
    sub: (r, c) => `Room ${refLabel(c, 'htl_rooms', r.room_id)} · ${fmtDate(String(r.check_in))} to ${fmtDate(String(r.check_out))}`,
    fields: [{ key: 'guest', label: 'Guest name', required: true }, { key: 'phone', label: 'Phone', type: 'phone' }, { key: 'cnic', label: 'CNIC / passport' }, { key: 'room_id', label: 'Room', type: 'ref', ref: 'htl_rooms', required: true, list: true }, { key: 'check_in', label: 'Check-in', type: 'date', default: today, list: true }, { key: 'check_out', label: 'Check-out', type: 'date', list: true }, { key: 'rate', label: 'Rate per night', type: 'money' }, { key: 'extras', label: 'Food / extras', type: 'money' }, { key: 'advance', label: 'Advance paid', type: 'money' }, { key: 'source', label: 'Source', type: 'select', options: ['Walk-in', 'Phone', 'Booking.com', 'Corporate'].map((v) => ({ value: v, label: v })), filter: true }, { key: 'status', label: 'Status', type: 'select', options: BOOK, list: true, filter: true, default: 'booked' }],
    cols: [{ label: 'Bill', num: true, render: (r) => pkr(bill(r)) }, { label: 'Balance', num: true, render: (r) => pkr(bill(r) - num(r.advance)) }],
    kpis: (rows) => [{ label: 'In house now', value: String(rows.filter((r) => r.status === 'in').length) }, { label: 'Arriving today', value: String(rows.filter((r) => r.status === 'booked' && r.check_in === today()).length), tone: 'amber' }, { label: 'Room revenue this month', value: pkr(rows.filter((r) => r.status === 'out' && String(r.check_out) >= monthStart(today())).reduce((s, r) => s + bill(r), 0)) }],
  },
  {
    key: 'htl_menu', title: 'Menu', one: 'menu item', label: 'name', order: 'name',
    sub: (r) => String(r.category ?? ''),
    fields: [{ key: 'name', label: 'Dish', required: true }, { key: 'category', label: 'Category', list: true, filter: true }, { key: 'price', label: 'Price', type: 'money', list: true }, { key: 'cost', label: 'Food cost', type: 'money' }, { key: 'available', label: 'Available', type: 'bool', default: true, list: true }],
    cols: [{ label: 'Food cost %', num: true, render: (r) => `${Math.round((num(r.cost) / Math.max(1, num(r.price))) * 100)}%` }],
  },
  {
    key: 'htl_orders', title: 'Restaurant bills', one: 'bill', label: 'bill_no', order: 'date', desc: true,
    sub: (r) => `${r.type} · ${fmtDate(String(r.date))}`,
    fields: [{ key: 'bill_no', label: 'Bill no.', required: true }, { key: 'date', label: 'Date', type: 'date', list: true }, { key: 'type', label: 'Type', list: true, filter: true }, { key: 'total', label: 'Total', type: 'money', list: true }, { key: 'method', label: 'Paid by', list: true }],
    children: [{ entity: 'htl_order_lines', fk: 'sale_id', title: 'Items' }],
    kpis: (rows) => [{ label: 'Today', value: pkr(sum(rows.filter((r) => r.date === today()), 'total')) }, { label: 'This month', value: pkr(sum(rows.filter((r) => String(r.date) >= monthStart(today())), 'total')) }],
  },
  {
    key: 'htl_order_lines', title: 'Bill items', one: 'item', label: 'name',
    fields: [{ key: 'name', label: 'Item', list: true }, { key: 'qty', label: 'Qty', type: 'number', list: true }, { key: 'rate', label: 'Rate', type: 'money', list: true }, { key: 'amount', label: 'Amount', type: 'money', list: true }],
  },
)

function Rooms() {
  const { company } = useCompany()
  const cid = company.id
  const [tick, setTick] = useState(0)
  const [err, setErr] = useState('')
  const [form, setForm] = useState<{ room: Rec; guest: string; phone: string; out: string; advance: string } | null>(null)
  const { data, error, loading } = useLoad(async () => {
    const [rooms, bookings] = await Promise.all([api.t.list<Rec>('htl_rooms', cid, { order: 'number' }), api.t.list<Rec>('htl_bookings', cid)])
    return { rooms, bookings }
  }, [cid, tick])
  if (loading && !data) return <Spinner />
  if (error) return <Alert>{error}</Alert>
  const reload = () => setTick((t) => t + 1)
  const stayOf = (r: Rec) => data!.bookings.find((b) => b.room_id === r.id && b.status === 'in')
  const run = async (f: () => Promise<unknown>) => { setErr(''); try { await f(); reload() } catch (e) { setErr(errMsg(e)) } }
  const checkIn = () => run(async () => {
    const f = form!
    await api.t.insert('htl_bookings', cid, [{ guest: f.guest, phone: f.phone, room_id: f.room.id, check_in: today(), check_out: f.out, rate: f.room.rate, extras: 0, advance: num(f.advance), source: 'Walk-in', status: 'in' }])
    await api.t.update('htl_rooms', f.room.id, { status: 'occupied' })
    setForm(null)
  })
  const checkOut = (r: Rec, b: Rec) => run(async () => {
    await api.t.update('htl_bookings', b.id, { status: 'out', check_out: today() < String(b.check_out) ? today() : b.check_out })
    await api.t.update('htl_rooms', r.id, { status: 'cleaning' })
  })
  const counts = ROOM.map((s) => `${data!.rooms.filter((r) => r.status === s.value).length} ${tr(s.label).toLowerCase()}`).join(' · ')
  return (
    <>
      <PageHead title={tr('Room board')} sub={counts} actions={<Link to="/x/htl_bookings?new=1" className="btn btn-primary">+ {tr('New booking')}</Link>} />
      {err && <Alert>{err}</Alert>}
      {form && (
        <div className="card form-card">
          <h3>{tr('Check in to room')} {String(form.room.number)}</h3>
          <div className="form-grid">
            <label className="field"><span className="field-label">{tr('Guest name')}</span><input value={form.guest} onChange={(e) => setForm({ ...form, guest: e.target.value })} autoFocus /></label>
            <label className="field"><span className="field-label">{tr('Phone')}</span><input value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} /></label>
            <label className="field"><span className="field-label">{tr('Check-out')}</span><input type="date" value={form.out} onChange={(e) => setForm({ ...form, out: e.target.value })} /></label>
            <label className="field"><span className="field-label">{tr('Advance paid')}</span><input inputMode="numeric" value={form.advance} onChange={(e) => setForm({ ...form, advance: e.target.value })} /></label>
          </div>
          <div className="row-actions"><button className="btn btn-ghost" onClick={() => setForm(null)}>{tr('Cancel')}</button><button className="btn btn-primary" disabled={!form.guest} onClick={checkIn}>{tr('Check in')}</button></div>
        </div>
      )}
      <div className="room-grid">
        {data!.rooms.map((r) => {
          const b = stayOf(r)
          const st = ROOM.find((s) => s.value === r.status) ?? ROOM[0]
          return (
            <div key={r.id} className={`room room-${st.value}`}>
              <div className="room-top"><strong>{String(r.number)}</strong><Badge tone={st.tone}>{tr(st.label)}</Badge></div>
              <small>{String(r.type)} · {pkr(num(r.rate))}</small>
              {b ? <div className="room-guest"><Link to={`/x/htl_bookings/${b.id}`}>{String(b.guest)}</Link><small>{tr('till')} {fmtDate(String(b.check_out))} · {pkr(bill(b) - num(b.advance))} {tr('due')}</small></div> : <div className="room-guest muted"><small>{r.status === 'vacant' ? tr('Ready for guest') : ' '}</small></div>}
              <div className="row-actions">
                {r.status === 'vacant' && <button className="btn btn-sm btn-primary" onClick={() => { const d = new Date(); d.setDate(d.getDate() + 1); setForm({ room: r, guest: '', phone: '', out: d.toISOString().slice(0, 10), advance: '' }) }}>{tr('Check in')}</button>}
                {b && <button className="btn btn-sm btn-ghost" onClick={() => checkOut(r, b)}>{tr('Check out')}</button>}
                {(r.status === 'cleaning' || r.status === 'maintenance') && <button className="btn btn-sm btn-ghost" onClick={() => run(() => api.t.update('htl_rooms', r.id, { status: 'vacant' }))}>{tr('Mark ready')}</button>}
              </div>
            </div>
          )
        })}
      </div>
    </>
  )
}

function HotelDashboard() {
  const { company } = useCompany()
  const cid = company.id
  const { data, error, loading } = useLoad(async () => {
    const [rooms, bookings, orders, lines] = await Promise.all(['htl_rooms', 'htl_bookings', 'htl_orders', 'htl_order_lines'].map((t) => api.t.list<Rec>(t, cid)))
    return { rooms, bookings, orders, lines }
  }, [cid])
  if (loading) return <Spinner />
  if (error) return <Alert>{error}</Alert>
  const d = data!, td = today(), ms = monthStart(td)
  const occ = d.rooms.filter((r) => r.status === 'occupied').length
  const arriving = d.bookings.filter((b) => b.status === 'booked' && String(b.check_in) <= td)
  const leaving = d.bookings.filter((b) => b.status === 'in' && String(b.check_out) <= td)
  const roomRev = d.bookings.filter((b) => b.status === 'out' && String(b.check_out) >= ms).reduce((s, b) => s + bill(b), 0)
  const food = sum(d.orders.filter((o) => String(o.date) >= ms), 'total')
  const todayIds = new Set(d.orders.filter((o) => String(o.date) >= ms).map((o) => o.id))
  const top = new Map<string, number>()
  for (const l of d.lines) if (todayIds.has(String(l.sale_id))) top.set(String(l.name), (top.get(String(l.name)) ?? 0) + num(l.qty))
  return (
    <>
      <Hello actions={<><Link to="/restaurant" className="btn btn-ghost">{tr('Restaurant bill')}</Link><Link to="/rooms" className="btn btn-primary">{tr('Room board')}</Link></>} />
      <Kpis items={[
        { label: 'Occupancy', value: `${Math.round((occ / Math.max(1, d.rooms.length)) * 100)}%`, foot: `${occ} of ${d.rooms.length} rooms`, to: '/rooms' },
        { label: 'Room revenue this month', value: pkr(roomRev), to: '/x/htl_bookings' },
        { label: 'Restaurant this month', value: pkr(food), foot: `Today ${pkr(sum(d.orders.filter((o) => o.date === td), 'total'))}`, to: '/x/htl_orders' },
        { label: 'Rooms to clean', value: String(d.rooms.filter((r) => r.status === 'cleaning').length), tone: 'amber', to: '/rooms' },
      ]} />
      <div className="chart-row">
        <ChartCard title="Occupancy, last 2 weeks" sub={tr('Rooms with guests each night')} to="/rooms" link="Room board">
          <LineChart label="Occupancy, last 2 weeks" min={0} max={100} fmt={(n) => `${Math.round(n)}%`} points={lastDays(14).map((day) => {
            const n = d.bookings.filter((b) => ['in', 'out'].includes(String(b.status)) && String(b.check_in) <= day && String(b.check_out) > day).length
            const pct = Math.min(100, Math.round((n / Math.max(1, d.rooms.length)) * 100))
            return { key: day, label: dayLabel(day), value: pct, tip: `${pct}% (${n}/${d.rooms.length} ${tr('rooms')})` }
          })} />
        </ChartCard>
        <ChartCard title="Restaurant sales per day" sub={tr('Last 2 weeks')} to="/x/htl_orders" link="Orders">
          <ColumnChart label="Restaurant sales per day" fmt={rsShort} rows={lastDays(14).map((day) => { const v = sum(d.orders.filter((o) => o.date === day), 'total'); return { key: day, label: dayLabel(day), value: v, tip: `${dayLabel(day)}: ${pkr(v)}` } })} />
        </ChartCard>
      </div>
      <div className="grid-2">
        <Bars title="Most ordered dishes this month" rows={[...top.entries()].sort((a, b) => b[1] - a[1]).slice(0, 8).map(([label, value]) => ({ label, value }))} />
        <div className="stack">
          <ListCard title="Arriving today" to="/x/htl_bookings" items={arriving.map((b) => ({ key: b.id, to: `/x/htl_bookings/${b.id}`, main: String(b.guest), sub: `Room ${d.rooms.find((r) => r.id === b.room_id)?.number ?? ''} · ${b.source ?? ''}`, right: <Badge tone="amber">{pkr(num(b.advance))} adv.</Badge> }))} empty="No arrivals left today" />
          <ListCard title="Checking out today" to="/rooms" items={leaving.map((b) => ({ key: b.id, to: `/x/htl_bookings/${b.id}`, main: String(b.guest), sub: `Room ${d.rooms.find((r) => r.id === b.room_id)?.number ?? ''}`, right: <Badge tone="red">{pkr(bill(b) - num(b.advance))} due</Badge> }))} empty="No check-outs due" />
        </div>
      </div>
    </>
  )
}

const Restaurant = () => <Pos cfg={{ title: 'Restaurant bill', items: 'htl_menu', nameKey: 'name', priceKey: 'price', groupKey: 'category', sales: 'htl_orders', lines: 'htl_order_lines', types: ['Dine-in', 'Takeaway', 'Delivery', 'Room service'], prefix: 'R' }} />

export const hospitality: Vertical = {
  id: 'hospitality', name: 'Hotel & restaurant', match: /hotel|restaurant|hospitality|guest/i,
  Dashboard: HotelDashboard,
  nav: [
    { to: '/rooms', label: 'Room board', short: 'Rooms', icon: 'bed', main: true },
    { to: '/restaurant', label: 'Restaurant bill', short: 'Restaurant', icon: 'food', main: true },
    { to: '/x/htl_bookings', label: 'Bookings', short: 'Bookings', icon: 'book', main: true },
    { to: '/x/htl_orders', label: 'Restaurant bills', short: 'Bills', icon: 'sale' },
    { to: '/x/htl_menu', label: 'Menu', short: 'Menu', icon: 'grid' },
    { to: '/x/htl_rooms', label: 'Rooms list', short: 'Room list', icon: 'home' },
  ],
  routes: [{ path: '/rooms', element: Rooms }, { path: '/restaurant', element: Restaurant }],
  expenseCats: ['Kitchen supplies', 'Laundry', 'Electricity', 'Gas', 'Repairs', 'Salaries advance', 'Other'],
}
