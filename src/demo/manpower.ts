import type { Company } from '../lib/types'
import type { Row } from '../lib/tables'
import { dayOf, int, monthOf, pick, reseed, rnd, rows, salaries, staff, type P } from './kit'

export function seedManpower() {
  const cid = 'demo-manpower'
  const company: Company = { id: cid, name: 'Shield Security & Services', industry: 'Manpower / security', city: 'Islamabad', phone: '+92 51 287 0000', address: 'Office 12, Blue Area, Islamabad', currency: 'PKR' }
  const people: P[] = [
    ['Maj. (R) Khalid Mehmood', 'Mehmood Khan', 'Management', 'Operations Director', 300000], ['Subedar (R) Ghulam Haider', 'Allah Bakhsh', 'Operations', 'Operations Manager', 150000],
    ['Asma Qureshi', 'Naveed Qureshi', 'Accounts', 'Accounts Officer', 95000, 'permanent', 'female'], ['Faheem Abbasi', 'Rafiq Abbasi', 'HR', 'HR & Verification Officer', 85000],
    ['Tanveer Ahmed', 'Bashir Ahmed', 'Operations', 'Area Supervisor', 70000], ['Mudassar Iqbal', 'Iqbal Hussain', 'Admin', 'Driver', 45000, 'contract'],
  ]
  const employees = staff(cid, 'SSS', 'Islamabad', people, 111)
  reseed(121)
  const { id, C } = rows(cid, 'mp')
  const clients = [
    ['cl-bank', 'Al-Habib Bank (Islamabad region)', 'Mr. Rizwan Ali', 'Islamabad'], ['cl-mall', 'Centaurus Plaza Management', 'Ms. Farah Naz', 'Islamabad'],
    ['cl-sch', 'Roots Grammar School', 'Mr. Adeel Shah', 'Rawalpindi'], ['cl-fac', 'Tarbela Textile Mills', 'Mr. Junaid Khan', 'Haripur'], ['cl-hsp', 'Shifa Care Hospital', 'Dr. Imran Raza', 'Islamabad'],
  ].map(([cid2, name, contact, city]) => C({ id: cid2, name, contact, phone: `051-${int(2000000, 9999999)}`, city, contract_end: dayOf(int(40, 400)) }))
  const siteDef: [string, string, number, number, string][] = [
    ['cl-bank', 'F-7 Markaz branch', 4, 58000, '24 hours'], ['cl-bank', 'G-9 branch', 3, 58000, '24 hours'], ['cl-bank', 'Regional office, Blue Area', 6, 62000, '24 hours'],
    ['cl-mall', 'Main gates & parking', 18, 52000, '24 hours'], ['cl-mall', 'Housekeeping team', 14, 45000, 'Day'],
    ['cl-sch', 'Senior campus', 5, 50000, 'Day'], ['cl-sch', 'Junior campus', 3, 50000, 'Day'],
    ['cl-fac', 'Factory gate & boundary', 10, 50000, '24 hours'], ['cl-hsp', 'Hospital security', 9, 53000, '24 hours'], ['cl-hsp', 'Janitorial staff', 8, 44000, '24 hours'],
  ]
  const sites = siteDef.map(([client_id, name, required, rate, shift], k) => C({ id: `st-${k}`, client_id, name, address: null, required, rate, shift }))
  const first = ['Muhammad Riaz', 'Gul Zaman', 'Sher Khan', 'Abdul Ghafoor', 'Noor Muhammad', 'Zarin Khan', 'Fazal Rabi', 'Ghulam Mustafa', 'Shah Wali', 'Rehmat Ali', 'Amjad Hussain', 'Wazir Ahmed', 'Muhammad Shafi', 'Taj Muhammad', 'Akbar Ali', 'Javed Iqbal', 'Sajjad Hussain', 'Habib Ullah', 'Khan Bahadur', 'Ishfaq Ahmed']
  const workers: Row[] = []
  for (const s of sites) {
    const janitor = String(s.name).match(/House|Janitor/)
    const n = Number(s.required) - (rnd() < 0.35 ? int(1, 2) : 0)
    for (let k = 0; k < n; k++) {
      const role = janitor ? (k % 5 === 0 ? 'Supervisor' : 'Janitor') : String(s.client_id) === 'cl-bank' ? (k === 0 ? 'Supervisor' : 'Armed guard') : (k === 0 ? 'Supervisor' : rnd() < 0.25 ? 'Armed guard' : 'Security guard')
      workers.push(C({ id: id(), name: pick(first), cnic: `${int(11000, 17999)}-${int(1000000, 9999999)}-${int(1, 9)}`, phone: `03${int(0, 4)}${int(0, 9)}-${int(1000000, 9999999)}`, role, site_id: s.id, salary: role === 'Supervisor' ? 42000 : role === 'Armed guard' ? 37000 : role === 'Janitor' ? 32000 : 34000, police_verif: dayOf(int(-10, 500)), licence_expiry: role === 'Armed guard' ? dayOf(int(5, 700)) : null, uniform: rnd() > 0.1, status: 'active' }))
    }
  }
  for (let k = 0; k < 4; k++) workers.push(C({ id: id(), name: pick(first), cnic: null, phone: null, role: 'Security guard', site_id: null, salary: 34000, police_verif: dayOf(int(100, 400)), licence_expiry: null, uniform: false, status: 'active' }))
  const invoices: Row[] = []
  for (const m of [-2, -1]) clients.forEach((cl, k) => {
    const ss = sites.filter((s) => s.client_id === cl.id)
    const heads = ss.reduce((s, x) => s + Number(x.required), 0), amount = ss.reduce((s, x) => s + Number(x.required) * Number(x.rate), 0)
    invoices.push(C({ id: id(), invoice_no: `INV-${monthOf(m).slice(0, 7).replace('-', '')}-${String(k + 1).padStart(2, '0')}`, client_id: cl.id, month: monthOf(m), heads, rate: Math.round(amount / heads), extra: pick([0, 0, 15000, 28000]), received: m === -2 ? (cl.id === 'cl-fac' ? Math.round(amount * 0.5) : amount) : (k % 2 ? amount : 0) }))
  })
  const expenses = [
    ['Uniforms', '40 sets winter uniform', 260000], ['Weapons & ammunition', 'Cartridges 12 bore', 85000], ['Police verification fees', '22 new guards', 33000], ['Transport', 'Supervisor rounds fuel', 48000], ['Office', 'Office rent', 120000],
  ].map(([category, description, amount]) => C({ id: id(), date: dayOf(-int(2, 25)), category, description, amount, method: 'bank', paid_to: null }))
  return {
    company, employees,
    tables: { mp_clients: clients, mp_sites: sites, mp_workers: workers, mp_invoices: invoices, expenses, salary_payments: salaries(cid, employees) } as Record<string, Row[]>,
  }
}
