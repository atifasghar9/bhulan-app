import { useState, type FormEvent } from 'react'
import { errMsg, fmtDate, pkr } from '../lib/format'
import { useCompany } from '../lib/session'
import { useLoad } from '../lib/useLoad'
import { can } from '../lib/types'
import { Alert, ConfirmButton, Empty, Field, PageHead, Spinner } from '../components/ui'
import { BarList, ChartCard, rsShort } from '../components/charts'
import { tr } from '../i18n'
import { ReceiptInput, ReceiptLink, saveReceipt } from '../components/Receipt'
import { WalletSetup } from './Wallets'
import { EXPENSE_CATS, addMonths, cashWallet, loadShop, monthEnd, monthLabel, monthStart, t, todayIso, type ShopData } from './data'

type Scope = 'shop' | 'home'

/** Shop and home expenses, by month or by exact date. */
export default function ShopExpenses() {
  const { company, role } = useCompany()
  const { data, error, loading, reload } = useLoad(() => loadShop(company.id), [company.id])
  const [month, setMonth] = useState(monthStart(todayIso()))
  const [day, setDay] = useState('')
  const [scope, setScope] = useState<'' | Scope>('')
  if (loading && !data) return <Spinner />
  if (error) return <Alert>{error}</Alert>
  const d = data!
  if (!d.wallets.length) return <><PageHead title="Expenses" /><WalletSetup onDone={reload} /></>
  const inMonth = d.expenses.filter((e) => e.date >= month && e.date <= monthEnd(month))
  const list = inMonth.filter((e) => (!day || e.date === day) && (!scope || (e.scope ?? 'shop') === scope))
  const sum = (s: Scope) => inMonth.filter((e) => (e.scope ?? 'shop') === s).reduce((a, x) => a + Number(x.amount), 0)
  const cats = [...new Set(list.map((e) => e.category))].map((c) => ({ key: c, label: c, value: list.filter((e) => e.category === c).reduce((a, x) => a + Number(x.amount), 0) })).sort((a, b) => b.value - a.value)
  return (
    <>
      <PageHead title="Expenses" sub={monthLabel(month)} actions={
        <select value={month} onChange={(e) => { setMonth(e.target.value); setDay('') }} className="w-auto">
          {Array.from({ length: 12 }, (_, i) => addMonths(monthStart(todayIso()), -i)).map((m) => <option key={m} value={m}>{monthLabel(m)}</option>)}
        </select>} />
      <div className="kpis kpis-3">
        <div className="kpi kpi-amber"><span className="kpi-label">Shop expenses</span><span className="kpi-value kpi-money">{pkr(sum('shop'))}</span><span className="kpi-foot">{tr('Rent, electricity, internet...')}</span></div>
        <div className="kpi kpi-amber"><span className="kpi-label">Home expenses</span><span className="kpi-value kpi-money">{pkr(sum('home'))}</span><span className="kpi-foot">{tr('Grocery, bills, petrol...')}</span></div>
        <div className="kpi"><span className="kpi-label">Total</span><span className="kpi-value kpi-money">{pkr(sum('shop') + sum('home'))}</span><span className="kpi-foot">{inMonth.length} {tr('entries')}</span></div>
      </div>
      <div className="grid-2 wide-right">
        <div className="stack">
          <NewExpense d={d} onDone={reload} />
          <ChartCard title="By category"><BarList rows={cats} fmt={rsShort} /></ChartCard>
        </div>
        <section className="card table-card">
          <div className="card-head pad">
            <h2>Entries</h2>
            <div className="row-gap">
              <div className="seg">{([['', 'All'], ['shop', 'Shop'], ['home', 'Home']] as ['' | Scope, string][]).map(([k, l]) => <button key={k} type="button" className={scope === k ? 'on' : ''} onClick={() => setScope(k)}>{tr(l)}</button>)}</div>
              <input type="date" value={day} min={month} max={monthEnd(month)} onChange={(e) => setDay(e.target.value)} className="w-auto" aria-label="Exact date" />
              {day && <button className="btn btn-sm btn-ghost" onClick={() => setDay('')}>Whole month</button>}
            </div>
          </div>
          {list.length === 0 ? <Empty title="No expenses" /> : (
            <table className="table">
              <thead><tr><th>Date</th><th>Expense</th><th className="num">Amount</th><th /></tr></thead>
              <tbody>
                {list.map((e) => (
                  <tr key={e.id} className="no-click">
                    <td data-label="Date">{fmtDate(e.date)}</td>
                    <td data-label="Expense"><strong>{e.category}</strong> <span className="muted">· {e.scope === 'home' ? tr('Home') : tr('Shop')}</span>
                      <span className="muted block small">{[e.description, d.wallets.find((w) => w.id === e.wallet_id)?.name].filter(Boolean).join(' · ')}</span><ReceiptLink companyId={company.id} id={e.receipt_id} /></td>
                    <td data-label="Amount" className="num"><strong>{pkr(e.amount)}</strong></td>
                    <td className="num">{can.deleteEmployees(role) && <ConfirmButton className="btn btn-sm btn-danger-ghost" label="×" confirmLabel="Delete?" onConfirm={async () => { await t.remove('expenses', e.id); reload() }} />}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </section>
      </div>
    </>
  )
}

function NewExpense({ d, onDone }: { d: ShopData; onDone: () => void }) {
  const { company } = useCompany()
  const act = d.wallets.filter((w) => w.active)
  const blank = { scope: 'shop' as Scope, category: EXPENSE_CATS.shop[0], amount: '' as number | '', date: todayIso(), wallet_id: cashWallet(d)?.id ?? act[0]?.id ?? '', description: '' }
  const [f, setF] = useState(blank)
  const [msg, setMsg] = useState('')
  const [receipt, setReceipt] = useState<string | null>(null)
  async function save(e: FormEvent) {
    e.preventDefault(); setMsg('')
    const w = d.wallets.find((x) => x.id === f.wallet_id)
    try {
      const receipt_id = await saveReceipt(company.id, receipt)
      await t.insert('expenses', company.id, [{ receipt_id, date: f.date, category: f.category, description: f.description.trim() || null, amount: Number(f.amount), method: w?.type ?? 'cash', scope: f.scope, wallet_id: f.wallet_id || null }])
      setF({ ...blank, scope: f.scope, category: f.category, wallet_id: f.wallet_id, date: f.date }); setReceipt(null)
      onDone()
    } catch (er) { setMsg(errMsg(er)) }
  }
  return (
    <section className="card">
      <h2>Add an expense</h2>
      {msg && <Alert>{msg}</Alert>}
      <form onSubmit={save} className="stack">
        <div className="seg">{(['shop', 'home'] as Scope[]).map((s) => <button type="button" key={s} className={f.scope === s ? 'on' : ''} onClick={() => setF({ ...f, scope: s, category: EXPENSE_CATS[s][0] })}>{s === 'shop' ? tr('Shop') : tr('Home')}</button>)}</div>
        <div className="form-grid tight">
          <Field label="Category"><select value={f.category} onChange={(e) => setF({ ...f, category: e.target.value })}>{EXPENSE_CATS[f.scope].map((c) => <option key={c}>{c}</option>)}</select></Field>
          <Field label="Amount (PKR)"><input type="number" min={1} step="0.01" required value={f.amount} onChange={(e) => setF({ ...f, amount: e.target.value === '' ? '' : Number(e.target.value) })} /></Field>
          <Field label="Date"><input type="date" required value={f.date} onChange={(e) => setF({ ...f, date: e.target.value })} /></Field>
          <Field label="Paid from"><select value={f.wallet_id} onChange={(e) => setF({ ...f, wallet_id: e.target.value })}>{act.map((w) => <option key={w.id} value={w.id}>{w.name}</option>)}</select></Field>
          <Field label="Note" span><input value={f.description} onChange={(e) => setF({ ...f, description: e.target.value })} placeholder="e.g. LESCO bill November" /></Field>
        </div>
        <ReceiptInput value={receipt} onChange={setReceipt} />
        <button className="btn btn-primary btn-block">Save expense</button>
      </form>
    </section>
  )
}
