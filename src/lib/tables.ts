/** Generic per-company table access, used by industry modules (school, poultry, ...). */
export type Row = { id: string; company_id: string } & Record<string, unknown>
export type Val = string | number | boolean | null

export interface Query {
  eq?: Record<string, Val>
  in?: [string, string[]]
  gte?: [string, string]
  lte?: [string, string]
  order?: string
  desc?: boolean
}

export interface Tables {
  list<T = Row>(table: string, companyId: string, q?: Query): Promise<T[]>
  insert<T = Row>(table: string, companyId: string, rows: Record<string, unknown>[]): Promise<T[]>
  update<T = Row>(table: string, id: string, patch: Record<string, unknown>): Promise<T>
  remove(table: string, id: string): Promise<void>
  /** Insert or replace rows that match on the given unique columns. */
  upsert(table: string, companyId: string, rows: Record<string, unknown>[], onConflict: string[]): Promise<void>
  removeWhere(table: string, companyId: string, eq: Record<string, Val>): Promise<void>
}

/** Unique keys per table, used by the demo store to mimic database rules. */
export const UNIQUE: Record<string, string[][]> = {
  school_classes: [['name', 'section']],
  class_subjects: [['class_id', 'name']],
  students: [['admission_no']],
  student_attendance: [['student_id', 'date']],
  fee_invoices: [['student_id', 'month', 'title']],
  exam_marks: [['exam_id', 'student_id', 'subject_id']],
  staff_attendance: [['employee_id', 'date']],
  poultry_sheds: [['farm_name', 'name']],
  poultry_flocks: [['code']],
  store_items: [['name']],
  flock_daily: [['flock_id', 'date']],
  store_moves: [['daily_id']],
  salary_payments: [['employee_id', 'month']],
  con_attendance: [['worker_id', 'date']],
  shop_wallets: [['name']],
  shop_parties: [['name']],
  shop_txns: [['tid']],
  shop_day_close: [['wallet_id', 'date']],
  trv_bookings: [['ref_no']],
  trv_payments: [['receipt_no']],
}

export function matches(r: Record<string, unknown>, q?: Query): boolean {
  if (!q) return true
  if (q.eq) for (const [k, v] of Object.entries(q.eq)) if ((r[k] ?? null) !== v) return false
  if (q.in && !q.in[1].includes(r[q.in[0]] as string)) return false
  if (q.gte && !((r[q.gte[0]] as string) >= q.gte[1])) return false
  if (q.lte && !((r[q.lte[0]] as string) <= q.lte[1])) return false
  return true
}
