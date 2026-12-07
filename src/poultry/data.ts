import { api } from '../lib/api'
import { daysUntil } from '../lib/cnic'
import { SCHEDULES } from './schedules'

export const t = api.t

export interface Shed { id: string; farm_name: string; name: string; capacity?: number | null }
export interface Flock {
  id: string; shed_id?: string | null; code: string; kind: 'broiler' | 'layer'; breed?: string | null
  placed_on: string; birds_placed: number; age_at_placement_days: number; chick_rate: number; supplier?: string | null
  status: 'active' | 'closed'; closed_on?: string | null; notes?: string | null
}
export interface Daily {
  id: string; flock_id: string; date: string; mortality: number; culls: number; feed_item_id?: string | null
  feed_units: number; feed_kg: number; water_l?: number | null; avg_weight_g?: number | null
  eggs_a: number; eggs_b: number; eggs_broken: number; temp_c?: number | null; notes?: string | null
}
export interface Health { id: string; flock_id: string; due_on: string; kind: 'vaccine' | 'medicine' | 'other'; name: string; method?: string | null; done_on?: string | null; notes?: string | null }
export interface Item { id: string; name: string; category: string; unit: string; kg_per_unit?: number | null; reorder_level: number }
export interface Move { id: string; item_id: string; date: string; qty: number; rate: number; flock_id?: string | null; daily_id?: string | null; party?: string | null; note?: string | null }
export interface Sale {
  id: string; flock_id?: string | null; date: string; kind: 'live_birds' | 'eggs' | 'culls' | 'manure' | 'other'; customer: string
  birds?: number | null; weight_kg?: number | null; trays?: number | null; rate: number; amount: number; received: number; vehicle?: string | null; note?: string | null
}
export interface CustPay { id: string; customer: string; date: string; amount: number; method: string; note?: string | null }
export interface Expense { id: string; date: string; category: string; description?: string | null; amount: number; flock_id?: string | null }
export interface SalaryPay { id: string; employee_id: string; month: string; basic: number; overtime_bonus: number; loan_deduction: number; other_deduction: number; net: number; paid_on: string; method: string; flock_id?: string | null }
export interface Advance { id: string; employee_id: string; date: string; amount: number; method: string; note?: string | null }

export const SALE_KINDS = [
  { value: 'live_birds', label: 'Live birds' }, { value: 'eggs', label: 'Eggs' }, { value: 'culls', label: 'Culled birds' },
  { value: 'manure', label: 'Manure' }, { value: 'other', label: 'Other' },
] as const

export const pad2 = (n: number) => String(n).padStart(2, '0')
export const localIso = (d: Date) => `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`
export const todayIso = () => localIso(new Date())
export function addDays(iso: string, n: number) { const [y, m, d] = iso.split('-').map(Number); return localIso(new Date(y, m - 1, d + n)) }
export const ageDays = (f: Flock, on = todayIso()) => f.age_at_placement_days - daysUntil(f.placed_on, new Date(on + 'T00:00:00'))
export const ageLabel = (days: number) => (days < 70 ? `${days} days` : `${Math.floor(days / 7)} weeks`)
export const n0 = (v: number) => Math.round(v).toLocaleString('en-PK')

export { SCHEDULES }

/** Health tasks for a new flock, from its age at placement onwards. */
export function scheduleFor(f: Pick<Flock, 'kind' | 'placed_on' | 'age_at_placement_days'>) {
  return SCHEDULES[f.kind]
    .filter((s) => s.day >= f.age_at_placement_days)
    .map((s) => ({ due_on: addDays(f.placed_on, s.day - f.age_at_placement_days), kind: s.kind, name: s.name, method: s.method }))
}

export interface FarmData {
  flocks: Flock[]; sheds: Shed[]; daily: Daily[]; health: Health[]; items: Item[]; moves: Move[]
  sales: Sale[]; pays: CustPay[]; expenses: Expense[]; salaries: SalaryPay[]
}

export async function loadFarm(cid: string): Promise<FarmData> {
  const [flocks, sheds, daily, health, items, moves, sales, pays, expenses, salaries] = await Promise.all([
    t.list<Flock>('poultry_flocks', cid, { order: 'placed_on', desc: true }), t.list<Shed>('poultry_sheds', cid, { order: 'name' }),
    t.list<Daily>('flock_daily', cid, { order: 'date' }), t.list<Health>('flock_health', cid, { order: 'due_on' }),
    t.list<Item>('store_items', cid, { order: 'name' }), t.list<Move>('store_moves', cid, { order: 'date' }),
    t.list<Sale>('poultry_sales', cid, { order: 'date', desc: true }), t.list<CustPay>('customer_payments', cid, { order: 'date', desc: true }),
    t.list<Expense>('expenses', cid), t.list<SalaryPay>('salary_payments', cid),
  ])
  return { flocks, sheds, daily, health, items, moves, sales, pays, expenses, salaries }
}

export interface ItemStock { item: Item; qty: number; avgRate: number; value: number; low: boolean }
export function stock(d: Pick<FarmData, 'items' | 'moves'>): ItemStock[] {
  return d.items.map((item) => {
    const mv = d.moves.filter((m) => m.item_id === item.id)
    const ins = mv.filter((m) => m.qty > 0)
    const inQty = ins.reduce((s, m) => s + Number(m.qty), 0)
    const avgRate = inQty ? ins.reduce((s, m) => s + Number(m.qty) * Number(m.rate), 0) / inQty : 0
    const qty = mv.reduce((s, m) => s + Number(m.qty), 0)
    return { item, qty, avgRate, value: qty * avgRate, low: qty <= Number(item.reorder_level) }
  })
}

export interface FlockStats {
  age: number; deaths: number; mortality: number; sold: number; live: number; mortalityPct: number
  feedKg: number; weightG: number | null; soldKg: number; liveKg: number; fcr: number | null
  eggs: number; eggsToday: number | null; layPct: number | null; lastEntry: string | null
  cost: { chicks: number; feed: number; medicine: number; direct: number; salaries: number; shared: number; total: number }
  revenue: number; profit: number; costPerKg: number | null; costPerBird: number
}

export function flockStats(f: Flock, d: FarmData, today = todayIso()): FlockStats {
  const rows = d.daily.filter((x) => x.flock_id === f.id)
  const mortality = rows.reduce((s, r) => s + r.mortality, 0)
  const deaths = mortality + rows.reduce((s, r) => s + r.culls, 0)
  const sales = d.sales.filter((s) => s.flock_id === f.id)
  const sold = sales.filter((s) => s.kind === 'live_birds' || s.kind === 'culls').reduce((s, x) => s + Number(x.birds ?? 0), 0)
  const live = Math.max(0, f.birds_placed - deaths - sold)
  const feedKg = rows.reduce((s, r) => s + Number(r.feed_kg), 0)
  const withW = [...rows].reverse().find((r) => r.avg_weight_g)
  const weightG = withW?.avg_weight_g ? Number(withW.avg_weight_g) : null
  const soldKg = sales.filter((s) => s.kind === 'live_birds').reduce((s, x) => s + Number(x.weight_kg ?? 0), 0)
  const liveKg = f.status === 'active' && weightG ? (live * weightG) / 1000 : 0
  // FCR: feed eaten up to the last weighing, against kg sold plus kg alive at that weighing.
  let fcr: number | null = null
  if (f.kind === 'broiler') {
    if (f.status === 'active' && withW) {
      const upto = rows.filter((r) => r.date <= withW.date)
      const aliveThen = f.birds_placed - upto.reduce((s, r) => s + r.mortality + r.culls, 0) - sold
      const kg = soldKg + (aliveThen * Number(withW.avg_weight_g)) / 1000
      if (kg > 0) fcr = upto.reduce((s, r) => s + Number(r.feed_kg), 0) / kg
    } else if (soldKg > 0) fcr = feedKg / soldKg
  }
  const eggs = rows.reduce((s, r) => s + r.eggs_a + r.eggs_b + r.eggs_broken, 0)
  const todayRow = rows.find((r) => r.date === today)
  const eggsToday = f.kind === 'layer' && todayRow ? todayRow.eggs_a + todayRow.eggs_b + todayRow.eggs_broken : null
  const lastRow = rows[rows.length - 1]
  const layBase = lastRow ? lastRow.eggs_a + lastRow.eggs_b + lastRow.eggs_broken : 0
  const layPct = f.kind === 'layer' && lastRow && live ? (layBase / live) * 100 : null

  const st = stock(d)
  const rateOf = (id: string) => st.find((s) => s.item.id === id)?.avgRate ?? 0
  const catOf = (id: string) => d.items.find((i) => i.id === id)?.category
  let feed = 0, medicine = 0
  for (const m of d.moves) if (m.flock_id === f.id && m.qty < 0) {
    const v = -Number(m.qty) * (Number(m.rate) || rateOf(m.item_id))
    if (catOf(m.item_id) === 'feed') feed += v; else medicine += v
  }
  const direct = d.expenses.filter((e) => e.flock_id === f.id).reduce((s, e) => s + Number(e.amount), 0)
  const salaries = d.salaries.filter((p) => p.flock_id === f.id).reduce((s, p) => s + Number(p.basic) + Number(p.overtime_bonus), 0)
  // Shared costs (no flock chosen) cover their whole month: each day's part is split
  // across the flocks on the farm that day, by birds placed.
  const end = f.closed_on ?? today
  const birdsOn = (date: string) => d.flocks.filter((x) => x.placed_on <= date && (x.closed_on ?? today) >= date).reduce((s, x) => s + x.birds_placed, 0)
  const share = (date: string, amount: number) => {
    const [y, m] = date.split('-').map(Number)
    const days = new Date(y, m, 0).getDate()
    let part = 0
    for (let i = 1; i <= days; i++) {
      const day = `${y}-${pad2(m)}-${pad2(i)}`
      if (day < f.placed_on || day > end) continue
      const total = birdsOn(day)
      if (total) part += (amount / days) * (f.birds_placed / total)
    }
    return part
  }
  let shared = 0
  for (const e of d.expenses) if (!e.flock_id) shared += share(e.date, Number(e.amount))
  for (const p of d.salaries) if (!p.flock_id) shared += share(p.month, Number(p.basic) + Number(p.overtime_bonus))
  const chicks = f.birds_placed * Number(f.chick_rate)
  const total = chicks + feed + medicine + direct + salaries + shared
  const revenue = sales.reduce((s, x) => s + Number(x.amount), 0)
  return {
    age: ageDays(f, f.status === 'closed' && f.closed_on ? f.closed_on : today), deaths, mortality, sold, live,
    mortalityPct: (mortality / f.birds_placed) * 100, feedKg, weightG, soldKg, liveKg, fcr, eggs, eggsToday, layPct,
    lastEntry: lastRow?.date ?? null,
    cost: { chicks, feed, medicine, direct, salaries, shared, total }, revenue, profit: revenue - total,
    costPerKg: soldKg + liveKg > 0 ? total / (soldKg + liveKg) : null, costPerBird: total / f.birds_placed,
  }
}

/** Customer balances: sales not yet paid, minus later payments. */
export function receivables(d: Pick<FarmData, 'sales' | 'pays'>) {
  const m = new Map<string, { billed: number; paid: number; last: string }>()
  const get = (c: string) => m.get(c) ?? (m.set(c, { billed: 0, paid: 0, last: '' }), m.get(c)!)
  for (const s of d.sales) { const x = get(s.customer); x.billed += Number(s.amount); x.paid += Number(s.received); if (s.date > x.last) x.last = s.date }
  for (const p of d.pays) { const x = get(p.customer); x.paid += Number(p.amount); if (p.date > x.last) x.last = p.date }
  return [...m.entries()].map(([customer, v]) => ({ customer, ...v, due: v.billed - v.paid })).sort((a, b) => b.due - a.due)
}

/** Egg stock in trays of 30: graded eggs collected minus eggs sold. */
export function eggStock(d: Pick<FarmData, 'daily' | 'sales'>) {
  const collected = d.daily.reduce((s, r) => s + r.eggs_a + r.eggs_b, 0)
  const sold = d.sales.filter((s) => s.kind === 'eggs').reduce((s, x) => s + Number(x.trays ?? 0) * 30, 0)
  return Math.max(0, collected - sold) / 30
}

export const shedName = (d: Pick<FarmData, 'sheds'>, id?: string | null) => {
  const s = d.sheds.find((x) => x.id === id)
  return s ? `${s.farm_name} · ${s.name}` : 'No shed'
}
