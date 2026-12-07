import { api } from '../lib/api'

export const t = api.t

export interface Loan {
  id: string; employee_id: string; kind: 'loan' | 'advance'; amount: number; installment: number; start_month: string
  reason?: string | null; status: 'requested' | 'approved' | 'rejected' | 'closed'; requested_on: string
  decided_on?: string | null; decision_note?: string | null; paid_out_on?: string | null; paid_out_method?: string | null
}
export interface Repayment { id: string; loan_id: string; date: string; amount: number; method: string; salary_payment_id?: string | null; note?: string | null }
export interface SalaryPay {
  id: string; employee_id: string; month: string; days_worked?: number | null; basic: number; overtime_bonus: number
  loan_deduction: number; other_deduction: number; net: number; paid_on: string; method: string; flock_id?: string | null; note?: string | null
}

export const PAY_METHODS = [['cash', 'Cash'], ['bank', 'Bank transfer'], ['easypaisa', 'Easypaisa'], ['jazzcash', 'JazzCash'], ['cheque', 'Cheque']] as const
export const methodLabel = (m: string) => (m === 'payroll' ? 'Salary deduction' : PAY_METHODS.find((x) => x[0] === m)?.[1] ?? m)

export async function loadLoans(cid: string) {
  const [loans, reps] = await Promise.all([
    t.list<Loan>('staff_loans', cid, { order: 'requested_on', desc: true }),
    t.list<Repayment>('loan_repayments', cid, { order: 'date' }),
  ])
  return { loans, reps }
}

export const repaid = (l: Loan, reps: Repayment[]) => reps.filter((r) => r.loan_id === l.id).reduce((s, r) => s + Number(r.amount), 0)
export const balance = (l: Loan, reps: Repayment[]) => (l.status === 'approved' ? Math.max(0, Number(l.amount) - repaid(l, reps)) : 0)

/** What the people see: requested, rejected, running, paid off or closed. */
export function loanState(l: Loan, reps: Repayment[]): { label: string; tone: 'amber' | 'red' | 'green' | 'grey' | 'navy' } {
  if (l.status === 'requested') return { label: 'Waiting approval', tone: 'amber' }
  if (l.status === 'rejected') return { label: 'Rejected', tone: 'red' }
  if (l.status === 'closed') return { label: 'Closed', tone: 'grey' }
  return balance(l, reps) > 0 ? { label: 'Running', tone: 'navy' } : { label: 'Paid off', tone: 'green' }
}

/** Instalments due from a salary for this month: each running loan's instalment, capped at its balance. */
export function dueFor(employeeId: string, month: string, loans: Loan[], reps: Repayment[]) {
  return loans
    .filter((l) => l.employee_id === employeeId && l.status === 'approved' && l.start_month <= month)
    .sort((a, b) => a.start_month.localeCompare(b.start_month))
    .map((l) => ({ loan: l, amount: Math.min(Number(l.installment), balance(l, reps)) }))
    .filter((x) => x.amount > 0)
}

export const monthsLeft = (l: Loan, reps: Repayment[]) => Math.ceil(balance(l, reps) / Number(l.installment))
