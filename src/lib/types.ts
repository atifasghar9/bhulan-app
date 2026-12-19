export type Role = 'owner' | 'admin' | 'hr' | 'manager' | 'employee'

export const ROLES: { value: Role; label: string; help: string }[] = [
  { value: 'owner', label: 'Owner', help: 'Full control of the company account' },
  { value: 'admin', label: 'Admin', help: 'Full control, except removing owners' },
  { value: 'hr', label: 'HR', help: 'Adds and edits employees and HR records' },
  { value: 'manager', label: 'Manager', help: 'Can view employee records' },
  { value: 'employee', label: 'Employee', help: 'Sees only their own record' },
]

export interface AppUser {
  id: string
  email: string
  fullName?: string
}

export interface Company {
  id: string
  name: string
  industry?: string | null
  city?: string | null
  phone?: string | null
  ntn?: string | null
  address?: string | null
  currency: string
  logo?: string | null
  geo_lat?: number | null
  geo_lng?: number | null
  geo_radius_m?: number | null
  created_at?: string
  status?: 'active' | 'suspended'
  max_users?: number | null
  plan?: string | null
}

export interface Membership {
  company: Company
  role: Role
}

export interface Member {
  company_id: string
  user_id: string
  role: Role
  full_name?: string | null
  email?: string | null
  created_at?: string
}

export interface Invite {
  id: string
  company_id: string
  email: string
  role: Role
  created_at?: string
  accepted_at?: string | null
}

export type EmploymentType = 'permanent' | 'contract' | 'daily_wage' | 'probation' | 'intern'
export type EmployeeStatus = 'active' | 'on_leave' | 'resigned' | 'terminated'

export interface Employee {
  id: string
  company_id: string
  employee_code?: string | null
  full_name: string
  father_name?: string | null
  cnic?: string | null
  cnic_expiry?: string | null
  date_of_birth?: string | null
  gender?: 'male' | 'female' | 'other' | null
  marital_status?: string | null
  phone?: string | null
  email?: string | null
  address?: string | null
  city?: string | null
  department?: string | null
  designation?: string | null
  site?: string | null
  joining_date?: string | null
  employment_type?: EmploymentType | null
  status: EmployeeStatus
  basic_salary?: number | null
  bank_name?: string | null
  bank_account?: string | null
  eobi_number?: string | null
  social_security_number?: string | null
  emergency_contact?: string | null
  notes?: string | null
  photo?: string | null
  created_at?: string
  updated_at?: string
}

export type EmployeeInput = Omit<Employee, 'id' | 'company_id' | 'created_at' | 'updated_at'> & { id?: string }

export const EMPLOYMENT_TYPES: { value: EmploymentType; label: string }[] = [
  { value: 'permanent', label: 'Permanent' },
  { value: 'contract', label: 'Contract' },
  { value: 'daily_wage', label: 'Daily wage' },
  { value: 'probation', label: 'Probation' },
  { value: 'intern', label: 'Intern' },
]

export const STATUSES: { value: EmployeeStatus; label: string }[] = [
  { value: 'active', label: 'Active' },
  { value: 'on_leave', label: 'On leave' },
  { value: 'resigned', label: 'Resigned' },
  { value: 'terminated', label: 'Terminated' },
]

export const INDUSTRIES = [
  'Poultry farming',
  'Construction',
  'Manufacturing',
  'Retail / shops',
  'Mobile money / digital shop',
  'School / education',
  'Hotel / restaurant',
  'Manpower / facilities',
  'Travel agency',
  'Other',
]

export const can = {
  manageTeam: (r: Role) => r === 'owner' || r === 'admin',
  editCompany: (r: Role) => r === 'owner' || r === 'admin',
  editEmployees: (r: Role) => r === 'owner' || r === 'admin' || r === 'hr',
  deleteEmployees: (r: Role) => r === 'owner' || r === 'admin',
  viewEmployees: (r: Role) => r !== 'employee',
}
