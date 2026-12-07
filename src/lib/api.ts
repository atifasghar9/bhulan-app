import type { AppUser, Company, Employee, EmployeeInput, Invite, Member, Membership, Role } from './types'
import { liveApi } from './liveApi'
import { demoApi } from './demoApi'
import type { Tables } from './tables'

export interface CheckResult { name: string; distance: number; check_in: string | null; check_out: string | null }

export interface CompanyInput {
  name: string
  industry?: string
  city?: string
  fullName?: string
}

/** Everything the screens need. Two versions: live (Supabase) and demo (browser storage). */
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
}

const url = import.meta.env.VITE_SUPABASE_URL as string | undefined
const key = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined

export const api: Api = url && key ? liveApi(url, key) : demoApi()
