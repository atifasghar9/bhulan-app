import { useState, type FormEvent } from 'react'
import { errMsg, fmtDate, pkr } from '../lib/format'
import { useCompany } from '../lib/session'
import { useLoad } from '../lib/useLoad'
import { can } from '../lib/types'
import { Alert, ConfirmButton, Empty, Field, PageHead, Spinner } from '../components/ui'
import { addMonths, monthEnd, monthLabel, monthStart, t, todayIso } from '../school/data'
import { isPoultry, isSchool } from '../industries'
import { verticalOf } from '../verticals'

interface Expense { id: string; date: string; category: string; description?: string | null; paid_to?: string | null; amount: number; method: string; flock_id?: string | null }

const CATS: Record<string, string[]> = {
  poultry: ['Electricity', 'Diesel / generator', 'Bedding (husk)', 'Transport', 'Repairs', 'Labour (daily wage)', 'Disinfection', 'Gas / brooding', 'Rent', 'Other'],
  school: ['Salaries', 'Rent', 'Utilities', 'Generator / fuel', 'Stationery', 'Maintenance', 'Transport', 'Events', 'Marketing', 'Other'],
  default: ['Salaries', 'Rent', 'Utilities', 'Fuel', 'Repairs', 'Transport', 'Office', 'Marketing', 'Other'],
}

export default function Expenses() {
  const { company, role } = useCompany()
  const cid = company.id
  const school = isSchool(company)
  const poultry = isPoultry(company)
  const [month, setMonth] = useState(monthStart(todayIso()))
  const { data, error, loading, reload } = useLoad(async () => {
    const range = { gte: ['date', month] as [string, string], lte: ['date', monthEnd(month)] as [string, string] }
    const [exp, fees, flocks] = await Promise.all([
      t.list<Expense>('expenses', cid, { ...range, order: 'date', desc: true }),
      school ? t.list<{ amount: number }>('fee_payments', cid, { gte: ['paid_on', month], lte: ['paid_on', monthEnd(month)] }) : Promise.resolve([]),
      poultry ? t.list<{ id: string; code: string; status: string }>('poultry_flocks', cid, { order: 'placed_on', desc: true }) : Promise.resolve([]),
    ])
    return { exp, income: fees.reduce((s, p) => s + Number(p.amount), 0), flocks }
  }, [cid, month, school, poultry])
  const cats = verticalOf(company)?.expenseCats ?? (school ? CATS.school : poultry ? CATS.poultry : CATS.default)
  const blank = { date: todayIso(), category: cats[0], description: '', paid_to: '', amount: '' as number | '', method: 'cash', flock_id: '' }
  const [f, setF] = useState(blank)
  const [msg, setMsg] = useState('')

  async function add(e: FormEvent) {
    e.preventDefault(); setMsg('')
    try { await t.insert('expenses', cid, [{ ...f, amount: Number(f.amount), ...(poultry ? { flock_id: f.flock_id || null } : { flock_id: undefined }) }]); setF({ ...blank, date: f.date, category: f.category, flock_id: f.flock_id }); reload() }
    catch (er) { setMsg(errMsg(er)) }
  }

  if (loading && !data) return <Spinner />
  if (error) return <Alert>{error}</Alert>
  const { exp, income, flocks } = data!
  const total = exp.reduce((s, x) => s + Number(x.amount), 0)
  const byCat = [...new Set(exp.map((x) => x.category))].map((c) => ({ c, sum: exp.filter((x) => x.category === c).reduce((s, x) => s + Number(x.amount), 0) })).sort((a, b) => b.sum - a.sum)
  const max = Math.max(1, ...byCat.map((x) => x.sum))

  return (
    <>
      <PageHead title="Expenses" sub={monthLabel(month)} actions={
        <select value={month} onChange={(e) => setMonth(e.target.value)} className="w-auto">
          {[-5, -4, -3, -2, -1, 0].map((n) => { const m = addMonths(monthStart(todayIso()), n); return <option key={m} value={m}>{monthLabel(m)}</option> })}
        </select>} />
      <div className="kpis">
        {school && <div className="kpi"><span className="kpi-label">Fees collected</span><span className="kpi-value kpi-money pos">{pkr(income)}</span><span className="kpi-foot">Income this month</span></div>}
        <div className="kpi kpi-amber"><span className="kpi-label">Expenses</span><span className="kpi-value kpi-money">{pkr(total)}</span><span className="kpi-foot">{exp.length} entries</span></div>
        {school && <div className={'kpi ' + (income - total >= 0 ? '' : 'kpi-red')}><span className="kpi-label">{income - total >= 0 ? 'Profit' : 'Loss'}</span><span className="kpi-value kpi-money">{pkr(Math.abs(income - total))}</span><span className="kpi-foot">Collected minus spent</span></div>}
        <div className="kpi"><span className="kpi-label">Biggest cost</span><span className="kpi-value kpi-money">{byCat[0]?.c ?? '-'}</span><span className="kpi-foot">{byCat[0] ? pkr(byCat[0].sum) : 'No expenses'}</span></div>
      </div>
      <div className="grid-2 wide-left">
        <section className="card table-card">
          {exp.length === 0 ? <Empty title="No expenses this month" /> : (
            <table className="table">
              <thead><tr><th>Date</th><th>Category</th><th>Details</th><th className="num">Amount</th><th /></tr></thead>
              <tbody>
                {exp.map((x) => (
                  <tr key={x.id} className="no-click">
                    <td data-label="Date">{fmtDate(x.date)}</td>
                    <td data-label="Category"><strong>{x.category}</strong></td>
                    <td data-label="Details">{x.description || '-'}{x.paid_to && <span className="muted block small">{x.paid_to} · {x.method}</span>}{poultry && <span className="muted block small">{x.flock_id ? `Flock ${flocks.find((fl) => fl.id === x.flock_id)?.code ?? ''}` : 'Shared by all flocks'}</span>}</td>
                    <td data-label="Amount" className="num"><strong>{pkr(x.amount)}</strong></td>
                    <td className="num">{can.deleteEmployees(role) && <ConfirmButton className="btn btn-sm btn-danger-ghost" label="×" confirmLabel="Delete?" onConfirm={async () => { await t.remove('expenses', x.id); reload() }} />}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </section>
        <div className="stack">
          <section className="card">
            <h2>Add expense</h2>
            {msg && <Alert>{msg}</Alert>}
            <form onSubmit={add} className="stack">
              <div className="form-grid tight">
                <Field label="Date"><input type="date" required value={f.date} onChange={(e) => setF({ ...f, date: e.target.value })} /></Field>
                <Field label="Amount (PKR)"><input type="number" min={1} required value={f.amount} onChange={(e) => setF({ ...f, amount: e.target.value === '' ? '' : Number(e.target.value) })} /></Field>
              </div>
              <Field label="Category">
                <input list="exp-cats" required value={f.category} onChange={(e) => setF({ ...f, category: e.target.value })} />
                <datalist id="exp-cats">{cats.map((c) => <option key={c} value={c} />)}</datalist>
              </Field>
              <Field label="Details"><input value={f.description} onChange={(e) => setF({ ...f, description: e.target.value })} placeholder="e.g. Electricity bill" /></Field>
              {poultry && (
                <Field label="Charge to" hint="Shared costs are split across flocks by number of birds">
                  <select value={f.flock_id} onChange={(e) => setF({ ...f, flock_id: e.target.value })}>
                    <option value="">All flocks (shared)</option>
                    {flocks.filter((fl) => fl.status === 'active').map((fl) => <option key={fl.id} value={fl.id}>{fl.code}</option>)}
                  </select>
                </Field>
              )}
              <div className="form-grid tight">
                <Field label="Paid to"><input value={f.paid_to} onChange={(e) => setF({ ...f, paid_to: e.target.value })} /></Field>
                <Field label="Paid by">
                  <select value={f.method} onChange={(e) => setF({ ...f, method: e.target.value })}><option value="cash">Cash</option><option value="bank">Bank</option><option value="easypaisa">Easypaisa</option><option value="jazzcash">JazzCash</option><option value="cheque">Cheque</option></select>
                </Field>
              </div>
              <button className="btn btn-primary btn-block">Add expense</button>
            </form>
          </section>
          {byCat.length > 0 && (
            <section className="card">
              <h2>By category</h2>
              <ul className="bars">
                {byCat.map((x) => (
                  <li key={x.c}><span className="bar-label">{x.c}</span><span className="bar-track"><span className="bar-fill" style={{ width: `${(x.sum / max) * 100}%` }} /></span><span className="bar-n wide">{pkr(x.sum)}</span></li>
                ))}
              </ul>
            </section>
          )}
        </div>
      </div>
    </>
  )
}
