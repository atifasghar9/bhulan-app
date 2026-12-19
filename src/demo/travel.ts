import type { Company } from '../lib/types'
import type { Row } from '../lib/tables'
import { dayOf, int, pick, reseed, rnd, rows, salaries, staff, type P } from './kit'

/** Fictional travel agency in Lahore: tickets, Umrah, visas, tours. */
export function seedTravel() {
  const cid = 'demo-travel'
  const company: Company = { id: cid, name: 'Safar Travel & Tours', industry: 'Travel agency', city: 'Lahore', phone: '+92 42 3571 0000', address: 'Main Boulevard, Gulberg, Lahore', currency: 'PKR' }
  const people: P[] = [
    ['Adnan Qureshi', 'Saleem Qureshi', 'Management', 'Manager', 160000], ['Mahnoor Tariq', 'Tariq Mehmood', 'Ticketing', 'Ticketing Officer', 75000, 'permanent', 'female'],
    ['Haris Butt', 'Nadeem Butt', 'Ticketing', 'Ticketing Officer', 70000], ['Saima Riaz', 'Riaz Ahmed', 'Visa', 'Visa Officer', 65000, 'permanent', 'female'],
    ['Umer Daraz', 'Allah Daraz', 'Umrah & tours', 'Umrah Coordinator', 68000], ['Fahad Ali', 'Liaquat Ali', 'Accounts', 'Accountant', 80000],
    ['Shakeel Ahmed', 'Bashir Ahmed', 'Office', 'Office Boy', 32000, 'contract'],
  ]
  const employees = staff(cid, 'SFT', 'Lahore', people, 121)
  reseed(131)
  const { id, C } = rows(cid, 'trv')
  const names = ['Muhammad Asif', 'Rizwan Haider', 'Sadia Noreen', 'Kamran Shah', 'Ahmed Raza family', 'Nasreen Akhtar', 'Tanveer Iqbal', 'Farah Naz', 'Zubair Khan', 'Shahid Mehmood',
    'Hafiz Abdul Rehman', 'Bushra Kanwal', 'Imtiaz Ahmed', 'Waseem Akram', 'Asma Jabeen', 'Rashid Minhas', 'Qaiser Abbas', 'Mehwish Hayat', 'Naveed Anjum', 'Arshad Javed',
    'Gulf Link Corporate', 'Sana Pharma (corporate)', 'Ali Hamza (sub-agent)', 'Rehana Kausar', 'Junaid Jamshed family']
  const customers = names.map((name, i) => C({
    id: id(), name, phone: `03${int(0, 4)}${int(0, 9)}-${int(1000000, 9999999)}`, cnic: `35${int(100, 999)}-${int(1000000, 9999999)}-${int(1, 9)}`,
    passport_no: `${pick(['AB', 'CD', 'FK', 'GH', 'JL'])}${int(1000000, 9999999)}`, passport_expiry: dayOf(i % 6 === 0 ? int(-20, 170) : int(200, 3000)),
    date_of_birth: dayOf(-int(7000, 22000)), city: pick(['Lahore', 'Lahore', 'Lahore', 'Gujranwala', 'Sheikhupura', 'Kasur']),
    type: /corporate/i.test(name) ? 'Corporate' : /sub-agent/.test(name) ? 'Sub-agent' : /family/.test(name) ? 'Family' : 'Individual', notes: null,
  }))
  const sup = (name: string, type: string, opening = 0) => C({ id: id(), name, type, phone: `042-${int(3500000, 3599999)}`, account: null, opening_balance: opening, notes: null })
  const suppliers = [
    sup('Sky Link Consolidators', 'Airline / consolidator', 150000), sup('PIA Booking Office', 'Airline / consolidator'), sup('Air Arabia Agency Portal', 'Airline / consolidator'),
    sup('Makkah Hotels Group', 'Hotel'), sup('Al-Haram Umrah Services', 'Umrah / Hajj operator', 85000), sup('VFS / embassy visa agent', 'Visa agent'), sup('Northern Tours Transport', 'Transport'),
  ]
  const [sky, pia, arabia, hotels, umrah, visaAgent, transport] = suppliers
  const routes: [string, string, Row, number][] = [
    ['LHE-DXB-LHE', 'Emirates', sky, 128000], ['LHE-JED-LHE', 'Saudia', sky, 182000], ['LHE-KHI', 'PIA', pia, 24000], ['ISB-LHR-ISB', 'PIA', pia, 265000],
    ['LHE-SHJ', 'Air Arabia', arabia, 62000], ['LHE-DOH-LHE', 'Qatar Airways', sky, 141000], ['LHE-IST-LHE', 'Turkish Airlines', sky, 215000], ['LHE-MED', 'Saudia', sky, 98000],
  ]
  const bookings: Row[] = [], payments: Row[] = []
  let bn = 1201, rn = 5101
  for (let k = 0; k < 140; k++) {
    const d = -int(0, 170), cust = pick(customers), x = rnd()
    let b: Record<string, unknown>
    if (x < 0.62) {
      const [sector, airline, s, base] = pick(routes), pax = pick([1, 1, 1, 2, 3, 4]), cost = Math.round((base * (0.9 + rnd() * 0.25)) / 100) * 100 * pax
      b = { service: 'Air ticket', supplier_id: s.id, airline, sector, pnr: Array.from({ length: 6 }, () => 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'[int(0, 31)]).join(''), ticket_no: `${int(100, 999)}-${int(1000000000, 9999999999)}`, pax, cost, price: cost + pax * pick([2500, 3500, 4000, 5000, 6000]) }
    } else if (x < 0.8) {
      const pax = pick([1, 2, 2, 4, 5]), cost = pax * pick([265000, 289000, 315000, 340000])
      b = { service: 'Umrah package', supplier_id: umrah.id, airline: pick(['Saudia', 'PIA', 'Airblue']), sector: pick(['LHE-JED-LHE', 'LHE-MED-LHE']), pnr: null, ticket_no: null, pax, cost, price: cost + pax * pick([15000, 20000, 25000]) }
    } else if (x < 0.9) {
      const cost = pick([22000, 38000, 45000, 65000])
      b = { service: 'Visa', supplier_id: visaAgent.id, airline: null, sector: pick(['UAE visit', 'Saudi visit', 'UK visit', 'Schengen', 'Turkey e-visa']), pnr: null, ticket_no: null, pax: 1, cost, price: cost + pick([5000, 8000, 10000]) }
    } else if (x < 0.96) {
      const cost = pick([45000, 72000, 96000])
      b = { service: 'Hotel', supplier_id: hotels.id, airline: pick(['Swissotel Makkah', 'Hilton Madinah', 'Rove Downtown Dubai']), sector: null, pnr: null, ticket_no: `HV-${int(10000, 99999)}`, pax: pick([2, 3, 4]), cost, price: Math.round(cost * 1.12) }
    } else {
      const pax = pick([2, 4, 6]), cost = pax * pick([32000, 45000])
      b = { service: 'Tour package', supplier_id: transport.id, airline: null, sector: pick(['Hunza 5 days', 'Swat & Kalam 4 days', 'Skardu 6 days']), pnr: null, ticket_no: null, pax, cost, price: Math.round(cost * 1.18) }
    }
    const travel = d + int(3, 45)
    const status = x > 0.985 ? 'cancelled' : travel < 0 ? 'travelled' : d > -3 && rnd() < 0.3 ? 'enquiry' : b.service === 'Air ticket' ? 'issued' : 'confirmed'
    const bid = id()
    bookings.push(C({ id: bid, ref_no: `B-${bn++}`, date: dayOf(d), customer_id: cust.id, ...b, travel_date: b.service === 'Visa' ? null : dayOf(travel), return_date: String(b.sector ?? '').endsWith('-LHE') ? dayOf(travel + int(7, 21)) : null, status, cancel_charge: status === 'cancelled' ? 8000 : 0, notes: null }))
    if (status === 'enquiry') continue
    const price = status === 'cancelled' ? 8000 : Number(b.price)
    const paidShare = travel < 0 || rnd() < 0.55 ? 1 : pick([0, 0.3, 0.5, 0.7])
    if (paidShare > 0) {
      const adv = Math.round((price * Math.min(paidShare, 0.5)) / 1000) * 1000
      if (adv) payments.push(C({ id: id(), receipt_no: `R-${rn++}`, date: dayOf(d), customer_id: cust.id, booking_id: bid, kind: 'received', amount: adv, method: pick(['Cash', 'Cash', 'Bank transfer', 'Easypaisa', 'JazzCash']), note: 'Advance' }))
      const rest = Math.round(price * paidShare) - adv
      if (rest > 0) payments.push(C({ id: id(), receipt_no: `R-${rn++}`, date: dayOf(Math.min(0, d + int(1, 6))), customer_id: cust.id, booking_id: bid, kind: 'received', amount: rest, method: pick(['Cash', 'Bank transfer', 'Cheque']), note: null }))
    }
    if (status === 'cancelled') payments.push(C({ id: id(), receipt_no: `R-${rn++}`, date: dayOf(Math.min(0, d + 2)), customer_id: cust.id, booking_id: bid, kind: 'refund', amount: 4000, method: 'Cash', note: 'Refund after cancellation' }))
  }
  // Pay suppliers most of what is owed, monthly.
  const supplierPays: Row[] = []
  for (const s of suppliers) {
    const owed = Number(s.opening_balance) + bookings.filter((b) => b.supplier_id === s.id && b.status !== 'enquiry' && b.status !== 'cancelled').reduce((t, b) => t + Number(b.cost), 0)
    for (let m = 0; m < 5; m++) {
      const amt = Math.round((owed * 0.19) / 1000) * 1000
      if (amt) supplierPays.push(C({ id: id(), date: dayOf(-150 + m * 30 + int(0, 10)), supplier_id: s.id, amount: amt, method: 'Bank transfer', note: null }))
    }
  }
  const visas = customers.slice(0, 12).map((cu, i) => C({
    id: id(), country: pick(['UAE', 'Saudi Arabia', 'United Kingdom', 'Turkey', 'Schengen (Italy)', 'Malaysia']), customer_id: cu.id,
    visa_type: pick(['Visit', 'Tourist', 'Umrah', 'Business', 'Work']), applied_on: dayOf(-int(1, 40)), expected_on: dayOf(int(-5, 20)),
    status: (['documents', 'submitted', 'submitted', 'approved', 'collected', 'rejected'] as const)[i % 6], notes: null,
  }))
  const expenses = [
    ['Office rent', 'Gulberg office rent', 180000], ['Electricity', 'LESCO bill', 42000], ['Internet & phone', 'PTCL and mobile packages', 14500], ['Advertising', 'Facebook ads: Umrah packages', 35000],
    ['GDS / portal fees', 'Ticketing portal monthly fee', 25000], ['Bank charges', 'IBFT charges', 3800],
  ].map(([category, description, amount]) => C({ id: id(), date: dayOf(-int(2, 25)), category, description, amount, method: 'cash', paid_to: null }))
  return {
    company, employees,
    tables: { trv_customers: customers, trv_suppliers: suppliers, trv_bookings: bookings, trv_payments: payments, trv_supplier_payments: supplierPays, trv_visas: visas, expenses, salary_payments: salaries(cid, employees) } as Record<string, Row[]>,
  }
}
