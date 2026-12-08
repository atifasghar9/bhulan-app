// Helpers for demo sample data. Keep this file free of imports from the app's API.
import type { Employee, EmploymentType } from '../lib/types'
import type { Row } from '../lib/tables'

let s = 7
export const reseed = (n: number) => { s = n }
export const rnd = () => ((s = (s * 16807) % 2147483647) / 2147483647)
export const pick = <T,>(a: T[]) => a[Math.floor(rnd() * a.length)]
export const int = (a: number, b: number) => a + Math.floor(rnd() * (b - a + 1))
const pad = (n: number) => String(n).padStart(2, '0')
export const iso = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
export const dayOf = (offset: number) => { const d = new Date(); d.setHours(0, 0, 0, 0); d.setDate(d.getDate() + offset); return iso(d) }
export const monthOf = (m: number) => { const d = new Date(); d.setDate(1); d.setMonth(d.getMonth() + m); return iso(d) }

export function rows(cid: string, prefix: string) {
  let k = 0
  return {
    id: () => `${prefix}-${k++}`,
    C: (r: Record<string, unknown>) => ({ company_id: cid, created_at: new Date().toISOString(), ...r }) as unknown as Row,
  }
}

/** [name, father, department, designation, salary, type?, gender?] */
export type P = [string, string, string, string, number, EmploymentType?, ('male' | 'female')?]

export function staff(cid: string, code: string, city: string, people: P[], seedN: number): Employee[] {
  reseed(seedN)
  return people.map((p, i) => {
    const n = String(i + 1).padStart(3, '0')
    return {
      id: `${cid}-emp-${n}`, company_id: cid, employee_code: `${code}-${n}`, full_name: p[0], father_name: p[1], department: p[2], designation: p[3],
      basic_salary: p[4], employment_type: p[5] ?? 'permanent', gender: p[6] ?? 'male', status: 'active', city, site: null,
      cnic: `3${int(1000, 9999)}-${int(1000000, 9999999)}-${int(1, 9)}`, cnic_expiry: dayOf(int(-20, 1400)),
      phone: `03${int(0, 4)}${int(0, 9)}-${int(1000000, 9999999)}`, joining_date: dayOf(-int(60, 1600)), date_of_birth: dayOf(-int(8000, 17000)),
      bank_name: pick(['Meezan Bank', 'HBL', 'UBL', 'Bank Alfalah', 'MCB']), bank_account: `PK${int(10, 99)}XXXX${int(10000000, 99999999)}`,
      eobi_number: `EOBI-${int(100000, 999999)}`, social_security_number: null, email: null, address: null, marital_status: null, emergency_contact: null, notes: null,
    }
  })
}

/** Two months of paid salaries for a demo company. */
export function salaries(cid: string, emps: Employee[]): Row[] {
  const { id, C } = rows(cid, `${cid}-sp`)
  const out: Row[] = []
  for (const m of [-2, -1]) {
    const month = monthOf(m)
    const [y, mo] = month.split('-').map(Number)
    for (const e of emps) {
      const basic = Number(e.basic_salary ?? 0)
      out.push(C({ id: id(), employee_id: e.id, month, days_worked: 30, basic, overtime_bonus: 0, loan_deduction: 0, other_deduction: 0, net: basic,
        paid_on: iso(new Date(y, mo, 2)), method: 'bank', flock_id: null }))
    }
  }
  return out
}
