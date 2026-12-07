// CRM + tasks sample data for every demo company.
import type { Row } from '../lib/tables'
import { dayOf, int, pick, reseed, rnd, rows } from './kit'

type Prof = { leads: [string, string, string, number][]; tasks: string[]; city: string }
const P: Record<string, Prof> = {
  'demo-school': { city: 'Multan', leads: [
    ['Mr. Asad Mehmood', '', 'Admission for 2 children, Class 3 and 5', 90000], ['Mrs. Rubina Khalid', '', 'Admission enquiry, Prep class', 45000], ['Mr. Tahir Javed', '', 'Transfer from Lahore, Class 8', 60000],
    ['Mrs. Saima Riaz', '', 'Wants school van route details', 30000], ['Mr. Naeem Akhtar', '', '3 siblings, asking sibling discount', 140000], ['Mrs. Kiran Asif', '', 'Class 1 admission test date', 45000],
    ['Mr. Hamid Raza', '', 'Matric science group seats', 65000], ['Mrs. Nusrat Bibi', '', 'Fee concession request', 40000], ['Mr. Fawad Hussain', '', 'Visited campus, liked labs', 55000], ['Mrs. Amna Tariq', '', 'Montessori admission', 50000]],
    tasks: ['Prepare December fee challans', 'Call parents of absent students', 'Book hall for annual result day', 'Order science lab chemicals', 'Update class 9 timetable', 'Submit staff EOBI list', 'Repair water cooler, junior block', 'Print mid-term papers', 'Parent-teacher meeting invitations', 'Check van fitness certificates'] },
  'demo-company': { city: 'Lahore', leads: [
    ['Haji Rafique', 'Rafique Chicken Traders', 'Wants 3,000 live birds every week', 1800000], ['Malik Shahbaz', 'Shahbaz Poultry Wholesale', 'Egg trays, 500 per day', 900000], ['Ch. Nadeem', 'Nadeem Commission Shop', 'Broiler rate for next flock', 1200000],
    ['Mr. Arif', 'KFC franchise supplier', 'Needs fixed weekly supply', 2500000], ['Sheikh Waseem', 'Waseem Egg Mart', 'Brown eggs only', 450000], ['Mr. Zubair', 'Lahore Meat Shops', 'Dressed chicken, weekly', 700000],
    ['Rana Imran', 'Imran Feed Agency', 'Feed supply offer, better rate', 0], ['Mrs. Farzana', 'Farzana Catering', 'Wedding season orders', 350000]],
    tasks: ['Book vaccine for shed 2 (ND booster)', 'Collect payment from Rafique Traders', 'Order 200 bags starter feed', 'Fix curtain in shed 3', 'Arrange chick delivery for next flock', 'Clean and disinfect shed 1', 'Send egg rate list to buyers', 'Check generator diesel'] },
  'demo-retail': { city: 'Faisalabad', leads: [
    ['Mrs. Nasreen', 'Home delivery customer', 'Monthly grocery on credit', 35000], ['Mr. Khurram', 'Khurram Tea Stall', 'Sugar and milk packs weekly', 60000], ['Mr. Bashir', 'Bashir Karyana (small shop)', 'Wholesale rates for oil and rice', 120000],
    ['Ms. Hina', 'Office pantry, D-Ground', 'Tea, biscuits, water monthly', 45000], ['Mr. Amjad', 'Mosque committee', 'Ramzan ration bags, 200 pcs', 900000], ['Mr. Saleem', 'Hostel warden', 'Bulk flour and daal', 150000]],
    tasks: ['Order Nestle milk cartons', 'Recover udhaar from top 5 customers', 'Check expiry dates, dairy shelf', 'Count stock: rice and pulses', 'Print new shelf price labels', 'Pay FESCO bill', 'Arrange Ramzan bag packing'] },
  'demo-construction': { city: 'Lahore', leads: [
    ['Mr. Adnan Butt', 'Private client', '1 kanal house, grey structure', 32000000], ['Engr. Saad', 'Bahria Town Developers', 'Boundary wall tender', 18000000], ['Mr. Owais Malik', 'Malik Plaza', '4-storey commercial plaza', 95000000],
    ['Punjab Education Dept.', 'Govt. tender', '6 classrooms, Kasur', 42000000], ['Mrs. Rehana Asghar', 'Private client', 'Renovation, DHA Phase 4', 6500000], ['Mr. Junaid', 'Lake City', 'Villa finishing package', 22000000]],
    tasks: ['Submit IPC-5 for Gulberg Residency', 'Order 20 tons steel for DHA villa', 'Arrange slab casting labour Saturday', 'Pay Al-Madina Plumbing bill', 'Get soil test report, school block', 'Renew contractor PEC licence', 'Weekly site safety inspection', 'Quotation for Malik Plaza'] },
  'demo-manufacturing': { city: 'Gujranwala', leads: [
    ['Mr. Haris', 'Al-Fatah Wholesale, Lahore', 'Buckets and tubs, monthly order', 1500000], ['Mr. Kamal', 'Karachi Home Store', 'Chairs, 1,000 pcs trial order', 1650000], ['Mr. Shakeel', 'Quetta Crockery House', 'Full product range price list', 800000],
    ['Mr. Tanveer', 'Fruit Market Association', 'Fruit crates, 2,000 pcs', 1380000], ['Mrs. Sadia', 'Hotel chain purchasing', 'Custom colour chairs', 900000], ['Mr. Wasim', 'Export agent', 'Water jugs for Afghanistan', 2600000]],
    tasks: ['Service chiller unit', 'Order PP granules (virgin) 5 tons', 'Dispatch SO-512 to Sialkot', 'Repair mould for 20 L bucket', 'Quality check: chair batch PO-1221', 'Send price list to Karachi Home Store', 'Pay GEPCO bill'] },
  'demo-hospitality': { city: 'Murree', leads: [
    ['Mr. Usman', 'Nestle Pakistan HR', 'Corporate retreat, 15 rooms, 3 nights', 1260000], ['Mrs. Sobia', 'Wedding family', 'Mehndi dinner for 120 guests', 600000], ['Mr. Raza', 'Tour operator, Lahore', 'Weekend group packages', 950000],
    ['Ms. Areeba', 'University society', 'Study trip, 40 students', 480000], ['Mr. Farhan', 'Booking.com regular', 'Long stay discount', 160000], ['Mr. Ijaz', 'Bank regional office', 'Annual dinner, 80 persons', 320000]],
    tasks: ['Deep clean rooms 301 to 306', 'Order winter blankets (30)', 'Update Booking.com rates for December', 'Repair geyser room 205', 'New menu card printing', 'Book gas cylinders for weekend', 'Train new waiter on billing'] },
  'demo-manpower': { city: 'Islamabad', leads: [
    ['Mr. Kashif', 'Giga Mall Management', '25 guards, 24 hours', 1300000], ['Dr. Saeed', 'Maroof Hospital', 'Security + janitorial, 30 staff', 1500000], ['Mr. Bilal', 'Beaconhouse campus', '6 guards + lady searcher', 310000],
    ['Mr. Hamza', 'Telecom tower company', 'Tower site guards, 40 sites', 2100000], ['Ms. Zara', 'Embassy (residential)', 'Armed guards, 4', 260000], ['Mr. Nouman', 'Housing society', 'Gate security, 12 guards', 600000]],
    tasks: ['Police verification for 8 new guards', 'Renew weapon licences (3)', 'Deliver December invoices', 'Replace guard at Tarbela gate', 'Uniform issue to new joiners', 'Night surprise check, bank branches', 'Proposal for Giga Mall'] },
}

export function seedCrm(cid: string, staff: string[], seedN: number): Record<string, Row[]> {
  const p = P[cid]
  if (!p) return {}
  reseed(seedN)
  const { id, C } = rows(cid, `${cid}-crm`)
  const stages = ['lead', 'lead', 'contacted', 'contacted', 'quote', 'won', 'won', 'lost']
  const contacts: Row[] = [], follow: Row[] = [], tasks: Row[] = []
  const who = staff.length ? staff : ['Owner']
  p.leads.forEach(([name, company_name, need, value], k) => {
    const stage = stages[k % stages.length]
    const cId = id()
    contacts.push(C({ id: cId, name, company_name: company_name || null, phone: `03${int(0, 4)}${int(0, 9)}-${int(1000000, 9999999)}`, city: p.city, source: pick(['Walk-in', 'Phone call', 'WhatsApp', 'Facebook', 'Referral']), stage, value, owner: pick(who), need }))
    follow.push(C({ id: id(), contact_id: cId, due: dayOf(-int(5, 20)), kind: 'Call', note: 'First call, shared details', done: true }))
    if (stage !== 'won' && stage !== 'lost') follow.push(C({ id: id(), contact_id: cId, due: dayOf(int(-2, 5)), kind: pick(['Call', 'Visit', 'WhatsApp', 'Send quotation']), note: pick(['Call back about rates', 'Send revised quotation', 'Visit with samples', 'Confirm decision']), done: false }))
  })
  p.tasks.forEach((title, k) => {
    const status = k % 4 === 0 ? 'done' : k % 3 === 0 ? 'doing' : 'todo'
    tasks.push(C({ id: id(), title, assigned_to: pick(who), due: dayOf(int(-3, 7)), priority: rnd() < 0.3 ? 'high' : 'normal', status, notes: null }))
  })
  return { crm_contacts: contacts, crm_followups: follow, tasks }
}
