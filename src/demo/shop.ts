import type { Company } from '../lib/types'
import type { Row } from '../lib/tables'
import { dayOf, int, pick, reseed, rnd, rows, staff, type P } from './kit'

/** Demo: a mobile money agent + photocopy + accessories shop (Atif asked to show Naeem's shop name). */
export function seedShop() {
  const cid = 'demo-shop'
  const company: Company = { id: cid, name: 'Naeem Electronics and Digital Services', industry: 'Mobile money / digital shop', currency: 'PKR' }
  const people: P[] = []
  const employees = staff(cid, 'NED', '', people, 61)
  reseed(67)
  const { id, C } = rows(cid, 'sh')
  const days = 45
  const W = (name: string, type: string, opening: number, low: number, target: number | null, sort: number) =>
    C({ id: `${cid}-w-${type}`, name, type, opening_balance: opening, low_alert: low, target_float: target, active: true, sort_order: sort, created_at: dayOf(-days) + 'T08:00:00Z' })
  const wallets = [W('Cash drawer', 'cash', 38000, 5000, 40000, 1), W('Easypaisa', 'easypaisa', 52000, 10000, 60000, 2), W('JazzCash', 'jazzcash', 26000, 10000, 30000, 3), W('Bank (HBL)', 'bank', 140000, 0, null, 4)]
  const [cash, ep, jc, bank] = wallets.map((w) => w.id)
  const txns: Row[] = [], sales: Row[] = [], expenses: Row[] = [], closes: Row[] = []
  const bal: Record<string, number> = Object.fromEntries(wallets.map((w) => [w.id, Number(w.opening_balance)]))
  const fee = (amt: number) => (amt <= 1000 ? 20 : amt <= 2500 ? 40 : amt <= 5000 ? 70 : amt <= 10000 ? 120 : 200)
  let tid = 41870000000
  // Loans (lena / dena): a few regulars who borrow and pay back, and one supplier the shop owes.
  const P = (name: string, phone: string | null) => C({ id: `${cid}-p-${name.split(' ')[0].toLowerCase()}`, name, phone, note: null, active: true, created_at: dayOf(-days) + 'T08:00:00Z' })
  const parties = [P('Bilal Hussain', '0301 4567890'), P('Asif (tailor)', '0333 1122334'), P('Rana Mobile Wholesale', '0300 9988776'), P('Shahid Bhai', null), P('Imran Pharmacy', '0345 2211009')]
  const loans: Row[] = []
  const owed: Record<string, number> = {}
  for (let i = days - 1; i >= 0; i--) {
    const date = dayOf(-i)
    const stamp = (h: number) => `${date}T${String(h).padStart(2, '0')}:${String(int(0, 59)).padStart(2, '0')}:00Z`
    // Keep the float healthy the way a real shop would: top up from the bank, bank the extra cash.
    const rebalance = () => {
    for (const w of [ep, jc]) while (bal[w] < 15000) { const amt = 30000; bal[w] += amt; bal[bank] -= amt; txns.push(C({ id: id(), date, kind: 'transfer', wallet_id: bank, wallet_delta: -amt, other_wallet_id: w, other_delta: amt, amount: amt, fee: 0, commission: 0, note: 'Float top-up', source: 'manual', created_at: stamp(10) })) }
    for (const w of [ep, jc]) if (bal[w] > 90000) { const amt = 50000; bal[w] -= amt; bal[bank] += amt; txns.push(C({ id: id(), date, kind: 'transfer', wallet_id: w, wallet_delta: -amt, other_wallet_id: bank, other_delta: amt, amount: amt, fee: 0, commission: 0, note: 'Extra float moved to bank', source: 'manual', created_at: stamp(20) })) }
    if (bal[cash] > 90000) { const amt = 50000; bal[cash] -= amt; bal[bank] += amt; txns.push(C({ id: id(), date, kind: 'transfer', wallet_id: cash, wallet_delta: -amt, other_wallet_id: bank, other_delta: amt, amount: amt, fee: 0, commission: 0, note: 'Cash deposited in bank', source: 'manual', created_at: stamp(12) })) }
    while (bal[cash] < 15000) { const amt = 30000; bal[cash] += amt; bal[bank] -= amt; txns.push(C({ id: id(), date, kind: 'transfer', wallet_id: bank, wallet_delta: -amt, other_wallet_id: cash, other_delta: amt, amount: amt, fee: 0, commission: 0, note: 'Cash withdrawn from bank', source: 'manual', created_at: stamp(11) })) }
    }
    const n = int(12, 22)
    for (let k = 0; k < n; k++) {
      const w = rnd() < 0.6 ? ep : jc
      const kind = pick(['cash_out', 'cash_out', 'cash_in', 'send', 'receive', 'load', 'bill'])
      const amount = kind === 'load' ? pick([100, 200, 300, 500]) : kind === 'bill' ? int(8, 60) * 100 : int(2, 40) * 500
      const f = kind === 'load' ? 0 : kind === 'bill' ? 20 : fee(amount)
      const comm = Math.round(amount * (kind === 'load' ? 0.025 : 0.004))
      const out = kind === 'cash_out' || kind === 'receive'
      const wd = out ? amount : -amount, cd = out ? -amount + f : amount + f
      bal[w] += wd; bal[cash] += cd
      txns.push(C({ id: id(), date, kind, wallet_id: w, wallet_delta: wd, other_wallet_id: cash, other_delta: cd, amount, fee: f, commission: comm, tid: String(tid += int(3, 900)), customer: null, note: null, source: 'manual', created_at: stamp(int(9, 21)) }))
      rebalance()
    }
    const s = int(5, 11)
    for (let k = 0; k < s; k++) {
      const cat = pick(['Photocopy', 'Photocopy', 'Photocopy', 'Printing', 'Accessories', 'Accessories', 'Electronics'])
      let item: string, qty = 1, amount: number, cost: number
      if (cat === 'Photocopy') { item = pick(['A4 B/W', 'A4 B/W', 'CNIC copy', 'Legal B/W']); qty = int(2, 40); amount = qty * (item === 'Legal B/W' ? 15 : 10); cost = Math.round(qty * 3.5) }
      else if (cat === 'Printing') { item = pick(['Colour print', 'B/W print', 'Form print']); qty = int(1, 10); amount = qty * (item === 'Colour print' ? 50 : 20); cost = qty * (item === 'Colour print' ? 18 : 5) }
      else if (cat === 'Accessories') { const [nm, p, c] = pick([['Charger cable', 350, 180], ['Earphones', 450, 230], ['Mobile cover', 300, 120], ['Screen protector', 250, 70], ['Fast charger', 1200, 750]] as [string, number, number][]); item = nm; amount = p; cost = c }
      else { const [nm, p, c] = pick([['Power bank 10000', 3200, 2500], ['Bluetooth speaker', 2800, 2100], ['Memory card 32GB', 1100, 800]] as [string, number, number][]); item = nm; amount = p; cost = c }
      const w = rnd() < 0.9 ? cash : ep
      bal[w] += amount
      sales.push(C({ id: id(), date, category: cat, item, qty, amount, cost, wallet_id: w, note: null, created_at: stamp(int(9, 21)) }))
    }
    const exp = (scope: string, category: string, amount: number, description: string | null, w = cash) => { bal[w] -= amount; expenses.push(C({ id: id(), date, category, description, amount, method: w === bank ? 'bank' : 'cash', scope, wallet_id: w, created_at: stamp(18) })) }
    const dom = Number(date.slice(8, 10))
    if (dom === 1) exp('shop', 'Rent', 25000, 'Shop rent', bank)
    if (dom === 5) exp('shop', 'Internet', 2500, 'PTCL broadband')
    if (dom === 10) exp('shop', 'Electricity', int(6000, 9000), 'MEPCO bill', bank)
    if (dom === 12) exp('home', 'Electricity', int(8000, 14000), 'MEPCO bill (home)', bank)
    if (dom === 15) exp('home', 'Internet', 2000, null)
    if (dom === 3 || dom === 18) exp('shop', 'Paper & toner', int(3, 6) * 1000, 'Paper rims')
    if (rnd() < 0.25) exp('home', 'Grocery', int(8, 40) * 100, null)
    if (rnd() < 0.2) exp('home', 'Petrol', int(5, 15) * 100, 'Bike')
    if (rnd() < 0.3) {
      const p = pick(parties.filter((x) => !String(x.name).startsWith('Rana')))
      const o = owed[p.id as string] ?? 0
      const back = o > 0 && rnd() < 0.55
      const amount = back ? Math.min(o, int(2, 10) * 500) : int(2, 16) * 500
      owed[p.id as string] = o + (back ? -amount : amount)
      bal[cash] += back ? amount : -amount
      loans.push(C({ id: id(), party_id: p.id, date, direction: back ? 'got' : 'gave', amount, wallet_id: cash, due_date: back ? null : dayOf(-i + 14), note: back ? 'Paid back' : pick(['Urgent need', 'Till salary', 'Hospital', null]), created_at: stamp(int(10, 20)) }))
    }
    if (i === days - 5) { bal[bank] += 60000; loans.push(C({ id: id(), party_id: parties[2].id, date, direction: 'got', amount: 60000, wallet_id: bank, note: 'Stock on credit (accessories)', created_at: stamp(13) })) }
    if (i === 12) { bal[bank] -= 25000; loans.push(C({ id: id(), party_id: parties[2].id, date, direction: 'gave', amount: 25000, wallet_id: bank, note: 'First instalment', created_at: stamp(13) })) }
    rebalance()
    if (i > 0 && rnd() < 0.8) {
      const off = rnd() < 0.75 ? 0 : pick([-500, -200, -100, 100, 50])
      closes.push(C({ id: id(), wallet_id: cash, date, expected: bal[cash], counted: bal[cash] + off, note: off < 0 ? 'Short, maybe change given wrongly' : null }))
      if (off) { bal[cash] += off; txns.push(C({ id: id(), date, kind: 'adjust', wallet_id: cash, wallet_delta: off, other_delta: 0, amount: Math.abs(off), fee: 0, commission: 0, note: `Cash check: ${off > 0 ? 'extra' : 'short'}`, source: 'manual', created_at: stamp(22) })) }
    }
  }
  return { company, employees, tables: { shop_wallets: wallets, shop_txns: txns, shop_sales: sales, expenses, shop_day_close: closes, shop_parties: parties, shop_loans: loans } as Record<string, Row[]> }
}
