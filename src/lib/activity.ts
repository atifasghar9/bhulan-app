// Who is using the app, in which module, and when. Shown to the platform owner in the owner panel.
import { useEffect, useRef } from 'react'

export interface ActivityEvent {
  at: string // ISO time
  company_id: string
  company_name?: string | null
  user_id: string
  user_name: string | null
  module: string
  kind: 'login' | 'view'
}

export interface Presence {
  user_id: string
  company_id: string
  company_name?: string | null
  user_name: string | null
  module: string
  last_seen: string
}

export interface ActivityApi {
  /** Records a sign-in or opening a module. Never throws: tracking must not break the app. */
  log(e: { company_id: string; user_name: string | null; module: string; kind: 'login' | 'view' }): Promise<void>
  /** "I'm still here, in this module." Sent every minute while the app is open on screen. */
  ping(e: { company_id: string; user_name: string | null; module: string }): Promise<void>
  /** Everything since `days` ago, for the owner panel. Platform owner only. */
  report(days: number): Promise<{ events: ActivityEvent[]; presence: Presence[] }>
  /** Is the signed-in user the Bhulan platform owner? */
  isAdmin(): Promise<boolean>
}

/** Minutes since an ISO time. */
export const minsAgo = (iso: string) => Math.max(0, Math.round((Date.now() - new Date(iso).getTime()) / 60000))
export const ONLINE_MINS = 5

const dayStart = (daysAgo: number) => { const d = new Date(); d.setHours(0, 0, 0, 0); d.setDate(d.getDate() - daysAgo); return d }

/** Logs a sign-in once per browser session, a view whenever the module changes, and a ping every minute. */
export function useActivityTracker(a: ActivityApi | undefined, companyId: string, userId: string, userName: string | null, module: string) {
  const last = useRef('')
  useEffect(() => {
    if (!a) return
    const key = `bhulan-login-logged:${userId}:${companyId}`
    try {
      if (!sessionStorage.getItem(key)) { sessionStorage.setItem(key, '1'); void a.log({ company_id: companyId, user_name: userName, module, kind: 'login' }) }
    } catch { /* ignore */ }
    const here = `${companyId}|${module}`
    if (last.current !== here) { last.current = here; void a.log({ company_id: companyId, user_name: userName, module, kind: 'view' }) }
    void a.ping({ company_id: companyId, user_name: userName, module })
    const t = setInterval(() => { if (document.visibilityState === 'visible') void a.ping({ company_id: companyId, user_name: userName, module }) }, 60_000)
    return () => clearInterval(t)
  }, [a, companyId, userId, userName, module])
}

// ---------- Demo: activity kept in this browser, plus made-up sample users so the screen is not empty ----------

const KEY = 'bhulan-demo-activity-v1'
interface Store { events: ActivityEvent[]; presence: Presence[] }

function seed(companies: { id: string; name: string; industry?: string | null }[]): Store {
  // Fictional users per company (two to four each), with modules that fit the industry.
  const byIndustry: Record<string, string[]> = {
    'Poultry farming': ['Daily entry', 'Daily entry', 'Flocks & sheds', 'Vaccines & medicine', 'Feed & medicine store', 'Sales & receivables', 'Workers (HR)'],
    'School / education': ['Students', 'Attendance', 'Attendance', 'Fees', 'Exams & results', 'Classes & subjects', 'Staff (HR)'],
    'Retail / shops': ['Point of sale', 'Point of sale', 'Products & stock', 'Bills', 'Udhaar (credit)', 'Daily cash closing'],
    Construction: ['Projects & sites', 'Labour attendance', 'Labour attendance', 'Materials in / out', 'Subcontractors', 'Client bills (IPC)', 'Site expenses'],
    Manufacturing: ['Production board', 'Production orders', 'Raw materials', 'Finished goods', 'Sales orders', 'Machines'],
    'Hotel / restaurant': ['Room board', 'Room board', 'Bookings', 'Restaurant bill', 'Restaurant bills', 'Menu'],
    'Travel agency': ['Bookings & tickets', 'Bookings & tickets', 'Customers', 'Payments received', 'Visa tracking', 'Suppliers'],
    'Manpower / security': ['Deployment & billing', 'Guards & workers', 'Sites / posts', 'Client invoices'],
  }
  const general = ['Dashboard', 'Employees', 'Staff attendance', 'Customers (CRM)', 'Tasks', 'Expenses', 'Payroll', 'Loans & advances']
  const names = ['Ali Raza', 'Sana Tariq', 'Bilal Ahmed', 'Hina Akhtar', 'Usman Farooq', 'Maryam Javed', 'Adeel Shah', 'Rabia Noor', 'Faisal Iqbal', 'Zainab Ali', 'Hamza Qureshi', 'Amna Sheikh', 'Waqas Butt', 'Nida Khan', 'Saad Malik', 'Iqra Yousaf', 'Tahir Mehmood', 'Sadia Rehman', 'Junaid Anwar', 'Kiran Aslam']
  let seedN = 7
  const rnd = () => { seedN = (seedN * 16807) % 2147483647; return seedN / 2147483647 }
  const pick = <T,>(xs: T[]) => xs[Math.floor(rnd() * xs.length)]
  const events: ActivityEvent[] = []
  const presence: Presence[] = []
  let ni = 0
  companies.forEach((c, ci) => {
    const own = byIndustry[c.industry ?? ''] ?? []
    const mods = [...own, ...own, ...general] // industry screens are used most
    const users = 2 + (ci % 3)
    for (let u = 0; u < users; u++) {
      const user_id = `demo-act-${c.id}-${u}`, user_name = names[ni++ % names.length]
      const busy = 0.35 + rnd() * 0.6 // how many days a week this person works in the app
      let lastAt = '', lastMod = ''
      for (let d = 29; d >= 0; d--) {
        if (rnd() > busy) continue
        const day = dayStart(d)
        const start = 9 + Math.floor(rnd() * 3)
        const t = new Date(day.getTime() + start * 3600_000 + Math.floor(rnd() * 60) * 60_000)
        if (t.getTime() > Date.now()) continue
        events.push({ at: t.toISOString(), company_id: c.id, company_name: c.name, user_id, user_name, module: 'Dashboard', kind: 'login' })
        const views = 2 + Math.floor(rnd() * 7)
        for (let v = 0; v < views; v++) {
          const at = new Date(t.getTime() + v * (5 + Math.floor(rnd() * 25)) * 60_000)
          if (at.getTime() > Date.now()) break
          lastMod = pick(mods); lastAt = at.toISOString()
          events.push({ at: lastAt, company_id: c.id, company_name: c.name, user_id, user_name, module: lastMod, kind: 'view' })
        }
      }
      if (lastAt) presence.push({ user_id, company_id: c.id, company_name: c.name, user_name, module: lastMod, last_seen: lastAt })
    }
  })
  // A few people working right now, so "Online now" shows something.
  presence.slice(0, 4).forEach((p, i) => {
    p.last_seen = new Date(Date.now() - (i + 1) * 60_000).toISOString()
    events.push({ at: p.last_seen, company_id: p.company_id, company_name: p.company_name, user_id: p.user_id, user_name: p.user_name, module: p.module, kind: 'view' })
  })
  // And one who stepped away a little while ago.
  if (presence[4]) presence[4].last_seen = new Date(Date.now() - 22 * 60_000).toISOString()
  events.sort((a, b) => a.at.localeCompare(b.at))
  return { events, presence }
}

export function demoActivity(getCompanies: () => { id: string; name: string; industry?: string | null }[], getUserId: () => string | undefined): ActivityApi {
  let store: Store | null = null
  const load = (): Store => {
    if (store) return store
    try { const raw = localStorage.getItem(KEY); if (raw) return (store = JSON.parse(raw) as Store) } catch { /* ignore */ }
    store = seed(getCompanies()); save(); return store
  }
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify(store)) } catch { /* full: drop it */ } }
  const nameOf = (cid: string) => getCompanies().find((c) => c.id === cid)?.name ?? null
  return {
    async log(e) {
      const uid = getUserId(); if (!uid) return
      const s = load()
      s.events.push({ ...e, at: new Date().toISOString(), user_id: uid, company_name: nameOf(e.company_id) })
      if (s.events.length > 5000) s.events = s.events.slice(-4000)
      save()
    },
    async ping(e) {
      const uid = getUserId(); if (!uid) return
      const s = load()
      const row: Presence = { ...e, user_id: uid, company_name: nameOf(e.company_id), last_seen: new Date().toISOString() }
      s.presence = [...s.presence.filter((p) => !(p.user_id === uid && p.company_id === e.company_id)), row]
      save()
    },
    async report(days) {
      const s = load()
      const from = new Date(Date.now() - days * 86400_000).toISOString()
      return { events: s.events.filter((e) => e.at >= from), presence: s.presence }
    },
    async isAdmin() { return true },
  }
}

export function resetDemoActivity() { try { localStorage.removeItem(KEY) } catch { /* ignore */ } }
