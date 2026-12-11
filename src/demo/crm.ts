// CRM + tasks sample data for every demo company.
import type { Row } from '../lib/tables'
import { dayOf, int, pick, reseed, rnd, rows } from './kit'

type Prof = { leads: [string, string, string, number][]; tasks: string[]; city: string }
const P: Record<string, Prof> = {
  'demo-school': { city: 'Multan', leads: [],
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

// Admission inquiries for the demo school: [child, parent, class, source, stage, note]
const ADM: [string, string, string, string, string, string][] = [
  ['Hassan Asad', 'Mr. Asad Mehmood', 'Class 3', 'Referral', 'inquiry', 'Two children, Class 3 and 5. Asked about sibling discount'],
  ['Zainab Khalid', 'Mrs. Rubina Khalid', 'Prep', 'Facebook', 'inquiry', 'Wants to know about Montessori method'],
  ['Ali Fawad', 'Mr. Fawad Hussain', 'Class 1', 'Banner / flyer', 'inquiry', 'Lives near the school, wants van service'],
  ['Hoorain Tariq', 'Mrs. Amna Tariq', 'Play Group', 'WhatsApp', 'inquiry', 'Asked for fee structure on WhatsApp'],
  ['Abdullah Javed', 'Mr. Tahir Javed', 'Class 4', 'Phone call', 'visit', 'Transfer from Lahore. Coming for campus visit'],
  ['Fatima Riaz', 'Mrs. Saima Riaz', 'Nursery', 'Walk-in', 'visit', 'Visited, liked the play area'],
  ['Ayesha Naeem', 'Mr. Naeem Akhtar', 'Class 2', 'Sibling in school', 'test', 'Elder brother already in Class 5'],
  ['Muhammad Umar', 'Mr. Hamid Raza', 'Class 5', 'Referral', 'test', 'Admission test: English, Maths'],
  ['Hania Asif', 'Mrs. Kiran Asif', 'Class 1', 'Facebook', 'offered', 'Passed test. Parents deciding by Friday'],
  ['Ibrahim Saleem', 'Mr. Saleem Akhtar', 'Prep', 'Walk-in', 'offered', 'Asked to pay admission fee in two parts'],
  ['Maryam Nusrat', 'Mrs. Nusrat Bibi', 'Class 3', 'Phone call', 'enrolled', 'Joined. Fee concession 10% approved'],
  ['Usman Bilal', 'Mr. Bilal Ahmed', 'Nursery', 'Sibling in school', 'enrolled', 'Joined with sibling discount'],
  ['Eman Zafar', 'Mrs. Sana Zafar', 'Class 2', 'Referral', 'enrolled', 'Joined after campus visit'],
  ['Rayyan Shahid', 'Mr. Shahid Iqbal', 'Class 4', 'Facebook', 'enrolled', 'Transfer certificate received'],
  ['Areeba Waqar', 'Mrs. Hina Waqar', 'Class 5', 'Banner / flyer', 'not_joined', 'Chose a school closer to home'],
  ['Saad Kamran', 'Mr. Kamran Ali', 'Play Group', 'WhatsApp', 'not_joined', 'Fee too high for them'],
]
const FEE: Record<string, number> = { 'Play Group': 2500, Nursery: 2500, Prep: 2800, 'Class 1': 3200, 'Class 2': 3200, 'Class 3': 3500, 'Class 4': 3800, 'Class 5': 4000 }

function seedAdmissions(cid: string, staff: string[]): Record<string, Row[]> {
  const { id, C } = rows(cid, `${cid}-adm`)
  const admissions: Row[] = [], follow: Row[] = []
  const who = staff.length ? staff : ['Office']
  ADM.forEach(([child_name, parent_name, class_for, source, stage, notes]) => {
    const aId = id()
    const open = !['enrolled', 'not_joined'].includes(stage)
    admissions.push(C({
      id: aId, child_name, parent_name, phone: `03${int(0, 4)}${int(0, 9)}-${int(1000000, 9999999)}`, class_for, source, stage,
      prev_school: rnd() < 0.5 ? pick(['The Educators', 'Allied School', 'Govt. Primary School', 'Dar-e-Arqam', 'Home (first school)']) : null,
      test_date: stage === 'visit' || stage === 'test' ? dayOf(int(0, 6)) : stage === 'offered' ? dayOf(-int(2, 6)) : null,
      monthly_fee: FEE[class_for] ?? 3500, handled_by: pick(who), notes,
    }))
    follow.push(C({ id: id(), inquiry_id: aId, due: dayOf(-int(6, 20)), kind: 'Call', note: 'Shared fee structure and admission dates', done: true }))
    if (open) follow.push(C({ id: id(), inquiry_id: aId, due: dayOf(int(-2, 4)), kind: stage === 'inquiry' ? pick(['Call', 'WhatsApp']) : stage === 'visit' ? 'Campus visit' : stage === 'test' ? 'Admission test' : 'Fee discussion', note: stage === 'offered' ? 'Confirm if they are joining' : stage === 'test' ? 'Remind about test time and syllabus' : stage === 'visit' ? 'Show classrooms and labs' : 'Invite for campus visit', done: false }))
  })
  return { admissions, admission_followups: follow }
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
  if (cid === 'demo-school') return { ...seedAdmissions(cid, who), tasks }
  return { crm_contacts: contacts, crm_followups: follow, tasks }
}
