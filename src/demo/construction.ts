import type { Company } from '../lib/types'
import type { Row } from '../lib/tables'
import { dayOf, int, pick, reseed, rnd, rows, salaries, staff, type P } from './kit'

export function seedConstruction() {
  const cid = 'demo-construction'
  const company: Company = { id: cid, name: 'Indus Builders & Developers', industry: 'Construction', city: 'Lahore', phone: '+92 42 3570 0000', address: 'Main Boulevard, Gulberg III, Lahore', currency: 'PKR' }
  const people: P[] = [
    ['Engr. Faisal Nadeem', 'Nadeem Akhtar', 'Projects', 'Project Manager', 350000], ['Engr. Hamza Tariq', 'Tariq Mehmood', 'Projects', 'Site Engineer', 160000],
    ['Engr. Usama Riaz', 'Riaz Ahmed', 'Projects', 'Site Engineer', 150000], ['Kamran Shah', 'Iqbal Shah', 'QS', 'Quantity Surveyor', 140000],
    ['Nabeel Anwar', 'Anwar Ali', 'Store', 'Store Keeper', 60000], ['Saba Javed', 'Javed Akram', 'Accounts', 'Accountant', 110000, 'permanent', 'female'],
    ['Ghulam Sarwar', 'Allah Rakha', 'Site', 'Foreman', 85000], ['Arshad Mehmood', 'Mehmood Khan', 'Admin', 'Driver', 45000, 'contract'],
  ]
  const employees = staff(cid, 'IBD', 'Lahore', people, 51)
  reseed(61)
  const { id, C } = rows(cid, 'con')
  const sites = [
    C({ id: 'site-gr', name: 'Gulberg Residency Tower', client: 'Gulberg Estates (Pvt) Ltd', location: 'Gulberg III, Lahore', contract_value: 420000000, budget: 360000000, start: dayOf(-240), end: dayOf(300), progress: 46, cost_bf: 148000000, manager: 'Engr. Hamza Tariq', status: 'active' }),
    C({ id: 'site-dha', name: 'DHA Phase 6 Villa (Plot 412)', client: 'Mr. Adnan Sheikh', location: 'DHA Phase 6, Lahore', contract_value: 68000000, budget: 57000000, start: dayOf(-120), end: dayOf(90), progress: 62, cost_bf: 30500000, manager: 'Engr. Usama Riaz', status: 'active' }),
    C({ id: 'site-sch', name: 'Govt. Girls School Block', client: 'Punjab Education Dept.', location: 'Sheikhupura', contract_value: 95000000, budget: 82000000, start: dayOf(-60), end: dayOf(240), progress: 18, cost_bf: 8200000, manager: 'Engr. Hamza Tariq', status: 'active' }),
  ]
  const trades: [string, number, number][] = [['Mason', 2200, 6], ['Labour', 1300, 14], ['Steel fixer', 2000, 4], ['Carpenter', 2100, 3], ['Electrician', 2300, 2], ['Plumber', 2200, 2], ['Supervisor', 2800, 1]]
  const first = ['Allah Ditta', 'Muhammad Akram', 'Ghulam Rasool', 'Bashir', 'Nazir', 'Sadiq', 'Rafiq', 'Shafiq', 'Iqbal', 'Liaqat', 'Manzoor', 'Sharif', 'Yaqoob', 'Ramzan', 'Aslam', 'Zafar', 'Khadim', 'Mushtaq', 'Noor', 'Qadir', 'Altaf', 'Siddique']
  const workers: Row[] = []
  for (const [trade, wage, n] of trades) for (let i = 0; i < n; i++) workers.push(C({ id: id(), name: `${pick(first)} ${pick(['', 'Khan', 'Masih', 'Gujjar', 'Arain', 'Jutt'])}`.trim(), trade, daily_wage: wage, site_id: pick(['site-gr', 'site-gr', 'site-dha', 'site-sch']), phone: `03${int(0, 4)}${int(0, 9)}-${int(1000000, 9999999)}`, cnic: null }))
  const att: Row[] = []
  for (let d = -20; d <= 0; d++) {
    const date = dayOf(d)
    if (new Date(date).getDay() === 5 && d !== 0) continue
    for (const w of workers) {
      if (d === 0 && rnd() < 0.35) continue
      const st = rnd() < 0.08 ? 'absent' : rnd() < 0.05 ? 'half' : 'present'
      att.push(C({ id: id(), worker_id: w.id, site_id: w.site_id, date, status: st, wage: st === 'present' ? w.daily_wage : st === 'half' ? Number(w.daily_wage) / 2 : 0 }))
    }
  }
  const mats = [['Cement (bag)', 'bag', 1450], ['Steel bars 60 grade', 'ton', 265000], ['Bricks', '1000 pcs', 16500], ['Sand (Ravi)', 'truck', 28000], ['Crush (Margalla)', 'truck', 62000], ['Tiles', 'sq ft', 180], ['Electric wire 7/29', 'coil', 9800]]
    .map(([name, unit, rate]) => C({ id: id(), name, unit, rate }))
  const moves: Row[] = []
  for (let k = 0; k < 40; k++) {
    const m = pick(mats), site = pick(sites)
    const qty = m.unit === 'ton' ? int(2, 12) : m.unit === 'bag' ? int(100, 800) : m.unit === 'sq ft' ? int(500, 3000) : int(2, 10)
    moves.push(C({ id: id(), date: dayOf(-int(0, 45)), site_id: site.id, material_id: m.id, type: 'received', qty, rate: m.rate, supplier: pick(['Ittefaq Steel', 'Lucky Cement Dealer', 'Bhatta No. 7', 'Ravi Sand Suppliers', 'Master Tiles']) }))
    if (rnd() < 0.7) moves.push(C({ id: id(), date: dayOf(-int(0, 30)), site_id: site.id, material_id: m.id, type: 'used', qty: Math.round(qty * 0.6), rate: null, supplier: null }))
  }
  const subs = [
    ['Al-Madina Plumbing Works', 'Plumbing', 'site-gr', 14500000], ['Bright Electric Co.', 'Electrical', 'site-gr', 22000000], ['Ustad Bashir Shuttering', 'Shuttering', 'site-sch', 6800000], ['Royal Aluminium & Glass', 'Windows', 'site-dha', 4200000],
  ].map(([name, trade, site_id, contract_amount]) => C({ id: id(), name, trade, site_id, contract_amount, retention_pct: 5, phone: null }))
  const subBills: Row[] = []
  for (const s of subs) for (let k = 1; k <= int(1, 3); k++) { const amount = Math.round(Number(s.contract_amount) * (0.1 + rnd() * 0.12)); subBills.push(C({ id: id(), bill_no: `SB-${int(100, 999)}`, sub_id: s.id, date: dayOf(-k * 25), amount, paid: k > 1 ? Math.round(amount * 0.95) : 0 })) }
  const ipc: Row[] = []
  for (const s of sites) { const n = s.id === 'site-sch' ? 1 : 4; for (let k = 1; k <= n; k++) { const amount = Math.round(Number(s.contract_value) * 0.09); ipc.push(C({ id: id(), bill_no: `IPC-${k}`, site_id: s.id, date: dayOf(-(n - k + 1) * 30), amount, received: k < n ? amount : 0 })) } }
  const exp: Row[] = []
  for (let k = 0; k < 25; k++) exp.push(C({ id: id(), category: pick(['Fuel', 'Machinery rent', 'Transport', 'Petty cash', 'Water / electricity']), site_id: pick(sites).id, date: dayOf(-int(0, 40)), amount: pick([8000, 15000, 25000, 45000, 90000]), note: null }))
  return {
    company, employees,
    tables: { con_sites: sites, con_workers: workers, con_attendance: att, con_materials: mats, con_mat_moves: moves, con_subcontractors: subs, con_sub_bills: subBills, con_client_bills: ipc, con_site_exp: exp, salary_payments: salaries(cid, employees) } as Record<string, Row[]>,
  }
}
