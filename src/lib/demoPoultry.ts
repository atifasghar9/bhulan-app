import type { Employee } from './types'
import type { Row } from './tables'
import { SCHEDULES } from '../poultry/schedules'

/** Sample poultry farm for the demo: 3 broiler flocks (one sold), 1 layer flock, store, sales, costs. */

let seed = 11
const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647)
const pick = <T,>(a: T[]) => a[Math.floor(rnd() * a.length)]
const pad = (n: number) => String(n).padStart(2, '0')
const iso = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
const dayOf = (offset: number) => { const d = new Date(); d.setHours(0, 0, 0, 0); d.setDate(d.getDate() + offset); return iso(d) }

const W: [number, number][] = [[0, 42], [7, 185], [14, 480], [21, 950], [28, 1500], [35, 2100], [42, 2700]]
const weightAt = (day: number) => {
  for (let i = 1; i < W.length; i++) if (day <= W[i][0]) { const [d0, w0] = W[i - 1], [d1, w1] = W[i]; return w0 + ((w1 - w0) * (day - d0)) / (d1 - d0) }
  return 2700
}

export function seedPoultry(cid: string, employees: Employee[]) {
  seed = 11
  const C = (r: Record<string, unknown>) => ({ company_id: cid, ...r }) as Row
  let k = 0
  const id = (p: string) => `demo-p-${p}-${k++}`

  const sheds = [
    C({ id: 'shed-r1', farm_name: 'Raiwind Farm', name: 'Shed 1', capacity: 22000 }),
    C({ id: 'shed-r2', farm_name: 'Raiwind Farm', name: 'Shed 2', capacity: 20000 }),
    C({ id: 'shed-p3', farm_name: 'Pattoki Farm', name: 'Shed 3', capacity: 16000 }),
    C({ id: 'shed-pl', farm_name: 'Pattoki Farm', name: 'Layer House A', capacity: 9000 }),
  ]
  const items = [
    C({ id: 'it-start', name: 'Broiler Starter feed', category: 'feed', unit: 'bag', kg_per_unit: 50, reorder_level: 40 }),
    C({ id: 'it-grow', name: 'Broiler Grower feed', category: 'feed', unit: 'bag', kg_per_unit: 50, reorder_level: 60 }),
    C({ id: 'it-fin', name: 'Broiler Finisher feed', category: 'feed', unit: 'bag', kg_per_unit: 50, reorder_level: 60 }),
    C({ id: 'it-layer', name: 'Layer Mash', category: 'feed', unit: 'bag', kg_per_unit: 50, reorder_level: 50 }),
    C({ id: 'it-ndib', name: 'ND + IB vaccine (1000 doses)', category: 'vaccine', unit: 'vial', kg_per_unit: null, reorder_level: 10 }),
    C({ id: 'it-ibd', name: 'IBD Gumboro vaccine (1000 doses)', category: 'vaccine', unit: 'vial', kg_per_unit: null, reorder_level: 10 }),
    C({ id: 'it-vit', name: 'Multivitamin + electrolytes', category: 'medicine', unit: 'litre', kg_per_unit: null, reorder_level: 5 }),
    C({ id: 'it-husk', name: 'Rice husk bedding', category: 'bedding', unit: 'bag', kg_per_unit: null, reorder_level: 50 }),
  ]
  const rates: Record<string, number> = { 'it-start': 8200, 'it-grow': 8000, 'it-fin': 7900, 'it-layer': 6800, 'it-ndib': 1450, 'it-ibd': 1650, 'it-vit': 1200, 'it-husk': 180 }

  type FDef = { id: string; code: string; kind: 'broiler' | 'layer'; shed: string; placedAgo: number; birds: number; rate: number; age0: number; closeAfter?: number; breed: string; supplier: string }
  const defs: FDef[] = [
    { id: 'fl-br3', code: 'BR-2610', kind: 'broiler', shed: 'shed-p3', placedAgo: 60, birds: 15000, rate: 142, age0: 0, closeAfter: 42, breed: 'Ross 308', supplier: 'Green Valley Hatchery' },
    { id: 'fl-br1', code: 'BR-2611', kind: 'broiler', shed: 'shed-r1', placedAgo: 24, birds: 20000, rate: 165, age0: 0, breed: 'Cobb 500', supplier: 'Green Valley Hatchery' },
    { id: 'fl-br2', code: 'BR-2612', kind: 'broiler', shed: 'shed-r2', placedAgo: 9, birds: 18000, rate: 158, age0: 0, breed: 'Ross 308', supplier: 'Punjab Chicks Hatchery' },
    { id: 'fl-ly1', code: 'LY-2603', kind: 'layer', shed: 'shed-pl', placedAgo: 230, birds: 8000, rate: 950, age0: 120, breed: 'Hy-Line Brown', supplier: 'Pullet Point Farms' },
  ]
  const flocks: Row[] = [], daily: Row[] = [], moves: Row[] = [], health: Row[] = [], sales: Row[] = [], expenses: Row[] = []
  const issued: Record<string, number> = {}

  for (const f of defs) {
    const placed = dayOf(-f.placedAgo)
    const closed = f.closeAfter != null ? dayOf(-f.placedAgo + f.closeAfter) : null
    flocks.push(C({ id: f.id, shed_id: f.shed, code: f.code, kind: f.kind, breed: f.breed, placed_on: placed, birds_placed: f.birds,
      age_at_placement_days: f.age0, chick_rate: f.rate, supplier: f.supplier, status: closed ? 'closed' : 'active', closed_on: closed, notes: null }))
    expenses.push(C({ id: id('exp'), date: placed, category: 'Bedding', description: `Rice husk for ${f.code}`, amount: Math.round(f.birds * 4.5), paid_to: 'Husk supplier', method: 'cash', flock_id: f.id }))

    let live = f.birds
    const lastDay = f.closeAfter ?? f.placedAgo
    const startDay = f.kind === 'layer' ? Math.max(1, f.placedAgo - 60) : 1
    let soldBirds = 0
    for (let d = startDay; d <= lastDay; d++) {
      const date = dayOf(-f.placedAgo + d)
      if (date > dayOf(-1) && !(f.kind !== 'layer' && date === dayOf(0))) continue
      const age = f.age0 + d
      let row: Record<string, unknown>
      if (f.kind === 'broiler') {
        // Sales happen on the last 3 days of a sold flock.
        if (f.closeAfter && d >= f.closeAfter - 2) {
          const birds = d === f.closeAfter ? live : Math.round(live * (d === f.closeAfter - 2 ? 0.35 : 0.5))
          const w = weightAt(age) / 1000
          const kg = Math.round(birds * w)
          const rate = 470 + Math.floor(rnd() * 40)
          const amount = kg * rate
          const cust = pick(['Haji Rafiq Traders', 'Madina Poultry Traders', 'Ali Chicken Shop'])
          sales.push(C({ id: id('sale'), flock_id: f.id, date, kind: 'live_birds', customer: cust, birds, weight_kg: kg, trays: null, rate, amount,
            received: Math.round(amount * pick([1, 0.6, 0.8])), vehicle: `LES-${1000 + Math.floor(rnd() * 8999)}`, note: null }))
          live -= birds; soldBirds += birds
          if (live <= 0) break
        }
        const mort = Math.round(live * (age <= 7 ? 0.0022 : age <= 21 ? 0.0009 : 0.0007) * (0.6 + rnd() * 0.8))
        live -= mort
        const feedKg = Math.round((live * (age <= 7 ? 12 + 3.5 * age : Math.min(210, 36 + 5 * (age - 7)))) / 1000)
        const item = age <= 10 ? 'it-start' : age <= 24 ? 'it-grow' : 'it-fin'
        const units = Math.round((feedKg / 50) * 2) / 2
        row = { mortality: mort, culls: 0, feed_item_id: item, feed_units: units, feed_kg: units * 50, water_l: Math.round(feedKg * 1.8),
          avg_weight_g: age % 7 === 0 ? Math.round(weightAt(age) * (0.97 + rnd() * 0.06)) : null, eggs_a: 0, eggs_b: 0, eggs_broken: 0,
          temp_c: Math.round((33 - Math.min(12, age / 3)) * 10) / 10 }
        issued[item] = (issued[item] ?? 0) + units
      } else {
        const mort = rnd() < 0.5 ? 0 : Math.floor(rnd() * 3)
        live -= mort
        const eggs = Math.round(live * (0.89 + rnd() * 0.04))
        const broken = Math.round(eggs * 0.025), b = Math.round(eggs * 0.11)
        const units = Math.round(((live * 0.116) / 50) * 2) / 2
        row = { mortality: mort, culls: 0, feed_item_id: 'it-layer', feed_units: units, feed_kg: units * 50, water_l: Math.round(live * 0.22),
          avg_weight_g: d % 14 === 0 ? 1900 + Math.floor(rnd() * 80) : null, eggs_a: eggs - b - broken, eggs_b: b, eggs_broken: broken, temp_c: 24 + Math.round(rnd() * 40) / 10 }
        issued['it-layer'] = (issued['it-layer'] ?? 0) + units
      }
      const did = `dl-${f.id}-${date}`
      daily.push(C({ id: did, flock_id: f.id, date, notes: null, ...row }))
      moves.push(C({ id: `mv-${did}`, item_id: row.feed_item_id, date, qty: -(row.feed_units as number), rate: 0, flock_id: f.id, daily_id: did, party: null, note: 'Daily feed' }))
    }
    // Layer: the 170 days before our 60-day window are summarised as one row (keeps the demo small).
    if (f.kind === 'layer') {
      const date = dayOf(-61)
      daily.push(C({ id: `dl-${f.id}-early`, flock_id: f.id, date, mortality: 190, culls: 40, feed_item_id: null, feed_units: 0, feed_kg: 0,
        water_l: null, avg_weight_g: null, eggs_a: 0, eggs_b: 0, eggs_broken: 0, temp_c: null, notes: 'Summary of earlier records (opening balance)' }))
    }
    // Health schedule: done when due, except a couple left open to show alerts.
    for (const s of SCHEDULES[f.kind]) {
      if (s.day < f.age0) continue
      const due = dayOf(-f.placedAgo + (s.day - f.age0))
      const past = due <= dayOf(0)
      const leaveOpen = (f.id === 'fl-br1' && s.day === 21) || (f.id === 'fl-br2' && s.day === 8)
      if (closed && due > closed) continue
      health.push(C({ id: id('hl'), flock_id: f.id, due_on: due, kind: s.kind, name: s.name, method: s.method, done_on: past && !leaveOpen ? due : null, notes: null }))
      if (past && !leaveOpen && s.kind === 'vaccine') {
        const item = /IBD/.test(s.name) ? 'it-ibd' : 'it-ndib'
        const vials = Math.ceil(f.birds / 1000)
        moves.push(C({ id: id('mv'), item_id: item, date: due, qty: -vials, rate: 0, flock_id: f.id, daily_id: null, party: null, note: s.name }))
        issued[item] = (issued[item] ?? 0) + vials
      }
    }
    if (f.kind === 'broiler') {
      moves.push(C({ id: id('mv'), item_id: 'it-vit', date: placed, qty: -Math.ceil(f.birds / 2000), rate: 0, flock_id: f.id, daily_id: null, party: null, note: 'Day 1-3 vitamins' }))
      issued['it-vit'] = (issued['it-vit'] ?? 0) + Math.ceil(f.birds / 2000)
    }
  }

  // Purchases: what was issued plus what is in stock now (finisher kept low to show an alert).
  const remain: Record<string, number> = { 'it-start': 85, 'it-grow': 140, 'it-fin': 35, 'it-layer': 120, 'it-ndib': 18, 'it-ibd': 6, 'it-vit': 14, 'it-husk': 0 }
  const suppliers: Record<string, string> = { feed: 'Hi-Tech Feeds Lahore', vaccine: 'Vet Care Pharma', medicine: 'Vet Care Pharma', bedding: 'Husk supplier' }
  for (const it of items) {
    const total = (issued[it.id as string] ?? 0) + remain[it.id as string]
    if (!total) continue
    const lots = it.category === 'feed' ? 4 : 2
    for (let i = 0; i < lots; i++) {
      moves.push(C({ id: id('buy'), item_id: it.id, date: dayOf(-62 + i * Math.floor(60 / lots)), qty: Math.round(total / lots), rate: Math.round(rates[it.id as string] * (0.97 + i * 0.015)),
        flock_id: null, daily_id: null, party: suppliers[it.category as string], note: 'Purchase' }))
    }
  }

  // Egg sales every 2 days and some culls.
  const layerDaily = daily.filter((r) => r.flock_id === 'fl-ly1' && r.eggs_a)
  for (let i = 0; i < layerDaily.length; i += 2) {
    const eggs = layerDaily.slice(i, i + 2).reduce((s, r) => s + (r.eggs_a as number) + (r.eggs_b as number), 0)
    const trays = Math.floor((eggs * 0.97) / 30)
    const rate = 820 + Math.floor(rnd() * 60)
    sales.push(C({ id: id('sale'), flock_id: 'fl-ly1', date: layerDaily[Math.min(i + 1, layerDaily.length - 1)].date, kind: 'eggs',
      customer: pick(['Lahore Egg Dealers', 'Bismillah Egg Supply', 'Kasur Anda Mandi']), birds: null, weight_kg: null, trays, rate, amount: trays * rate,
      received: rnd() < 0.75 ? trays * rate : Math.round(trays * rate * 0.5), vehicle: null, note: null }))
  }
  const payments = [
    C({ id: id('cp'), customer: 'Madina Poultry Traders', date: dayOf(-12), amount: 350000, method: 'bank', note: 'Balance for BR-2610' }),
    C({ id: id('cp'), customer: 'Lahore Egg Dealers', date: dayOf(-4), amount: 120000, method: 'cash', note: null }),
  ]

  // Farm expenses (shared across flocks) for 2 months.
  for (const m of [-1, 0]) {
    const base = new Date(); base.setMonth(base.getMonth() + m)
    const at = (day: number) => { const d = new Date(base.getFullYear(), base.getMonth(), day); return iso(d) <= dayOf(0) ? iso(d) : null }
    const add = (day: number, category: string, description: string, amount: number, paid_to: string) => {
      const date = at(day); if (date) expenses.push(C({ id: id('exp'), date, category, description, amount, paid_to, method: 'cash', flock_id: null }))
    }
    add(5, 'Electricity', 'LESCO bill, Raiwind Farm', 82000 + Math.floor(rnd() * 9000), 'LESCO')
    add(6, 'Electricity', 'LESCO bill, Pattoki Farm', 58000 + Math.floor(rnd() * 7000), 'LESCO')
    add(3, 'Diesel / generator', 'Diesel for generator (load shedding)', 42000 + Math.floor(rnd() * 8000), 'PSO pump')
    add(12, 'Diesel / generator', 'Diesel for generator', 36000 + Math.floor(rnd() * 8000), 'PSO pump')
    add(9, 'Transport', 'Feed transport', 18000, 'Local loader')
    add(15, 'Repairs', pick(['Cooling pad repair', 'Drinker line fix', 'Fan motor rewinding']), 9500 + Math.floor(rnd() * 6000), 'Farm mechanic')
    add(20, 'Disinfection', 'Disinfectant and lime', 12500, 'Vet Care Pharma')
  }

  // Salaries for the last two months (shared across flocks), with staff loans deducted.
  const salary_payments: Row[] = [], staff_loans: Row[] = [], loan_repayments: Row[] = []
  const staff = employees.filter((e) => e.company_id === cid && e.status !== 'terminated')
  const monthOf = (m: number) => { const d = new Date(); d.setDate(1); d.setMonth(d.getMonth() + m); return iso(d) }
  const loan = (e: Employee | undefined, kind: string, amount: number, installment: number, startM: number, status: string, reason: string, ago: number) => {
    if (!e) return null
    const l = C({ id: id('loan'), employee_id: e.id, kind, amount, installment, start_month: monthOf(startM), reason, status, requested_on: dayOf(-ago),
      requested_by: null, decided_on: status === 'requested' ? null : dayOf(-ago + 1), decided_by: null, decision_note: null,
      paid_out_on: status === 'approved' ? dayOf(-ago + 1) : null, paid_out_method: status === 'approved' ? 'cash' : null })
    staff_loans.push(l); return l
  }
  const loans = [
    loan(staff[1], 'loan', 60000, 5000, -2, 'approved', 'Daughter’s wedding', 75),
    loan(staff[3], 'advance', 8000, 8000, -1, 'approved', 'Salary advance', 40),
    loan(staff[4], 'loan', 30000, 3000, -2, 'approved', 'Motorcycle repair', 70),
  ]
  loan(staff[5], 'advance', 10000, 5000, 0, 'requested', 'Family emergency', 2)
  loan(staff[2], 'loan', 150000, 5000, 0, 'rejected', 'House construction', 20)
  for (const m of [-2, -1]) {
    const month = monthOf(m)
    const [y, mo] = month.split('-').map(Number)
    const paid = iso(new Date(y, mo, 2))
    for (const e of staff) {
      const basic = Number(e.basic_salary ?? 0)
      const spId = id('sp')
      let ded = 0
      for (const l of loans) if (l && l.employee_id === e.id && String(l.start_month) <= month) {
        const done = loan_repayments.filter((r) => r.loan_id === l.id).reduce((s, r) => s + Number(r.amount), 0)
        const amt = Math.min(Number(l.installment), Number(l.amount) - done)
        if (amt > 0) { ded += amt; loan_repayments.push(C({ id: id('rp'), loan_id: l.id, date: paid, amount: amt, method: 'payroll', salary_payment_id: spId, note: null })) }
      }
      const bonus = m === -1 && rnd() < 0.25 ? 2000 : 0
      salary_payments.push(C({ id: spId, employee_id: e.id, month, days_worked: 30, basic, overtime_bonus: bonus, loan_deduction: ded, other_deduction: 0,
        net: basic + bonus - ded, paid_on: paid, method: rnd() < 0.5 ? 'bank' : 'cash', flock_id: null, note: null }))
    }
  }
  // An early part-payment in cash.
  if (loans[2]) loan_repayments.push(C({ id: id('rp'), loan_id: loans[2].id, date: dayOf(-10), amount: 10000, method: 'cash', salary_payment_id: null, note: 'Paid early from bonus' }))

  return {
    poultry_sheds: sheds, poultry_flocks: flocks, store_items: items, flock_daily: daily, flock_health: health, store_moves: moves,
    poultry_sales: sales, customer_payments: payments, expenses, salary_payments, staff_loans, loan_repayments,
  } as Record<string, Row[]>
}
