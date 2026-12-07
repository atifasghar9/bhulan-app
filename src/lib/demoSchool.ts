import type { AppUser, Company, Employee, Member } from './types'
import type { Row } from './tables'

/** Sample school for the demo: classes, students, attendance, fees, expenses, exams. */

let seed = 7
const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647)
const pick = <T,>(a: T[]) => a[Math.floor(rnd() * a.length)]
const id = (p: string, n: number) => `demo-${p}-${n}`
const pad = (n: number) => String(n).padStart(2, '0')
const localIso = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`

const CREST = 'data:image/svg+xml;utf8,' + encodeURIComponent(
  '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><path d="M50 4 90 18v30c0 24-17 40-40 48C27 88 10 72 10 48V18z" fill="#0B2033"/>' +
  '<path d="M50 12 82 23v25c0 19-13 32-32 40-19-8-32-21-32-40V23z" fill="#047567"/>' +
  '<path d="M30 60h40M50 30l18 10-18 10-18-10z" stroke="#fff" stroke-width="5" fill="#fff" stroke-linejoin="round"/>' +
  '<text x="50" y="80" font-family="Arial" font-weight="700" font-size="14" fill="#fff" text-anchor="middle">BFS</text></svg>')

export function seedSchool(user: AppUser) {
  seed = 7
  const cid = 'demo-school'
  const company: Company = {
    id: cid, name: 'Bright Future School', industry: 'School / education', city: 'Multan',
    phone: '+92 61 4500 000', ntn: '7654321-0', address: 'Bosan Road, Multan', currency: 'PKR',
    geo_lat: 30.2105, geo_lng: 71.4580, geo_radius_m: 150, logo: CREST,
  }
  const members: Member[] = [
    { company_id: cid, user_id: user.id, role: 'owner', full_name: user.fullName, email: user.email },
    { company_id: cid, user_id: 'demo-s2', role: 'manager', full_name: 'Sadia Noreen (Principal)', email: 'principal@brightfuture.edu.pk' },
  ]
  const C = (r: Record<string, unknown>) => ({ company_id: cid, ...r }) as Row

  const classDefs: [string, number][] = [
    ['Play Group', 2500], ['Nursery', 2500], ['Prep', 2800], ['Class 1', 3200],
    ['Class 2', 3200], ['Class 3', 3500], ['Class 4', 3800], ['Class 5', 4000],
  ]
  const teachers = ['Miss Hina', 'Miss Kiran', 'Miss Amna', 'Miss Saba', 'Sir Waqas', 'Miss Rabia', 'Sir Adeel', 'Miss Farah']
  const classes = classDefs.map(([name, fee], i) =>
    C({ id: id('class', i), name, section: 'A', class_teacher: teachers[i], monthly_fee: fee, sort_order: i }))

  const subjectsFor = (i: number) =>
    i < 3 ? ['English', 'Urdu', 'Maths', 'General Knowledge'] : ['English', 'Urdu', 'Maths', 'Science', 'Islamiat', 'Social Studies', 'Computer']
  const subjects: Row[] = []
  classes.forEach((c, i) => subjectsFor(i).forEach((s, j) =>
    subjects.push(C({ id: `${c.id}-sub-${j}`, class_id: c.id, name: s, max_marks: i < 3 ? 50 : 100, sort_order: j }))))

  const fathers = ['Muhammad Aslam', 'Tariq Mehmood', 'Javed Iqbal', 'Khalid Hussain', 'Rashid Ali', 'Nadeem Akhtar', 'Asif Raza', 'Saleem Ahmed', 'Imran Qureshi', 'Shahid Butt', 'Zafar Iqbal', 'Naveed Anjum']
  const today = new Date()
  const students: Row[] = []
  const used = new Set<string>()
  const firstB = ['Muhammad Ahmed', 'Ali', 'Hamza', 'Abdullah', 'Usman', 'Zain', 'Saad', 'Hassan', 'Ibrahim', 'Talha', 'Huzaifa', 'Rayyan', 'Bilal', 'Umar', 'Haris', 'Arham', 'Shayan', 'Moiz']
  const firstG = ['Fatima', 'Ayesha', 'Zainab', 'Maryam', 'Hafsa', 'Eman', 'Aleena', 'Iqra', 'Hoorain', 'Anaya', 'Areeba', 'Laiba', 'Mahnoor', 'Khadija', 'Alishba', 'Dua', 'Mishal', 'Rida']
  const last = ['Khan', 'Raza', 'Tariq', 'Farooq', 'Abbas', 'Iqbal', 'Malik', 'Javed', 'Sheikh', 'Butt', 'Qureshi', 'Aslam', 'Nadeem', 'Saleem', 'Rehman', 'Shah', 'Asif', 'Noor']
  const uniqueName = (girl: boolean) => {
    for (;;) { const nm = `${pick(girl ? firstG : firstB)} ${pick(last)}`; if (!used.has(nm)) { used.add(nm); return nm } }
  }
  let n = 0
  classes.forEach((c, ci) => {
    const count = 8 + (ci % 4)
    for (let k = 0; k < count; k++) {
      n++
      const girl = rnd() < 0.48
      const dob = new Date(today.getFullYear() - (4 + ci), Math.floor(rnd() * 12), 1 + Math.floor(rnd() * 27))
      students.push(C({
        id: id('stu', n), class_id: c.id, admission_no: `BFS-${String(1000 + n)}`, roll_no: String(k + 1),
        full_name: uniqueName(girl), father_name: pick(fathers),
        father_cnic: `36302-${String(1000000 + Math.floor(rnd() * 8999999))}-${Math.floor(rnd() * 10)}`,
        b_form: `36302-${String(1000000 + Math.floor(rnd() * 8999999))}-${Math.floor(rnd() * 10)}`,
        gender: girl ? 'female' : 'male', date_of_birth: localIso(dob),
        admission_date: localIso(new Date(today.getFullYear() - Math.floor(rnd() * 3), 2, 1 + Math.floor(rnd() * 20))),
        guardian_phone: `03${pick(['00', '01', '21', '33', '45'])}-${String(1000000 + Math.floor(rnd() * 8999999))}`,
        address: `House ${1 + Math.floor(rnd() * 400)}, ${pick(['Gulgasht Colony', 'Shah Rukn-e-Alam', 'Bosan Road', 'New Multan', 'Cantt'])}, Multan`,
        monthly_fee: null, discount_pct: rnd() < 0.15 ? pick([10, 25, 50]) : 0, status: 'active', notes: null,
      }))
    }
  })

  // Attendance for the last 12 school days (Mon to Sat).
  const attendance: Row[] = []
  const d = new Date(today)
  let days = 0
  while (days < 12) {
    if (d.getDay() !== 0) {
      const date = localIso(d)
      for (const s of students) {
        const r = rnd()
        attendance.push(C({ id: `att-${s.id}-${date}`, student_id: s.id, date, status: r < 0.86 ? 'present' : r < 0.93 ? 'absent' : r < 0.97 ? 'late' : 'leave' }))
      }
      days++
    }
    d.setDate(d.getDate() - 1)
  }

  // Fees: challans for the last 3 months, most paid, some pending.
  const invoices: Row[] = []
  const payments: Row[] = []
  let receipt = 5000
  for (let m = 2; m >= 0; m--) {
    const first = new Date(today.getFullYear(), today.getMonth() - m, 1)
    const month = localIso(first)
    const due = localIso(new Date(first.getFullYear(), first.getMonth(), 10))
    for (const s of students) {
      const cls = classes.find((c) => c.id === s.class_id)!
      const amount = Math.round((cls.monthly_fee as number) * (1 - (s.discount_pct as number) / 100))
      invoices.push(C({ id: `inv-${s.id}-${month}`, student_id: s.id, month, title: 'Tuition fee', amount, due_date: due }))
      const r = rnd()
      const pays = m > 0 ? r < 0.9 : r < 0.6
      if (pays) {
        const partial = r > 0.8 && m === 0
        payments.push(C({
          id: `pay-${s.id}-${month}`, student_id: s.id, amount: partial ? Math.round(amount / 2) : amount,
          paid_on: localIso(new Date(first.getFullYear(), first.getMonth(), Math.min(today.getDate() || 1, 3 + Math.floor(rnd() * 8)))),
          method: pick(['cash', 'cash', 'bank', 'easypaisa', 'jazzcash']), receipt_no: `R-${receipt++}`, note: null,
        }))
      }
    }
  }
  // Annual charges this month for a few classes
  const month0 = localIso(new Date(today.getFullYear(), today.getMonth(), 1))
  students.filter((_, i) => i % 9 === 0).forEach((s) =>
    invoices.push(C({ id: `inv-${s.id}-exam`, student_id: s.id, month: month0, title: 'Exam fund', amount: 1500, due_date: null })))

  // Expenses for the last 3 months
  const expenses: Row[] = []
  let e = 0
  for (let m = 2; m >= 0; m--) {
    const y = today.getFullYear(), mo = today.getMonth() - m
    const at = (day: number) => localIso(new Date(y, mo, Math.min(day, m === 0 ? Math.max(1, today.getDate()) : 28)))
    const add = (day: number, category: string, description: string, amount: number, paid_to: string, method = 'cash') =>
      expenses.push(C({ id: id('exp', e++), date: at(day), category, description, amount, paid_to, method }))
    add(1, 'Salaries', 'Teaching staff salaries', 135000, 'Staff', 'bank')
    add(1, 'Rent', 'Building rent', 45000, 'Landlord', 'bank')
    add(8, 'Utilities', 'Electricity bill (MEPCO)', 14000 + Math.floor(rnd() * 5000), 'MEPCO')
    add(9, 'Utilities', 'Sui gas and water', 6500, 'SNGPL')
    add(12, 'Generator / fuel', 'Diesel for generator', 6000 + Math.floor(rnd() * 3000), 'PSO pump')
    add(15, 'Stationery', 'Registers, chalk, markers', 7400, 'Al-Madina Book Depot')
    add(20, 'Maintenance', pick(['Fan repair', 'Plumbing work', 'Paint touch-up']), 4500 + Math.floor(rnd() * 5000), 'Local contractor')
  }

  // Exams: one finished term with marks, one upcoming.
  const termDate = localIso(new Date(today.getFullYear(), today.getMonth() - 1, 15))
  const exams: Row[] = [
    C({ id: 'demo-exam-1', name: 'First Term Exam', start_date: termDate, pass_pct: 33 }),
    C({ id: 'demo-exam-2', name: 'Annual Exam', start_date: localIso(new Date(today.getFullYear() + (today.getMonth() > 2 ? 1 : 0), 2, 10)), pass_pct: 33 }),
  ]
  const marks: Row[] = []
  for (const s of students) {
    const ability = 0.45 + rnd() * 0.5
    for (const sub of subjects.filter((x) => x.class_id === s.class_id)) {
      const max = sub.max_marks as number
      const absent = rnd() < 0.02
      const v = Math.max(0, Math.min(max, Math.round(max * (ability + (rnd() - 0.5) * 0.25))))
      marks.push(C({ id: `mk-${s.id}-${sub.id}`, exam_id: 'demo-exam-1', student_id: s.id, subject_id: sub.id, marks: absent ? null : v, absent }))
    }
  }

  const staff: [string, string, string, number][] = [
    ['Sadia Noreen', 'Administration', 'Principal', 95000],
    [user.fullName ?? 'Owner', 'Administration', 'Director', 150000], ['Hina Batool', 'Teaching', 'Teacher', 38000],
    ['Kiran Shahzadi', 'Teaching', 'Teacher', 36000], ['Waqas Ahmed', 'Teaching', 'Teacher', 40000],
    ['Rabia Khalid', 'Teaching', 'Teacher', 37000], ['Adeel Abbas', 'Teaching', 'Computer Teacher', 42000],
    ['Ghulam Fareed', 'Support', 'Chowkidar', 28000], ['Shamim Akhtar', 'Support', 'Aaya', 25000],
  ]
  const employees: Employee[] = staff.map(([full_name, department, designation, basic_salary], i) => ({
    id: id('semp', i), company_id: cid, employee_code: `BFS-T${String(i + 1).padStart(2, '0')}`, full_name, department, designation,
    basic_salary, status: 'active', employment_type: 'permanent', site: 'Main campus', city: 'Multan',
    cnic: `36302-${String(2100000 + i * 13571)}-${i}`,
    cnic_expiry: localIso(new Date(today.getFullYear(), today.getMonth(), today.getDate() + [400, 1500, 18, 900, -5, 60, 700, 250, 1200][i])),
    ...(i === 1 ? { user_id: user.id, email: user.email } : {}),
    gender: /Sadia|Hina|Kiran|Rabia|Shamim/.test(full_name) ? 'female' : 'male', phone: `0300-${6200000 + i * 1111}`,
    joining_date: localIso(new Date(today.getFullYear() - 1 - (i % 4), (i * 3) % 12, 1)),
  }))

  // Staff attendance by phone check-in for the last 6 working days (not today: try it yourself).
  const staffAtt: Row[] = []
  const sd = new Date(today); sd.setDate(sd.getDate() - 1)
  let sdays = 0
  while (sdays < 6) {
    if (sd.getDay() !== 0) {
      const date = localIso(sd)
      employees.forEach((e, i) => {
        if (i === 1) return
        const r = rnd()
        if (r < 0.06) { staffAtt.push(C({ id: `sa-${e.id}-${date}`, employee_id: e.id, date, status: 'absent', method: 'manual' })); return }
        const inAt = new Date(sd); inAt.setHours(7, 40 + Math.floor(rnd() * (r > 0.85 ? 50 : 18)), 0)
        const outAt = new Date(sd); outAt.setHours(14, Math.floor(rnd() * 40), 0)
        staffAtt.push(C({ id: `sa-${e.id}-${date}`, employee_id: e.id, date, status: inAt.getHours() * 60 + inAt.getMinutes() > 8 * 60 + 5 ? 'late' : 'present',
          check_in: inAt.toISOString(), check_out: outAt.toISOString(), in_distance_m: 10 + Math.floor(rnd() * 90), out_distance_m: 10 + Math.floor(rnd() * 90), method: 'gps' }))
      })
      sdays++
    }
    sd.setDate(sd.getDate() - 1)
  }

  return {
    company, members, employees,
    tables: {
      school_classes: classes, class_subjects: subjects, students, student_attendance: attendance,
      fee_invoices: invoices, fee_payments: payments, expenses, exams, exam_marks: marks, staff_attendance: staffAtt,
    } as Record<string, Row[]>,
  }
}
