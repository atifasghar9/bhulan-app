import { useState, type FormEvent } from 'react'
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { api } from '../lib/api'
import { errMsg, fmtDate, pkr } from '../lib/format'
import { useCompany } from '../lib/session'
import { useLoad } from '../lib/useLoad'
import { can, type Employee } from '../lib/types'
import { Alert, Badge, ConfirmButton, Empty, Field, PageHead, Spinner } from '../components/ui'
import { addMonths, monthLabel, monthStart, todayIso } from '../school/data'
import { PAY_METHODS, balance, loadLoans, loanState, methodLabel, monthsLeft, repaid, t, type Loan, type Repayment } from './loans'

type Tab = 'running' | 'requests' | 'new' | 'people' | 'history'
export const canApprove = (r: string) => r === 'owner' || r === 'admin' || r === 'hr'

export default function Loans() {
  const { company, role } = useCompany()
  const cid = company.id
  const staff = can.viewEmployees(role)
  const [params, setParams] = useSearchParams()
  const { data, error, loading, reload } = useLoad(async () => {
    const [l, emps, me] = await Promise.all([loadLoans(cid), staff ? api.listEmployees(cid) : Promise.resolve([] as Employee[]), api.myEmployee(cid)])
    return { ...l, emps, me }
  }, [cid, staff])
  if (loading && !data) return <Spinner />
  if (error) return <Alert>{error}</Alert>
  const d = data!
  if (!staff) return <MyLoans d={d} onDone={reload} />

  const requests = d.loans.filter((l) => l.status === 'requested')
  const tab = (params.get('tab') as Tab) || (requests.length && canApprove(role) ? 'requests' : 'running')
  const running = d.loans.filter((l) => balance(l, d.reps) > 0)
  const outstanding = running.reduce((s, l) => s + balance(l, d.reps), 0)
  const month = monthStart(todayIso())
  const recovered = d.reps.filter((r) => r.date >= month).reduce((s, r) => s + Number(r.amount), 0)
  const monthly = running.reduce((s, l) => s + Math.min(Number(l.installment), balance(l, d.reps)), 0)
  const name = (id: string) => d.emps.find((e) => e.id === id)?.full_name ?? 'Unknown'

  return (
    <>
      <PageHead title="Staff loans & advances" sub="Requests, approval, instalments and repayments"
        actions={<button className="btn btn-primary" onClick={() => setParams({ tab: 'new' })}>+ New loan</button>} />
      <div className="kpis">
        <div className="kpi kpi-amber"><span className="kpi-label">Outstanding</span><span className="kpi-value kpi-money">{pkr(outstanding)}</span><span className="kpi-foot">{running.length} running loans</span></div>
        <div className="kpi"><span className="kpi-label">Deducted each month</span><span className="kpi-value kpi-money">{pkr(monthly)}</span><span className="kpi-foot">From salaries</span></div>
        <div className="kpi"><span className="kpi-label">Recovered in {monthLabel(month).split(' ')[0]}</span><span className="kpi-value kpi-money pos">{pkr(recovered)}</span><span className="kpi-foot">Salary + cash</span></div>
        <div className={'kpi' + (requests.length ? ' kpi-red' : '')}><span className="kpi-label">Waiting approval</span><span className="kpi-value">{requests.length}</span><span className="kpi-foot">{pkr(requests.reduce((s, l) => s + Number(l.amount), 0))} asked</span></div>
      </div>
      <div className="tabs">
        {([['requests', `Requests (${requests.length})`], ['running', 'Running loans'], ['people', 'By employee'], ['history', 'All loans'], ['new', 'New loan']] as [Tab, string][]).map(([k, l]) => (
          <button key={k} className={tab === k ? 'on' : ''} onClick={() => setParams({ tab: k })}>{l}</button>
        ))}
      </div>
      {tab === 'requests' && (requests.length === 0 ? <section className="card"><Empty title="No requests waiting" /></section> : (
        <div className="stack">{requests.map((l) => <Decide key={l.id} l={l} d={d} name={name(l.employee_id)} onDone={reload} />)}</div>
      ))}
      {tab === 'running' && <LoanTable loans={running} d={d} name={name} empty="No running loans" />}
      {tab === 'history' && <LoanTable loans={d.loans} d={d} name={name} empty="No loans yet" />}
      {tab === 'people' && <People d={d} />}
      {tab === 'new' && <NewLoan emps={d.emps.filter((e) => e.status === 'active' || e.status === 'on_leave')} approver={canApprove(role)} onDone={() => { reload(); setParams({ tab: canApprove(role) ? 'running' : 'requests' }) }} />}
    </>
  )
}

type D = { loans: Loan[]; reps: Repayment[]; emps: Employee[]; me: { id: string; full_name: string } | null }

function LoanTable({ loans, d, name, empty }: { loans: Loan[]; d: D; name: (id: string) => string; empty: string }) {
  const nav = useNavigate()
  return (
    <section className="card table-card">
      {loans.length === 0 ? <Empty title={empty} /> : (
        <table className="table">
          <thead><tr><th>Employee</th><th>Type</th><th className="num">Amount</th><th className="num">Repaid</th><th className="num">Balance</th><th className="num">Per month</th><th>Status</th></tr></thead>
          <tbody>
            {loans.map((l) => {
              const st = loanState(l, d.reps)
              return (
                <tr key={l.id} onClick={() => nav(`/loans/${l.id}`)}>
                  <td><strong>{name(l.employee_id)}</strong><span className="muted block small">{l.reason || '-'} · {fmtDate(l.requested_on)}</span></td>
                  <td data-label="Type">{l.kind === 'advance' ? 'Advance' : 'Loan'}</td>
                  <td data-label="Amount" className="num">{pkr(l.amount)}</td>
                  <td data-label="Repaid" className="num">{pkr(repaid(l, d.reps))}</td>
                  <td data-label="Balance" className="num"><strong className={balance(l, d.reps) ? 'neg' : ''}>{pkr(balance(l, d.reps))}</strong></td>
                  <td data-label="Per month" className="num">{pkr(l.installment)}{balance(l, d.reps) > 0 && <span className="muted block small">{monthsLeft(l, d.reps)} months left</span>}</td>
                  <td data-label="Status"><Badge tone={st.tone}>{st.label}</Badge></td>
                </tr>
              )
            })}
          </tbody>
        </table>
      )}
    </section>
  )
}

function Decide({ l, d, name, onDone }: { l: Loan; d: D; name: string; onDone: () => void }) {
  const { role } = useCompany()
  const [f, setF] = useState({ amount: Number(l.amount), installment: Number(l.installment), start_month: l.start_month, note: '', paid_out_method: 'cash' })
  const [msg, setMsg] = useState('')
  const other = d.loans.filter((x) => x.employee_id === l.employee_id && x.id !== l.id && balance(x, d.reps) > 0)
  const emp = d.emps.find((e) => e.id === l.employee_id)
  async function decide(status: 'approved' | 'rejected') {
    setMsg('')
    try {
      await t.update('staff_loans', l.id, status === 'approved'
        ? { status, amount: f.amount, installment: f.installment, start_month: f.start_month, decision_note: f.note || null, decided_on: todayIso(), paid_out_on: todayIso(), paid_out_method: f.paid_out_method }
        : { status, decision_note: f.note || null, decided_on: todayIso() })
      onDone()
    } catch (er) { setMsg(errMsg(er)) }
  }
  return (
    <section className="card">
      <div className="card-head"><h2>{name} asks for {l.kind === 'advance' ? 'an advance' : 'a loan'} of {pkr(l.amount)}</h2><span className="muted">{fmtDate(l.requested_on)}</span></div>
      <p className="muted">{l.reason || 'No reason given'} · salary {pkr(emp?.basic_salary ?? 0)}{other.length ? ` · already owes ${pkr(other.reduce((s, x) => s + balance(x, d.reps), 0))}` : ''}</p>
      {msg && <Alert>{msg}</Alert>}
      {canApprove(role) ? (
        <div className="stack">
          <div className="form-grid tight">
            <Field label="Approve amount"><input type="number" min={1} value={f.amount} onChange={(e) => setF({ ...f, amount: Number(e.target.value) })} /></Field>
            <Field label="Per month" hint={f.installment ? `${Math.ceil(f.amount / f.installment)} months` : undefined}><input type="number" min={1} value={f.installment} onChange={(e) => setF({ ...f, installment: Number(e.target.value) })} /></Field>
            <Field label="Start deducting"><MonthPick value={f.start_month} onChange={(v) => setF({ ...f, start_month: v })} /></Field>
            <Field label="Paid out by"><select value={f.paid_out_method} onChange={(e) => setF({ ...f, paid_out_method: e.target.value })}>{PAY_METHODS.map(([v, x]) => <option key={v} value={v}>{x}</option>)}</select></Field>
          </div>
          <Field label="Note (optional)"><input value={f.note} onChange={(e) => setF({ ...f, note: e.target.value })} /></Field>
          <div className="row-actions">
            <button className="btn btn-danger-ghost" onClick={() => decide('rejected')}>Reject</button>
            <button className="btn btn-primary" onClick={() => decide('approved')}>Approve and pay out</button>
          </div>
        </div>
      ) : <Alert kind="info">Owner, admin or HR will approve this.</Alert>}
    </section>
  )
}

export function MonthPick({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  const base = monthStart(todayIso())
  const opts = [-2, -1, 0, 1, 2, 3].map((n) => addMonths(base, n))
  if (!opts.includes(value)) opts.unshift(value)
  return <select value={value} onChange={(e) => onChange(e.target.value)}>{opts.map((m) => <option key={m} value={m}>{monthLabel(m)}</option>)}</select>
}

function NewLoan({ emps, approver, onDone, self }: { emps: { id: string; full_name: string; basic_salary?: number | null }[]; approver: boolean; onDone: () => void; self?: boolean }) {
  const { company } = useCompany()
  const next = addMonths(monthStart(todayIso()), 1)
  const [f, setF] = useState({ employee_id: emps[0]?.id ?? '', kind: 'loan' as Loan['kind'], amount: '' as number | '', installment: '' as number | '', start_month: next, reason: '', approve: approver, method: 'cash' })
  const [msg, setMsg] = useState('')
  const emp = emps.find((e) => e.id === f.employee_id)
  const inst = f.kind === 'advance' ? Number(f.amount) : Number(f.installment)
  async function save(e: FormEvent) {
    e.preventDefault(); setMsg('')
    try {
      const ok = f.approve && approver
      await t.insert('staff_loans', company.id, [{
        employee_id: f.employee_id, kind: f.kind, amount: Number(f.amount), installment: inst || Number(f.amount), start_month: f.start_month,
        reason: f.reason || null, status: ok ? 'approved' : 'requested', requested_on: todayIso(),
        ...(ok ? { decided_on: todayIso(), paid_out_on: todayIso(), paid_out_method: f.method } : {}),
      }])
      onDone()
    } catch (er) { setMsg(errMsg(er)) }
  }
  return (
    <section className="card narrow">
      <h2>{self ? 'Ask for a loan or advance' : 'New loan or advance'}</h2>
      {msg && <Alert>{msg}</Alert>}
      <form onSubmit={save} className="stack">
        <div className="seg">
          <button type="button" className={f.kind === 'loan' ? 'on' : ''} onClick={() => setF({ ...f, kind: 'loan' })}>Loan (instalments)</button>
          <button type="button" className={f.kind === 'advance' ? 'on' : ''} onClick={() => setF({ ...f, kind: 'advance', start_month: monthStart(todayIso()) })}>Salary advance</button>
        </div>
        {!self && <Field label="Employee" hint={emp?.basic_salary ? `Salary ${pkr(emp.basic_salary)}` : undefined}><select required value={f.employee_id} onChange={(e) => setF({ ...f, employee_id: e.target.value })}>{emps.map((x) => <option key={x.id} value={x.id}>{x.full_name}</option>)}</select></Field>}
        <div className="form-grid tight">
          <Field label="Amount (PKR)"><input type="number" min={1} required value={f.amount} onChange={(e) => setF({ ...f, amount: e.target.value === '' ? '' : Number(e.target.value) })} /></Field>
          {f.kind === 'loan' && <Field label="Repay per month" hint={f.amount && f.installment ? `${Math.ceil(Number(f.amount) / Number(f.installment))} months` : undefined}><input type="number" min={1} required value={f.installment} onChange={(e) => setF({ ...f, installment: e.target.value === '' ? '' : Number(e.target.value) })} /></Field>}
          <Field label={f.kind === 'advance' ? 'Deduct from salary of' : 'First deduction'}><MonthPick value={f.start_month} onChange={(v) => setF({ ...f, start_month: v })} /></Field>
        </div>
        <Field label="Reason"><input value={f.reason} onChange={(e) => setF({ ...f, reason: e.target.value })} placeholder="e.g. Medical, wedding, school fees" /></Field>
        {approver && !self && (
          <div className="form-grid tight">
            <label className="check"><input type="checkbox" checked={f.approve} onChange={(e) => setF({ ...f, approve: e.target.checked })} /> Approve now and pay out</label>
            {f.approve && <Field label="Paid out by"><select value={f.method} onChange={(e) => setF({ ...f, method: e.target.value })}>{PAY_METHODS.map(([v, x]) => <option key={v} value={v}>{x}</option>)}</select></Field>}
          </div>
        )}
        <button className="btn btn-primary btn-block">{self || !(f.approve && approver) ? 'Send request' : 'Save loan'}</button>
      </form>
    </section>
  )
}

function People({ d }: { d: D }) {
  const rows = d.emps.map((e) => {
    const ls = d.loans.filter((l) => l.employee_id === e.id && l.status === 'approved')
    return { e, taken: ls.reduce((s, l) => s + Number(l.amount), 0), paid: ls.reduce((s, l) => s + repaid(l, d.reps), 0), bal: ls.reduce((s, l) => s + balance(l, d.reps), 0), n: ls.length }
  }).filter((r) => r.n > 0).sort((a, b) => b.bal - a.bal)
  return (
    <section className="card table-card">
      {rows.length === 0 ? <Empty title="No loans given yet" /> : (
        <table className="table">
          <thead><tr><th>Employee</th><th className="num">Loans</th><th className="num">Total taken</th><th className="num">Repaid</th><th className="num">Balance</th></tr></thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.e.id} className="no-click">
                <td><Link to={`/employees/${r.e.id}`}><strong>{r.e.full_name}</strong></Link><span className="muted block small">{r.e.designation || '-'}</span></td>
                <td data-label="Loans" className="num">{r.n}</td>
                <td data-label="Taken" className="num">{pkr(r.taken)}</td>
                <td data-label="Repaid" className="num">{pkr(r.paid)}</td>
                <td data-label="Balance" className="num"><strong className={r.bal ? 'neg' : ''}>{pkr(r.bal)}</strong></td>
              </tr>
            ))}
            <tr className="total-row"><td>Total</td><td /><td className="num">{pkr(rows.reduce((s, r) => s + r.taken, 0))}</td><td className="num">{pkr(rows.reduce((s, r) => s + r.paid, 0))}</td><td className="num">{pkr(rows.reduce((s, r) => s + r.bal, 0))}</td></tr>
          </tbody>
        </table>
      )}
    </section>
  )
}

function MyLoans({ d, onDone }: { d: D; onDone: () => void }) {
  if (!d.me) return <><PageHead title="My loans" /><Alert kind="info">Your login is not linked to a staff record yet. Ask HR to put your email on your staff record.</Alert></>
  const mine = d.loans.filter((l) => l.employee_id === d.me!.id)
  const owe = mine.reduce((s, l) => s + balance(l, d.reps), 0)
  return (
    <>
      <PageHead title="My loans & advances" sub={<>You owe <strong className={owe ? 'neg' : ''}>{pkr(owe)}</strong></>} />
      <div className="grid-2 wide-left">
        <LoanTable loans={mine} d={d} name={() => d.me!.full_name} empty="You have no loans" />
        <NewLoan emps={[d.me]} approver={false} self onDone={onDone} />
      </div>
    </>
  )
}

/** One loan: details, approval, full ledger, early or partial repayment. */
export function LoanView() {
  const { id } = useParams()
  const { company, role } = useCompany()
  const cid = company.id
  const nav = useNavigate()
  const { data, error, loading, reload } = useLoad(async () => {
    const [l, emps] = await Promise.all([loadLoans(cid), can.viewEmployees(role) ? api.listEmployees(cid) : Promise.resolve([] as Employee[])])
    return { ...l, emps, me: null }
  }, [cid])
  const [f, setF] = useState({ amount: '' as number | '', date: todayIso(), method: 'cash', note: '' })
  const [msg, setMsg] = useState<{ kind: 'ok' | 'error'; text: string } | null>(null)
  if (loading && !data) return <Spinner />
  if (error) return <Alert>{error}</Alert>
  const d = data!
  const l = d.loans.find((x) => x.id === id)
  if (!l) return <Empty title="Loan not found"><Link to="/loans">Back to loans</Link></Empty>
  const emp = d.emps.find((e) => e.id === l.employee_id)
  const reps = d.reps.filter((r) => r.loan_id === l.id)
  const bal = balance(l, d.reps)
  const st = loanState(l, d.reps)
  let run = Number(l.amount)
  const staff = can.viewEmployees(role)

  async function repay(e: FormEvent) {
    e.preventDefault(); setMsg(null)
    if (Number(f.amount) > bal) { setMsg({ kind: 'error', text: `Balance is only ${pkr(bal)}.` }); return }
    try {
      await t.insert('loan_repayments', cid, [{ loan_id: l!.id, date: f.date, amount: Number(f.amount), method: f.method, note: f.note || null }])
      setMsg({ kind: 'ok', text: Number(f.amount) === bal ? 'Loan fully paid off.' : `${pkr(Number(f.amount))} received.` }); setF({ ...f, amount: '', note: '' }); reload()
    } catch (er) { setMsg({ kind: 'error', text: errMsg(er) }) }
  }

  return (
    <>
      <div className="crumbs"><Link to="/loans">Loans</Link> / {emp?.full_name ?? 'Loan'}</div>
      <PageHead title={`${l.kind === 'advance' ? 'Advance' : 'Loan'} · ${emp?.full_name ?? ''}`} sub={<><Badge tone={st.tone}>{st.label}</Badge> {l.reason || ''}</>} />
      <div className="kpis">
        <div className="kpi"><span className="kpi-label">Amount</span><span className="kpi-value kpi-money">{pkr(l.amount)}</span><span className="kpi-foot">Given {fmtDate(l.paid_out_on)}{l.paid_out_method ? ` · ${methodLabel(l.paid_out_method)}` : ''}</span></div>
        <div className="kpi"><span className="kpi-label">Repaid</span><span className="kpi-value kpi-money pos">{pkr(repaid(l, d.reps))}</span><span className="kpi-foot">{reps.length} payments</span></div>
        <div className={'kpi' + (bal ? ' kpi-amber' : '')}><span className="kpi-label">Balance</span><span className="kpi-value kpi-money">{pkr(bal)}</span><span className="kpi-foot">{bal ? `${monthsLeft(l, d.reps)} months left` : 'Nothing left'}</span></div>
        <div className="kpi"><span className="kpi-label">Per month</span><span className="kpi-value kpi-money">{pkr(l.installment)}</span><span className="kpi-foot">From {monthLabel(l.start_month)}</span></div>
      </div>
      <div className="grid-2 wide-left">
        <section className="card table-card">
          <table className="table">
            <thead><tr><th>Date</th><th>Entry</th><th className="num">Amount</th><th className="num">Balance</th><th /></tr></thead>
            <tbody>
              <tr className="no-click"><td data-label="Date">{fmtDate(l.paid_out_on ?? l.requested_on)}</td><td data-label="Entry"><strong>{l.status === 'approved' || l.status === 'closed' ? 'Loan given' : 'Requested'}</strong></td><td data-label="Amount" className="num">{pkr(l.amount)}</td><td data-label="Balance" className="num">{pkr(l.amount)}</td><td /></tr>
              {reps.map((r) => {
                run -= Number(r.amount)
                return (
                  <tr key={r.id} className="no-click">
                    <td data-label="Date">{fmtDate(r.date)}</td>
                    <td data-label="Entry">{methodLabel(r.method)}{r.note && <span className="muted block small">{r.note}</span>}</td>
                    <td data-label="Amount" className="num pos">- {pkr(r.amount)}</td>
                    <td data-label="Balance" className="num"><strong>{pkr(Math.max(0, run))}</strong></td>
                    <td className="num">{canApprove(role) && !r.salary_payment_id && <ConfirmButton className="btn btn-sm btn-danger-ghost" label="×" confirmLabel="Delete?" onConfirm={async () => { await t.remove('loan_repayments', r.id); reload() }} />}</td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </section>
        <div className="stack">
          {staff && bal > 0 && (
            <section className="card">
              <h2>Early or part repayment</h2>
              <p className="muted small">Cash or bank money paid back outside the salary. Monthly salary deductions are added automatically by Payroll.</p>
              {msg && <Alert kind={msg.kind}>{msg.text}</Alert>}
              <form onSubmit={repay} className="stack">
                <div className="form-grid tight">
                  <Field label="Amount (PKR)"><input type="number" min={1} max={bal} required value={f.amount} onChange={(e) => setF({ ...f, amount: e.target.value === '' ? '' : Number(e.target.value) })} /></Field>
                  <Field label="Date"><input type="date" required value={f.date} onChange={(e) => setF({ ...f, date: e.target.value })} /></Field>
                  <Field label="Method"><select value={f.method} onChange={(e) => setF({ ...f, method: e.target.value })}>{PAY_METHODS.map(([v, x]) => <option key={v} value={v}>{x}</option>)}</select></Field>
                </div>
                <Field label="Note"><input value={f.note} onChange={(e) => setF({ ...f, note: e.target.value })} /></Field>
                <div className="row-actions">
                  <button type="button" className="btn btn-ghost" onClick={() => setF({ ...f, amount: bal })}>Pay all ({pkr(bal)})</button>
                  <button className="btn btn-primary">Save repayment</button>
                </div>
              </form>
            </section>
          )}
          <section className="card">
            <h2>Details</h2>
            <dl className="dl">
              <div><dt>Requested</dt><dd>{fmtDate(l.requested_on)}</dd></div>
              <div><dt>Decision</dt><dd>{l.decided_on ? `${l.status === 'rejected' ? 'Rejected' : 'Approved'} ${fmtDate(l.decided_on)}` : 'Waiting'}</dd></div>
              {l.decision_note && <div><dt>Note</dt><dd>{l.decision_note}</dd></div>}
              <div><dt>Instalment plan</dt><dd>{pkr(l.installment)} a month from {monthLabel(l.start_month)}</dd></div>
            </dl>
            {canApprove(role) && l.status === 'approved' && bal > 0 && (
              <div className="row-actions" style={{ marginTop: 10 }}>
                <ConfirmButton label="Close (write off balance)" confirmLabel="Click again to close" onConfirm={async () => { await t.update('staff_loans', l.id, { status: 'closed' }); reload() }} />
              </div>
            )}
            {canApprove(role) && (l.status !== 'approved' || reps.length === 0) && (
              <div className="row-actions" style={{ marginTop: 10 }}>
                <ConfirmButton label="Delete loan" onConfirm={async () => { await t.remove('staff_loans', l.id); nav('/loans') }} />
              </div>
            )}
          </section>
        </div>
      </div>
    </>
  )
}
