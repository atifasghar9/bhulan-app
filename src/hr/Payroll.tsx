import { useMemo, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { api } from '../lib/api'
import { errMsg, fmtDate, pkr } from '../lib/format'
import { useCompany } from '../lib/session'
import { useLoad } from '../lib/useLoad'
import type { Employee } from '../lib/types'
import { Alert, Badge, ConfirmButton, Empty, PageHead, Spinner } from '../components/ui'
import { addMonths, monthEnd, monthLabel, monthStart, todayIso } from '../school/data'
import { inWords } from '../school/Receipt'
import { isPoultry } from '../industries'
import { PAY_METHODS, balance, dueFor, loadLoans, methodLabel, t, type SalaryPay } from './loans'
import { canApprove } from './Loans'

interface Draft { pick: boolean; days: number; bonus: number; loan: number; other: number; flock: string }

export default function Payroll() {
  const { company, role } = useCompany()
  const cid = company.id
  const poultry = isPoultry(company)
  const [month, setMonth] = useState(addMonths(monthStart(todayIso()), -1))
  const { data, error, loading, reload } = useLoad(async () => {
    const [emps, pays, l, flocks] = await Promise.all([
      api.listEmployees(cid), t.list<SalaryPay>('salary_payments', cid, { eq: { month } }), loadLoans(cid),
      poultry ? t.list<{ id: string; code: string; status: string }>('poultry_flocks', cid, { order: 'placed_on', desc: true }) : Promise.resolve([]),
    ])
    return { emps, pays, ...l, flocks }
  }, [cid, month, poultry])
  const [drafts, setDrafts] = useState<Record<string, Draft>>({})
  const [paidOn, setPaidOn] = useState(todayIso())
  const [method, setMethod] = useState('bank')
  const [msg, setMsg] = useState<{ kind: 'ok' | 'error'; text: string } | null>(null)
  const [busy, setBusy] = useState(false)
  const dim = Number(monthEnd(month).slice(8))

  const people = useMemo(() => {
    if (!data) return []
    const paid = new Map(data.pays.map((p) => [p.employee_id, p]))
    return data.emps
      .filter((e) => paid.has(e.id) || ((e.status === 'active' || e.status === 'on_leave') && (!e.joining_date || e.joining_date <= monthEnd(month))))
      .map((e) => ({ e, pay: paid.get(e.id), due: dueFor(e.id, month, data.loans, data.reps) }))
  }, [data, month])

  if (loading && !data) return <Spinner />
  if (error) return <Alert>{error}</Alert>
  const d = data!
  const draftOf = (e: Employee, due: number): Draft => drafts[e.id] ?? { pick: true, days: dim, bonus: 0, loan: due, other: 0, flock: '' }
  const setDraft = (e: Employee, due: number, patch: Partial<Draft>) => setDrafts({ ...drafts, [e.id]: { ...draftOf(e, due), ...patch } })
  const calc = (e: Employee, dr: Draft) => {
    const basic = Math.round((Number(e.basic_salary ?? 0) * Math.min(dr.days, dim)) / dim)
    return { basic, net: basic + dr.bonus - dr.loan - dr.other }
  }
  const unpaid = people.filter((p) => !p.pay)
  const picked = unpaid.filter((p) => draftOf(p.e, p.due.reduce((s, x) => s + x.amount, 0)).pick)
  const totalPaid = d.pays.reduce((s, p) => s + Number(p.net), 0)
  const totalLoans = d.pays.reduce((s, p) => s + Number(p.loan_deduction), 0)
  const toPay = picked.reduce((s, p) => s + calc(p.e, draftOf(p.e, p.due.reduce((a, x) => a + x.amount, 0))).net, 0)

  async function payAll() {
    setMsg(null); setBusy(true)
    let n = 0
    try {
      for (const p of picked) {
        const dueSum = p.due.reduce((s, x) => s + x.amount, 0)
        const dr = draftOf(p.e, dueSum)
        const c = calc(p.e, dr)
        if (dr.loan > p.due.reduce((s, x) => s + balance(x.loan, d.reps), 0) + 0.01) throw new Error(`${p.e.full_name}: loan deduction is more than the loan balance.`)
        const [row] = await t.insert<SalaryPay>('salary_payments', cid, [{
          employee_id: p.e.id, month, days_worked: dr.days, basic: c.basic, overtime_bonus: dr.bonus, loan_deduction: dr.loan,
          other_deduction: dr.other, net: c.net, paid_on: paidOn, method, flock_id: dr.flock || null,
        }])
        // Split the loan deduction over the employee's loans, oldest first.
        let left = dr.loan
        const reps = []
        for (const x of p.due) {
          if (left <= 0) break
          const amt = Math.min(left, balance(x.loan, d.reps))
          if (amt > 0) { reps.push({ loan_id: x.loan.id, date: paidOn, amount: amt, method: 'payroll', salary_payment_id: row.id, note: `Salary ${monthLabel(month)}` }); left -= amt }
        }
        if (reps.length) await t.insert('loan_repayments', cid, reps)
        n++
      }
      setMsg({ kind: 'ok', text: `Paid ${n} salaries for ${monthLabel(month)}.` }); setDrafts({}); reload()
    } catch (er) { setMsg({ kind: 'error', text: (n ? `Paid ${n}, then stopped: ` : '') + errMsg(er) }); reload() }
    setBusy(false)
  }

  return (
    <>
      <PageHead title="Payroll" sub={`Monthly salaries with loan and advance deductions · ${monthLabel(month)}`} actions={
        <select className="w-auto" value={month} onChange={(e) => { setMonth(e.target.value); setDrafts({}); setMsg(null) }}>
          {[-5, -4, -3, -2, -1, 0].map((n) => { const m = addMonths(monthStart(todayIso()), n); return <option key={m} value={m}>{monthLabel(m)}</option> })}
        </select>} />
      <div className="kpis">
        <div className="kpi"><span className="kpi-label">Paid</span><span className="kpi-value kpi-money pos">{pkr(totalPaid)}</span><span className="kpi-foot">{d.pays.length} employees</span></div>
        <div className={'kpi' + (unpaid.length ? ' kpi-amber' : '')}><span className="kpi-label">Not paid yet</span><span className="kpi-value">{unpaid.length}</span><span className="kpi-foot">{unpaid.length ? `${pkr(toPay)} selected` : 'All done'}</span></div>
        <div className="kpi"><span className="kpi-label">Loans recovered</span><span className="kpi-value kpi-money">{pkr(totalLoans)}</span><span className="kpi-foot">Deducted this month</span></div>
        <Link to="/loans" className="kpi"><span className="kpi-label">Loans outstanding</span><span className="kpi-value kpi-money">{pkr(d.loans.reduce((s, l) => s + balance(l, d.reps), 0))}</span><span className="kpi-foot">Open loans page</span></Link>
      </div>
      {msg && <Alert kind={msg.kind}>{msg.text}</Alert>}
      {unpaid.length > 0 && (
        <section className="card table-card">
          <div className="card-head pad"><h2>To pay</h2><span className="muted">Days, bonus and deductions can be changed before paying</span></div>
          <div className="scroll">
            <table className="table payroll">
              <thead><tr><th /><th>Employee</th><th className="num">Salary</th><th className="num">Days</th><th className="num">Bonus / OT</th><th className="num">Loan</th><th className="num">Other ded.</th>{poultry && <th>Charge to</th>}<th className="num">Net pay</th></tr></thead>
              <tbody>
                {unpaid.map(({ e, due }) => {
                  const dueSum = due.reduce((s, x) => s + x.amount, 0)
                  const dr = draftOf(e, dueSum)
                  const c = calc(e, dr)
                  const n = (k: keyof Draft) => (ev: { target: { value: string } }) => setDraft(e, dueSum, { [k]: Math.max(0, Number(ev.target.value) || 0) })
                  return (
                    <tr key={e.id} className="no-click">
                      <td><input type="checkbox" checked={dr.pick} onChange={(ev) => setDraft(e, dueSum, { pick: ev.target.checked })} aria-label={`Pay ${e.full_name}`} /></td>
                      <td><strong>{e.full_name}</strong><span className="muted block small">{e.designation || '-'}{e.bank_account ? ' · bank' : ''}</span></td>
                      <td data-label="Salary" className="num">{pkr(e.basic_salary ?? 0)}{dr.days < dim && <span className="muted block small">{pkr(c.basic)} for {dr.days} days</span>}</td>
                      <td data-label="Days" className="num"><input className="cell-input" type="number" min={0} max={dim} value={dr.days} onChange={n('days')} /></td>
                      <td data-label="Bonus / OT" className="num"><input className="cell-input" type="number" min={0} value={dr.bonus} onChange={n('bonus')} /></td>
                      <td data-label="Loan" className="num"><input className="cell-input" type="number" min={0} value={dr.loan} onChange={n('loan')} />{dueSum > 0 && <span className="muted block small">due {pkr(dueSum)}</span>}</td>
                      <td data-label="Other ded." className="num"><input className="cell-input" type="number" min={0} value={dr.other} onChange={n('other')} /></td>
                      {poultry && <td data-label="Charge to"><select className="cell-input wide" value={dr.flock} onChange={(ev) => setDraft(e, dueSum, { flock: ev.target.value })}><option value="">All flocks</option>{d.flocks.filter((f) => f.status === 'active').map((f) => <option key={f.id} value={f.id}>{f.code}</option>)}</select></td>}
                      <td data-label="Net pay" className="num"><strong className={c.net < 0 ? 'neg' : ''}>{pkr(c.net)}</strong></td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
          <div className="pay-bar">
            <span>Pay {picked.length} selected: <strong>{pkr(toPay)}</strong></span>
            <input type="date" className="w-auto" value={paidOn} onChange={(e) => setPaidOn(e.target.value)} />
            <select className="w-auto" value={method} onChange={(e) => setMethod(e.target.value)}>{PAY_METHODS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select>
            <button className="btn btn-primary" disabled={busy || picked.length === 0} onClick={payAll}>{busy ? 'Paying…' : 'Mark as paid'}</button>
          </div>
        </section>
      )}
      <section className="card table-card" style={{ marginTop: 14 }}>
        <div className="card-head pad"><h2>Paid</h2></div>
        {d.pays.length === 0 ? <Empty title={`No salaries paid for ${monthLabel(month)} yet`} /> : (
          <table className="table">
            <thead><tr><th>Employee</th><th className="num">Gross</th><th className="num">Loan</th><th className="num">Other</th><th className="num">Net paid</th><th>Paid</th><th /></tr></thead>
            <tbody>
              {d.pays.map((p) => {
                const e = d.emps.find((x) => x.id === p.employee_id)
                return (
                  <tr key={p.id} className="no-click">
                    <td><strong>{e?.full_name ?? '-'}</strong>{p.flock_id && <span className="muted block small">Charged to {d.flocks.find((f) => f.id === p.flock_id)?.code}</span>}</td>
                    <td data-label="Gross" className="num">{pkr(Number(p.basic) + Number(p.overtime_bonus))}</td>
                    <td data-label="Loan" className="num">{Number(p.loan_deduction) ? pkr(p.loan_deduction) : '-'}</td>
                    <td data-label="Other" className="num">{Number(p.other_deduction) ? pkr(p.other_deduction) : '-'}</td>
                    <td data-label="Net paid" className="num"><strong>{pkr(p.net)}</strong></td>
                    <td data-label="Paid">{fmtDate(p.paid_on)} <Badge>{methodLabel(p.method)}</Badge></td>
                    <td className="num"><Link className="btn btn-sm btn-ghost" to={`/payroll/slip/${p.id}`}>Payslip</Link>{' '}
                      {canApprove(role) && <ConfirmButton className="btn btn-sm btn-danger-ghost" label="Undo" confirmLabel="Undo payment?" onConfirm={async () => { await t.remove('salary_payments', p.id); reload() }} />}</td>
                  </tr>
                )
              })}
              <tr className="total-row"><td>Total</td><td className="num">{pkr(d.pays.reduce((s, p) => s + Number(p.basic) + Number(p.overtime_bonus), 0))}</td><td className="num">{pkr(totalLoans)}</td><td className="num">{pkr(d.pays.reduce((s, p) => s + Number(p.other_deduction), 0))}</td><td className="num">{pkr(totalPaid)}</td><td /><td /></tr>
            </tbody>
          </table>
        )}
      </section>
      <p className="muted small" style={{ marginTop: 10 }}>Income tax, EOBI and social security deductions will be added in the full Pakistan payroll update. For now use “Other ded.” for them.</p>
    </>
  )
}

export function Payslip() {
  const { id = '' } = useParams()
  const { company } = useCompany()
  const cid = company.id
  const { data, error, loading } = useLoad(async () => {
    const [p] = await t.list<SalaryPay>('salary_payments', cid, { eq: { id } })
    if (!p) return null
    const [emps, l] = await Promise.all([api.listEmployees(cid), loadLoans(cid)])
    return { p, e: emps.find((x) => x.id === p.employee_id), ...l }
  }, [cid, id])
  if (loading) return <Spinner />
  if (error) return <Alert>{error}</Alert>
  if (!data) return <Alert>Payslip not found.</Alert>
  const { p, e, loans, reps } = data
  const owe = loans.filter((l) => l.employee_id === p.employee_id).reduce((s, l) => s + balance(l, reps), 0)
  const gross = Number(p.basic) + Number(p.overtime_bonus)
  return (
    <>
      <div className="crumbs no-print"><Link to="/payroll">Payroll</Link> / Payslip</div>
      <div className="receipt card">
        <div className="receipt-head">
          <div><h1>{company.name}</h1><span className="muted">{[company.address, company.city, company.phone].filter(Boolean).join(' · ')}</span></div>
          <div className="num"><strong>PAYSLIP</strong><span className="muted block">{monthLabel(p.month)}</span></div>
        </div>
        <dl className="dl">
          <div><dt>Employee</dt><dd>{e?.full_name ?? '-'}{e?.employee_code ? ` (${e.employee_code})` : ''}</dd></div>
          <div><dt>Designation</dt><dd>{e?.designation || '-'}</dd></div>
          <div><dt>CNIC</dt><dd>{e?.cnic || '-'}</dd></div>
          <div><dt>Days worked</dt><dd>{p.days_worked ?? '-'}</dd></div>
          <div><dt>Paid</dt><dd>{fmtDate(p.paid_on)} · {methodLabel(p.method)}{p.method === 'bank' && e?.bank_name ? ` (${e.bank_name})` : ''}</dd></div>
        </dl>
        <div>
          <div className="money-row"><span>Basic salary</span><strong>{pkr(p.basic)}</strong></div>
          <div className="money-row"><span>Bonus / overtime</span><strong>{pkr(p.overtime_bonus)}</strong></div>
          <div className="money-row total"><span>Gross</span><strong>{pkr(gross)}</strong></div>
          <div className="money-row"><span>Loan / advance deduction</span><strong className="neg">- {pkr(p.loan_deduction)}</strong></div>
          <div className="money-row"><span>Other deductions</span><strong className="neg">- {pkr(p.other_deduction)}</strong></div>
        </div>
        <div className="receipt-amount">
          <span>Net pay</span>
          <strong>{pkr(p.net)}</strong>
          <em>Rupees {inWords(Math.max(0, Math.round(Number(p.net))))} only</em>
        </div>
        <p className="muted">Loan balance after this salary: <strong>{owe ? pkr(owe) : 'nil'}</strong></p>
        <div className="sign-row"><span>Employee signature</span><span>Authorised by</span></div>
      </div>
      <div className="row-actions no-print">
        <button className="btn btn-primary" onClick={() => { try { window.print() } catch { /* blocked in preview */ } }}>Print payslip</button>
      </div>
    </>
  )
}
