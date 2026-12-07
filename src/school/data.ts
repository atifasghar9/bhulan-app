import { api } from '../lib/api'

export interface SClass { id: string; company_id: string; name: string; section?: string | null; class_teacher?: string | null; monthly_fee: number; sort_order: number }
export interface Subject { id: string; class_id: string; name: string; max_marks: number; sort_order: number }
export interface Student {
  id: string; company_id: string; class_id?: string | null; admission_no?: string | null; roll_no?: string | null
  full_name: string; father_name?: string | null; father_cnic?: string | null; b_form?: string | null
  gender?: 'male' | 'female' | null; date_of_birth?: string | null; admission_date?: string | null
  guardian_phone?: string | null; address?: string | null; monthly_fee?: number | null; discount_pct: number
  status: 'active' | 'left' | 'graduated'; notes?: string | null; photo?: string | null
}
export type AttStatus = 'present' | 'absent' | 'late' | 'leave'
export interface Attendance { id: string; student_id: string; date: string; status: AttStatus }
export interface Invoice { id: string; student_id: string; month: string; title: string; amount: number; due_date?: string | null }
export interface Payment { id: string; student_id: string; amount: number; paid_on: string; method: string; receipt_no?: string | null; note?: string | null }
export interface Exam { id: string; name: string; start_date?: string | null; pass_pct: number }
export interface Mark { id: string; exam_id: string; student_id: string; subject_id: string; marks: number | null; absent: boolean }

export const t = api.t

export const className = (c?: SClass | null) => (c ? c.name + (c.section ? ` (${c.section})` : '') : 'No class')

export function sortClasses(cs: SClass[]) {
  return [...cs].sort((a, b) => a.sort_order - b.sort_order || a.name.localeCompare(b.name))
}

/** Fee a student pays per month after their discount. */
export function studentFee(s: Student, c?: SClass | null) {
  const base = s.monthly_fee ?? c?.monthly_fee ?? 0
  return Math.round(base * (1 - (s.discount_pct || 0) / 100))
}

/** Balance per student: total billed minus total paid. Positive = owes money. */
export function balances(invoices: Invoice[], payments: Payment[]) {
  const m = new Map<string, { billed: number; paid: number }>()
  const get = (id: string) => m.get(id) ?? (m.set(id, { billed: 0, paid: 0 }), m.get(id)!)
  invoices.forEach((i) => (get(i.student_id).billed += Number(i.amount)))
  payments.forEach((p) => (get(p.student_id).paid += Number(p.amount)))
  return m
}

/** Pakistani board style grading. */
export function grade(pct: number): string {
  if (pct >= 90) return 'A+'
  if (pct >= 80) return 'A'
  if (pct >= 70) return 'B'
  if (pct >= 60) return 'C'
  if (pct >= 50) return 'D'
  if (pct >= 33) return 'E'
  return 'F'
}

export interface Result { student: Student; total: number; max: number; pct: number; grade: string; pass: boolean; position: number; failed: string[] }

export function computeResults(students: Student[], subjects: Subject[], marks: Mark[], passPct: number): Result[] {
  const res = students.map((s) => {
    let total = 0, max = 0
    const failed: string[] = []
    for (const sub of subjects) {
      const mk = marks.find((m) => m.student_id === s.id && m.subject_id === sub.id)
      const v = mk?.absent ? 0 : Number(mk?.marks ?? 0)
      total += v
      max += Number(sub.max_marks)
      if (!mk || mk.absent || v < (Number(sub.max_marks) * passPct) / 100) failed.push(sub.name)
    }
    const pct = max ? (total / max) * 100 : 0
    return { student: s, total, max, pct, grade: grade(pct), pass: failed.length === 0, position: 0, failed }
  })
  const ranked = [...res].sort((a, b) => b.total - a.total)
  ranked.forEach((r, i) => (r.position = i > 0 && ranked[i - 1].total === r.total ? ranked[i - 1].position : i + 1))
  return res
}

export const pad2 = (n: number) => String(n).padStart(2, '0')
export const localIso = (d: Date) => `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`
export const todayIso = () => localIso(new Date())
export const monthStart = (iso: string) => iso.slice(0, 7) + '-01'
export function monthEnd(iso: string) {
  const [y, m] = iso.split('-').map(Number)
  return localIso(new Date(y, m, 0))
}
export function monthLabel(iso: string) {
  const [y, m] = iso.split('-').map(Number)
  return new Date(y, m - 1, 1).toLocaleDateString('en-GB', { month: 'long', year: 'numeric' })
}
export function addMonths(iso: string, n: number) {
  const [y, m] = iso.split('-').map(Number)
  return localIso(new Date(y, m - 1 + n, 1))
}

export const PAY_METHODS = [
  { value: 'cash', label: 'Cash' }, { value: 'bank', label: 'Bank deposit' }, { value: 'easypaisa', label: 'Easypaisa' },
  { value: 'jazzcash', label: 'JazzCash' }, { value: 'cheque', label: 'Cheque' },
]

export const ATT: { value: AttStatus; label: string; short: string }[] = [
  { value: 'present', label: 'Present', short: 'P' }, { value: 'absent', label: 'Absent', short: 'A' },
  { value: 'late', label: 'Late', short: 'L' }, { value: 'leave', label: 'Leave', short: 'Lv' },
]

/** Load the core school lists used on most screens. */
export async function loadCore(cid: string) {
  const [classes, students] = await Promise.all([
    t.list<SClass>('school_classes', cid),
    t.list<Student>('students', cid, { order: 'full_name' }),
  ])
  return { classes: sortClasses(classes), students }
}
