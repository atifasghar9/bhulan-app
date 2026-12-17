import type { AppUser, Company, Employee, EmployeeInput, Invite, Member, Membership, Role } from './types'
import { liveApi } from './liveApi'
import { demoApi } from './demoApi'
import type { Tables } from './tables'
import type { ActivityApi } from './activity'

export interface CheckResult { name: string; distance: number; check_in: string | null; check_out: string | null }

export interface CompanyInput {
  name: string
  industry?: string
  city?: string
  fullName?: string
}

/** Everything the screens need. Two versions: live (Supabase) and demo (browser storage). */
export interface PlatformCompany { company: Company; users: number; invited: number; employees: number }
export interface PlatformUser {
  user_id: string; full_name: string | null; email: string | null; role: string
  last_login?: string | null; last_seen?: string | null; city?: string | null; country?: string | null; device?: string | null
}
export interface PlatformApi {
  companies(): Promise<PlatformCompany[]>
  /** Creates the company and its owner's login (email + password chosen by Bhulan). */
  createCompany(i: { name: string; industry: string; city: string; ownerName: string; ownerEmail: string; password: string; maxUsers: number; plan: string }): Promise<string>
  update(id: string, patch: Partial<Pick<Company, 'status' | 'max_users' | 'plan' | 'name' | 'logo'>>): Promise<void>
  users(companyId: string): Promise<PlatformUser[]>
  addLogin(companyId: string, i: { fullName: string; email: string; password: string; role: Role }): Promise<void>
  setPassword(userId: string, password: string): Promise<void>
}

export interface Api {
  mode: 'live' | 'demo'
  getUser(): Promise<AppUser | null>
  onAuthChange(cb: (u: AppUser | null) => void): () => void
  signUp(email: string, password: string, fullName: string): Promise<{ needsConfirm: boolean }>
  signIn(email: string, password: string): Promise<void>
  signOut(): Promise<void>
  resetPassword(email: string): Promise<void>
  updatePassword(password: string): Promise<void>

  myCompanies(): Promise<Membership[]>
  acceptInvites(fullName?: string): Promise<number>
  createCompany(input: CompanyInput): Promise<string>
  updateCompany(id: string, patch: Partial<Company>): Promise<void>

  listMembers(companyId: string): Promise<Member[]>
  updateMemberRole(companyId: string, userId: string, role: Role): Promise<void>
  removeMember(companyId: string, userId: string): Promise<void>
  listInvites(companyId: string): Promise<Invite[]>
  createInvite(companyId: string, email: string, role: Role): Promise<void>
  deleteInvite(id: string): Promise<void>

  listEmployees(companyId: string): Promise<Employee[]>
  getEmployee(id: string): Promise<Employee | null>
  saveEmployee(companyId: string, e: EmployeeInput): Promise<Employee>
  deleteEmployee(id: string): Promise<void>

  /** Staff check-in/out by phone location. The server checks the distance. */
  staffCheck(companyId: string, lat: number, lng: number, action: 'in' | 'out'): Promise<CheckResult>

  /** The signed-in user's own staff record in this company, if HR linked it (by login or email). */
  myEmployee(companyId: string): Promise<{ id: string; full_name: string; basic_salary: number | null } | null>

  /** Generic tables for industry modules. */
  t: Tables
  /** Platform owner tools (Bhulan side). Demo only for now. */
  platform?: PlatformApi
  /** Who is active, in which module, and usage numbers (owner panel). */
  activity?: ActivityApi
}

const url = import.meta.env.VITE_SUPABASE_URL as string | undefined
const key = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined

/** True on the real site (app.bhulanerp.com); false in the stand-alone demo build. */
export const liveAvailable = !!(url && key)

// "Try the demo" on the real site: sample data in this browser only, never the database.
const DEMO_FLAG = 'bhulan-try-demo'
const AUTO_LOGIN = 'bhulan-demo-autologin'
function wantsDemo() {
  try {
    if (location.hash.startsWith('#/demo')) {
      localStorage.setItem(DEMO_FLAG, '1'); sessionStorage.setItem(AUTO_LOGIN, '1')
      history.replaceState(null, '', location.pathname + location.search + '#/')
    }
    return localStorage.getItem(DEMO_FLAG) === '1'
  } catch { return false }
}

export const api: Api = liveAvailable && !wantsDemo() ? liveApi(url!, key!) : demoApi()

if (api.mode === 'demo') {
  try { if (sessionStorage.getItem(AUTO_LOGIN)) { sessionStorage.removeItem(AUTO_LOGIN); void api.signIn('demo@bhulanerp.com', 'demo') } } catch { /* ignore */ }
}

function reloadAt(hash: string) {
  history.replaceState(null, '', location.pathname + location.search + hash)
  location.reload()
}
export function startDemo() {
  try { localStorage.setItem(DEMO_FLAG, '1'); sessionStorage.setItem(AUTO_LOGIN, '1') } catch { /* ignore */ }
  reloadAt('#/')
}
export function exitDemo() {
  try { localStorage.removeItem(DEMO_FLAG) } catch { /* ignore */ }
  reloadAt('#/login')
}
