import type { Api } from './api'
import type { AppUser, Company, Employee, Invite, Member, Membership } from './types'
import { UNIQUE, matches, type Row, type Tables } from './tables'
import { seedSchool } from './demoSchool'
import { seedRetail } from '../demo/retail'
import { seedShop } from '../demo/shop'
import { seedManufacturing } from '../demo/manufacturing'
import { seedHospitality } from '../demo/hospitality'
import { seedManpower } from '../demo/manpower'
import { seedTravel } from '../demo/travel'
import { seedCrm } from '../demo/crm'
import { seedConstruction } from '../demo/construction'
import { seedPoultry } from './demoPoultry'
import { demoActivity, resetDemoActivity } from './activity'

/**
 * Demo version: no server. Data lives in this browser only (localStorage),
 * so anyone can click through the app without an account.
 */

interface Db {
  user: AppUser | null
  companies: Company[]
  members: Member[]
  invites: Invite[]
  employees: Employee[]
  tables: Record<string, Row[]>
}

const KEY = 'bhulan-demo-v16'
const DEMO_USER: AppUser = { id: 'demo-user', email: 'demo@bhulanerp.com', fullName: 'Kamran Ahmed' }

export const uid = () =>
  (crypto.randomUUID ? crypto.randomUUID() : Math.random().toString(36).slice(2) + Date.now().toString(36))

export function isoIn(days: number): string {
  const d = new Date()
  d.setDate(d.getDate() + days)
  return d.toISOString().slice(0, 10)
}

function seed(): Db {
  const cid = 'demo-company'
  const company: Company = {
    id: cid, name: 'Al-Noor Poultry Farms', industry: 'Poultry farming', city: 'Lahore',
    phone: '+92 42 3500 0000', ntn: '1234567-8', address: 'Raiwind Road, Lahore', currency: 'PKR',
  }
  type S = [string, string, string, string, string, number, number | null, string, Employee['employment_type'], Employee['gender']]
  // name, father, department, designation, site, salary, cnic expiry (days from today), city, type, gender
  const people: S[] = [
    ['Muhammad Bilal', 'Abdul Rasheed', 'Management', 'Farm Manager', 'Raiwind Farm', 185000, 820, 'Lahore', 'permanent', 'male'],
    ['Ayesha Siddiqui', 'Tariq Siddiqui', 'Accounts', 'Accountant', 'Head Office', 120000, 12, 'Lahore', 'permanent', 'female'],
    ['Ghulam Mustafa', 'Allah Ditta', 'Production', 'Shed Supervisor', 'Raiwind Farm', 65000, -9, 'Kasur', 'permanent', 'male'],
    ['Imran Khan Niazi', 'Ikramullah', 'Production', 'Shed Supervisor', 'Pattoki Farm', 62000, 47, 'Pattoki', 'permanent', 'male'],
    ['Shazia Parveen', 'Muhammad Akram', 'HR & Admin', 'HR Officer', 'Head Office', 90000, 400, 'Lahore', 'permanent', 'female'],
    ['Rana Asif', 'Rana Ghulam', 'Production', 'Feed Mixer Operator', 'Raiwind Farm', 42000, 5, 'Kasur', 'contract', 'male'],
    ['Naveed Ahmed', 'Bashir Ahmed', 'Veterinary', 'Veterinary Doctor', 'Pattoki Farm', 150000, 1500, 'Okara', 'permanent', 'male'],
    ['Zahid Hussain', 'Manzoor Hussain', 'Production', 'Farm Worker', 'Raiwind Farm', 37000, 70, 'Kasur', 'daily_wage', 'male'],
    ['Sajid Ali', 'Liaquat Ali', 'Production', 'Farm Worker', 'Pattoki Farm', 37000, -40, 'Pattoki', 'daily_wage', 'male'],
    ['Usman Ghani', 'Abdul Ghani', 'Sales', 'Sales Officer', 'Head Office', 80000, 960, 'Lahore', 'permanent', 'male'],
    ['Farhan Javed', 'Javed Iqbal', 'Logistics', 'Driver', 'Raiwind Farm', 45000, 25, 'Lahore', 'contract', 'male'],
    ['Nadia Bibi', 'Ghulam Rasool', 'Production', 'Egg Grading Staff', 'Pattoki Farm', 37000, null, 'Pattoki', 'probation', 'female'],
    ['Kashif Mehmood', 'Mehmood Akhtar', 'Security', 'Security Guard', 'Raiwind Farm', 38000, 210, 'Kasur', 'contract', 'male'],
    ['Hira Fatima', 'Fazal Karim', 'Accounts', 'Junior Accountant', 'Head Office', 70000, 640, 'Lahore', 'permanent', 'female'],
  ]
  const employees: Employee[] = people.map((p, i) => {
    const n = String(i + 1).padStart(3, '0')
    const cnicBase = `35${(201 + i * 7) % 1000}`.padEnd(5, '0').slice(0, 5)
    return {
      id: `demo-emp-${n}`, company_id: cid, employee_code: `ANP-${n}`,
      full_name: p[0], father_name: p[1], department: p[2], designation: p[3], site: p[4],
      basic_salary: p[5], cnic: `${cnicBase}-${String(4519870 + i * 1371).slice(0, 7)}-${(i * 3 + 1) % 10}`,
      cnic_expiry: p[6] == null ? null : isoIn(p[6]), city: p[7], employment_type: p[8], gender: p[9],
      phone: `0300-${String(4100000 + i * 23117).slice(0, 7)}`,
      joining_date: isoIn(-(120 + i * 97)), date_of_birth: isoIn(-(365 * (24 + (i % 15)) + i * 11)),
      status: i === 7 ? 'on_leave' : 'active', bank_name: i % 3 === 0 ? 'Meezan Bank' : i % 3 === 1 ? 'HBL' : 'Bank Alfalah',
      bank_account: `PK${String(36 + i)}MEZN000${String(1234567890 + i * 1111).slice(0, 10)}`,
      eobi_number: p[8] === 'daily_wage' ? null : `EOBI-${String(780000 + i * 431)}`,
      social_security_number: p[5] <= 60000 ? `PESSI-${String(551000 + i * 97)}` : null,
      email: null, address: null, marital_status: null, emergency_contact: null, notes: null,
    }
  })
  const school = seedSchool(DEMO_USER)
  const extra = [seedRetail(), seedConstruction(), seedManufacturing(), seedHospitality(), seedManpower(), seedTravel(), seedShop()]
  const owner = (c: Company) => ({ company_id: c.id, user_id: DEMO_USER.id, role: 'owner' as const, full_name: DEMO_USER.fullName, email: DEMO_USER.email })
  return {
    user: null,
    companies: [school.company, company, ...extra.map((x) => x.company)].map((c, i) => ({
      status: 'active' as const, max_users: [10, 5, 5, 15, 10, 8, 10][i] ?? 5, plan: ['Business', 'Starter', 'Starter', 'Pro', 'Business', 'Business', 'Business'][i] ?? 'Starter', created_at: isoIn(-(200 - i * 25)), ...c,
    })),
    members: [
      ...school.members,
      ...extra.map((x) => owner(x.company)),
      { company_id: cid, user_id: DEMO_USER.id, role: 'owner', full_name: DEMO_USER.fullName, email: DEMO_USER.email },
      { company_id: cid, user_id: 'demo-u2', role: 'hr', full_name: 'Shazia Parveen', email: 'shazia@alnoorfarms.pk' },
      { company_id: cid, user_id: 'demo-u3', role: 'manager', full_name: 'Muhammad Bilal', email: 'bilal@alnoorfarms.pk' },
    ],
    invites: [{ id: uid(), company_id: cid, email: 'usman@alnoorfarms.pk', role: 'employee', created_at: new Date().toISOString() }],
    employees: [...school.employees, ...employees, ...extra.flatMap((x) => x.employees)],
    tables: [school.company, company, ...extra.map((x) => x.company)].reduce(
      (acc, c, i) => mergeTables(acc, seedCrm(c.id, [...school.employees, ...employees, ...extra.flatMap((x) => x.employees)].filter((e) => e.company_id === c.id).slice(0, 5).map((e) => e.full_name), 300 + i)),
      extra.reduce((acc, x) => mergeTables(acc, x.tables), mergeTables(school.tables, seedPoultry(cid, employees))),
    ),
  }
}

function load(): Db {
  // Drop sample data saved by older versions of the demo, so the browser does not keep two copies.
  try { for (const k of Object.keys(localStorage)) if (/^bhulan-demo-v\d+$/.test(k) && k !== KEY) localStorage.removeItem(k) } catch { /* ignore */ }
  try {
    const raw = localStorage.getItem(KEY)
    if (raw) return JSON.parse(raw) as Db
  } catch { /* ignore */ }
  const db = seed()
  save(db)
  return db
}

function save(db: Db) {
  try { localStorage.setItem(KEY, JSON.stringify(db)) } catch { /* storage full or blocked */ }
}

const wait = () => new Promise((r) => setTimeout(r, 120))

function mergeTables(a: Record<string, Row[]>, b: Record<string, Row[]>) {
  const out = { ...a }
  for (const [k, v] of Object.entries(b)) out[k] = [...(out[k] ?? []), ...v]
  return out
}

export function resetDemo() {
  try { localStorage.removeItem(KEY) } catch { /* ignore */ }
  resetDemoActivity()
}

export function demoApi(): Api {
  let db = load()
  const listeners = new Set<(u: AppUser | null) => void>()
  const commit = () => save(db)
  const emit = () => listeners.forEach((l) => l(db.user))
  const myRole = (cid: string) => db.members.find((m) => m.company_id === cid && m.user_id === db.user?.id)?.role

  return {
    mode: 'demo',
    async getUser() { return db.user },
    onAuthChange(cb) { listeners.add(cb); return () => listeners.delete(cb) },
    async signUp(email, _password, fullName) {
      await wait()
      db.user = { id: DEMO_USER.id, email, fullName }
      commit(); emit()
      return { needsConfirm: false }
    },
    async signIn(email) {
      await wait()
      db = load()
      db.user = { ...DEMO_USER, email: email || DEMO_USER.email }
      commit(); emit()
    },
    async signOut() { db.user = null; commit(); emit() },
    async resetPassword() { await wait() },
    async updatePassword() { await wait() },

    async myCompanies() {
      const u = db.user
      if (!u) return []
      return db.members
        .filter((m) => m.user_id === u.id)
        .map((m) => ({ role: m.role, company: db.companies.find((c) => c.id === m.company_id)! }))
        .filter((m): m is Membership => !!m.company)
    },
    async acceptInvites() { return 0 },
    async createCompany(i) {
      await wait()
      const id = uid()
      db.companies.push({ id, name: i.name, industry: i.industry, city: i.city, currency: 'PKR' })
      db.members.push({ company_id: id, user_id: db.user!.id, role: 'owner', full_name: i.fullName, email: db.user!.email })
      commit()
      return id
    },
    async updateCompany(id, patch) {
      await wait()
      db.companies = db.companies.map((c) => (c.id === id ? { ...c, ...patch, id } : c))
      commit()
    },

    async listMembers(cid) { return db.members.filter((m) => m.company_id === cid) },
    async updateMemberRole(cid, userId, role) {
      await wait()
      const me = myRole(cid)
      const target = db.members.find((m) => m.company_id === cid && m.user_id === userId)
      if (!target || userId === db.user?.id || (me !== 'owner' && (target.role === 'owner' || role === 'owner')))
        throw new Error('You are not allowed to change this person’s role.')
      target.role = role
      commit()
    },
    async removeMember(cid, userId) {
      await wait()
      if (userId === db.user?.id) throw new Error('You cannot remove yourself.')
      db.members = db.members.filter((m) => !(m.company_id === cid && m.user_id === userId))
      commit()
    },
    async listInvites(cid) { return db.invites.filter((i) => i.company_id === cid && !i.accepted_at) },
    async createInvite(cid, email, role) {
      await wait()
      const co = db.companies.find((c) => c.id === cid)
      const used = db.members.filter((m) => m.company_id === cid).length + db.invites.filter((i) => i.company_id === cid && !i.accepted_at).length
      if (co?.max_users && used >= co.max_users) throw new Error(`User limit reached: this company's plan allows ${co.max_users} users. Ask Bhulan to raise the limit.`)
      const e = email.trim().toLowerCase()
      if (db.invites.some((i) => i.company_id === cid && i.email === e)) throw new Error('This email is already invited.')
      db.invites.push({ id: uid(), company_id: cid, email: e, role, created_at: new Date().toISOString() })
      commit()
    },
    async deleteInvite(id) { db.invites = db.invites.filter((i) => i.id !== id); commit() },

    async listEmployees(cid) {
      return db.employees.filter((e) => e.company_id === cid).sort((a, b) => a.full_name.localeCompare(b.full_name))
    },
    async getEmployee(id) { return db.employees.find((e) => e.id === id) ?? null },
    async saveEmployee(cid, input) {
      await wait()
      const clash = (k: 'cnic' | 'employee_code') =>
        input[k] && db.employees.some((e) => e.company_id === cid && e.id !== input.id && e[k] === input[k])
      if (clash('cnic')) throw new Error('Another employee already has this CNIC.')
      if (clash('employee_code')) throw new Error('Another employee already has this employee code.')
      const now = new Date().toISOString()
      const cleaned = Object.fromEntries(Object.entries(input).map(([k, v]) => [k, v === '' ? null : v])) as typeof input
      if (input.id) {
        const i = db.employees.findIndex((e) => e.id === input.id)
        db.employees[i] = { ...db.employees[i], ...cleaned, id: input.id, company_id: cid, updated_at: now }
        commit()
        return db.employees[i]
      }
      const e: Employee = { ...cleaned, id: uid(), company_id: cid, created_at: now, updated_at: now }
      db.employees.push(e)
      commit()
      return e
    },
    async deleteEmployee(id) { db.employees = db.employees.filter((e) => e.id !== id); commit() },

    async staffCheck(cid, lat, lng, action) {
      await wait()
      const c = db.companies.find((x) => x.id === cid)
      if (!c?.geo_lat || c.geo_lng == null) throw new Error('Your admin has not set the workplace location yet')
      const emp = db.employees.find((e) => e.company_id === cid && (e as Employee & { user_id?: string }).user_id === db.user?.id)
        ?? db.employees.find((e) => e.company_id === cid && e.email?.toLowerCase() === db.user?.email.toLowerCase())
      if (!emp) throw new Error('No staff record is linked to your login. Ask HR to put your email on your staff record.')
      const dist = Math.round(distanceM(c.geo_lat, c.geo_lng, lat, lng))
      const radius = c.geo_radius_m ?? 150
      if (dist > radius) throw new Error(`You are ${dist} m away from the workplace. Check-in works within ${radius} m.`)
      const now = new Date()
      const today = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`
      const list = (db.tables.staff_attendance ??= [])
      let rec = list.find((r) => r.employee_id === emp.id && r.date === today)
      if (action === 'in') {
        if (!rec) { rec = { id: uid(), company_id: cid, employee_id: emp.id, date: today, status: 'present', method: 'gps' } as Row; list.push(rec) }
        rec.check_in ??= now.toISOString(); rec.in_distance_m ??= dist
      } else {
        if (!rec?.check_in) throw new Error('Check in first')
        rec.check_out = now.toISOString(); rec.out_distance_m = dist
      }
      commit()
      return { name: emp.full_name, distance: dist, check_in: (rec.check_in as string) ?? null, check_out: (rec.check_out as string) ?? null }
    },

    async myEmployee(cid) {
      const emp = db.employees.find((e) => e.company_id === cid && (e as Employee & { user_id?: string }).user_id === db.user?.id)
        ?? db.employees.find((e) => e.company_id === cid && e.email?.toLowerCase() === db.user?.email.toLowerCase())
      return emp ? { id: emp.id, full_name: emp.full_name, basic_salary: emp.basic_salary ?? null } : null
    },

    t: demoTables(() => db, commit),

    activity: demoActivity(() => db.companies, () => db.user?.id),

    platform: {
      async companies() {
        return db.companies.map((company) => ({
          company,
          users: db.members.filter((m) => m.company_id === company.id).length,
          invited: db.invites.filter((i) => i.company_id === company.id && !i.accepted_at).length,
          employees: db.employees.filter((e) => e.company_id === company.id).length,
        }))
      },
      async createCompany(i) {
        await wait()
        if (!i.name.trim()) throw new Error('Company name is required.')
        const id = uid()
        db.companies.push({ id, name: i.name.trim(), industry: i.industry, city: i.city || null, currency: 'PKR', status: 'active', max_users: i.maxUsers, plan: i.plan, created_at: new Date().toISOString() })
        // The platform owner can open every client company; the client's owner gets a login invite.
        db.members.push({ company_id: id, user_id: db.user!.id, role: 'owner', full_name: db.user!.fullName, email: db.user!.email })
        if (i.ownerEmail.trim()) db.members.push({ company_id: id, user_id: uid(), role: 'owner', full_name: i.ownerName.trim() || null, email: i.ownerEmail.trim().toLowerCase() })
        commit()
        return id
      },
      async users(cid) {
        return db.members.filter((m) => m.company_id === cid).map((m, i) => {
          const t = (mins: number) => new Date(Date.now() - mins * 60_000).toISOString()
          return { user_id: m.user_id, full_name: m.full_name ?? null, email: m.email ?? null, role: m.role,
            last_login: t(90 + i * 600), last_seen: t(3 + i * 300), city: i % 2 ? 'Lahore' : 'Multan', country: 'Pakistan', device: i % 2 ? 'Windows PC, Chrome' : 'Android (app)' }
        })
      },
      async addLogin(cid, i) {
        await wait()
        const email = i.email.trim().toLowerCase()
        if (db.members.some((m) => m.company_id === cid && m.email === email)) throw new Error(`${email} already has a login here.`)
        db.members.push({ company_id: cid, user_id: uid(), role: i.role, full_name: i.fullName.trim() || null, email })
        commit()
      },
      async setPassword() { await wait() },
      async update(id, patch) {
        await wait()
        db.companies = db.companies.map((c) => (c.id === id ? { ...c, ...patch } : c))
        commit()
      },
    },
  }
}

function demoTables(get: () => Db, commit: () => void): Tables {
  const tbl = (name: string) => (get().tables[name] ??= [])
  const sameKey = (a: Record<string, unknown>, b: Record<string, unknown>, keys: string[]) =>
    keys.every((k) => (a[k] ?? null) === (b[k] ?? null))
  const clash = (name: string, r: Record<string, unknown>) =>
    (UNIQUE[name] ?? []).some((keys) =>
      keys.every((k) => r[k] != null && r[k] !== '') &&
      tbl(name).some((x) => x.id !== r.id && x.company_id === r.company_id && sameKey(x, r, keys)))
  const clean = (r: Record<string, unknown>) => Object.fromEntries(Object.entries(r).map(([k, v]) => [k, v === '' ? null : v]))

  return {
    async list<T>(name: string, cid: string, q = {} as Parameters<Tables['list']>[2]) {
      const rows = tbl(name).filter((r) => r.company_id === cid && matches(r, q))
      if (q?.order) {
        const k = q.order, dir = q.desc ? -1 : 1
        rows.sort((a, b) => (String(a[k] ?? '') < String(b[k] ?? '') ? -dir : String(a[k] ?? '') > String(b[k] ?? '') ? dir : 0))
      }
      return rows.map((r) => ({ ...r })) as T[]
    },
    async insert<T>(name: string, cid: string, rows: Record<string, unknown>[]) {
      await wait()
      const now = new Date().toISOString()
      const made = rows.map((r) => ({ ...clean(r), id: uid(), company_id: cid, created_at: now }) as Row)
      for (const r of made) if (clash(name, r)) throw new Error('This record already exists (duplicate number or name).')
      tbl(name).push(...made)
      commit()
      return made as T[]
    },
    async update<T>(name: string, id: string, patch: Record<string, unknown>) {
      await wait()
      const list = tbl(name)
      const i = list.findIndex((r) => r.id === id)
      if (i < 0) throw new Error('Record not found')
      const next = { ...list[i], ...clean(patch), id, company_id: list[i].company_id } as Row
      if (clash(name, next)) throw new Error('This record already exists (duplicate number or name).')
      list[i] = next
      commit()
      return next as T
    },
    async remove(name, id) {
      get().tables[name] = tbl(name).filter((r) => r.id !== id)
      cascade(get(), name, [id])
      commit()
    },
    async upsert(name, cid, rows, onConflict) {
      await wait()
      const list = tbl(name)
      for (const raw of rows) {
        const r = { ...clean(raw), company_id: cid }
        const hit = list.find((x) => x.company_id === cid && sameKey(x, r, onConflict))
        if (hit) Object.assign(hit, r, { id: hit.id })
        else list.push({ ...r, id: uid() } as Row)
      }
      commit()
    },
    async removeWhere(name, cid, eq) {
      get().tables[name] = tbl(name).filter((r) => !(r.company_id === cid && matches(r, { eq })))
      commit()
    },
  }
}

export function distanceM(lat1: number, lng1: number, lat2: number, lng2: number) {
  const r = (d: number) => (d * Math.PI) / 180
  const a = Math.sin(r(lat2 - lat1) / 2) ** 2 + Math.cos(r(lat1)) * Math.cos(r(lat2)) * Math.sin(r(lng2 - lng1) / 2) ** 2
  return 2 * 6371000 * Math.asin(Math.sqrt(a))
}

/** Mimic the database's "on delete cascade" rules for the demo. */
function cascade(db: Db, table: string, ids: string[]) {
  const drop = (t: string, col: string) => {
    const gone = (db.tables[t] ?? []).filter((r) => ids.includes(r[col] as string)).map((r) => r.id)
    db.tables[t] = (db.tables[t] ?? []).filter((r) => !ids.includes(r[col] as string))
    if (gone.length) cascade(db, t, gone)
  }
  if (table === 'school_classes') {
    drop('class_subjects', 'class_id')
    for (const s of db.tables.students ?? []) if (ids.includes(s.class_id as string)) s.class_id = null
  }
  if (table === 'students') ['student_attendance', 'fee_invoices', 'fee_payments', 'exam_marks'].forEach((t) => drop(t, 'student_id'))
  if (table === 'exams') drop('exam_marks', 'exam_id')
  if (table === 'employees') ['staff_attendance', 'salary_payments', 'staff_loans'].forEach((t) => drop(t, 'employee_id'))
  if (table === 'poultry_flocks') ['flock_daily', 'flock_health'].forEach((t) => drop(t, 'flock_id'))
  if (table === 'flock_daily') drop('store_moves', 'daily_id')
  if (table === 'store_items') drop('store_moves', 'item_id')
  if (table === 'class_subjects') drop('exam_marks', 'subject_id')
  if (table === 'staff_loans') drop('loan_repayments', 'loan_id')
  if (table === 'salary_payments') drop('loan_repayments', 'salary_payment_id')
}
