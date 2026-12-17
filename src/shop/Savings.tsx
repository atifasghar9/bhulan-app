import { useState } from 'react'
import { downloadCsv, fmtDate, pkr } from '../lib/format'
import { useCompany } from '../lib/session'
import { useLoad } from '../lib/useLoad'
import { Alert, PageHead, Spinner } from '../components/ui'
import { ChartCard, ColumnChart, monLabel, rsShort } from '../components/charts'
import { tr } from '../i18n'
import { addDays, addMonths, loadShop, monthEnd, monthLabel, monthStart, todayIso, totals } from './data'

/** Savings = fees + commission + sales profit - shop and home expenses. Calculated, never stored. */
export default function Savings() {
  const { company } = useCompany()
  const { data, error, loading } = useLoad(() => loadShop(company.id), [company.id])
  const [month, setMonth] = useState(monthStart(todayIso()))
  if (loading && !data) return <Spinner />
  if (error) return <Alert>{error}</Alert>
  const d = data!
  const today = todayIso()
  const end = monthEnd(month) < today ? monthEnd(month) : today
  const days: string[] = []
  for (let x = end; x >= month; x = addDays(x, -1)) days.push(x)
  const rows = days.map((day) => ({ day, ...totals(d, day, day) }))
  const m = totals(d, month, monthEnd(month))
  const months = Array.from({ length: 12 }, (_, i) => addMonths(monthStart(today), i - 11))
  const cols = months.map((mm) => { const x = totals(d, mm, monthEnd(mm)); return { key: mm, label: monLabel(mm), value: Math.max(0, x.saved), tip: `${monthLabel(mm)}: ${tr('saved')} ${pkr(x.saved)}` } })
    .filter((x, i, a) => x.value > 0 || a.slice(0, i).some((y) => y.value > 0))
  const csv = () => downloadCsv(`savings-${month.slice(0, 7)}.csv`, [
    ['Date', 'Fees', 'Commission', 'Sales profit', 'Shop expenses', 'Home expenses', 'Saved'],
    ...rows.map((r) => [r.day, r.fees, r.commission, r.salesProfit, r.shopExp, r.homeExp, r.saved]),
    ['Total', m.fees, m.commission, m.salesProfit, m.shopExp, m.homeExp, m.saved],
  ])
  return (
    <>
      <PageHead title="Savings" sub={tr('Fees + commission + profit on sales, minus shop and home expenses')} actions={<>
        <select value={month} onChange={(e) => setMonth(e.target.value)} className="w-auto">{Array.from({ length: 12 }, (_, i) => addMonths(monthStart(today), -i)).map((x) => <option key={x} value={x}>{monthLabel(x)}</option>)}</select>
        <button className="btn btn-ghost" onClick={csv}>Excel (CSV)</button>
      </>} />
      <div className="kpis">
        <div className="kpi"><span className="kpi-label">Income</span><span className="kpi-value kpi-money pos">{pkr(m.income)}</span><span className="kpi-foot">{tr('Fees')} {pkr(m.fees + m.commission)} · {tr('sales')} {pkr(m.salesProfit)}</span></div>
        <div className="kpi kpi-amber"><span className="kpi-label">Shop expenses</span><span className="kpi-value kpi-money">{pkr(m.shopExp)}</span><span className="kpi-foot">{tr('Shop profit')} {pkr(m.income - m.shopExp)}</span></div>
        <div className="kpi kpi-amber"><span className="kpi-label">Home expenses</span><span className="kpi-value kpi-money">{pkr(m.homeExp)}</span><span className="kpi-foot">{monthLabel(month)}</span></div>
        <div className={'kpi' + (m.saved < 0 ? ' kpi-red' : '')}><span className="kpi-label">{m.saved >= 0 ? 'Saved' : 'Overspent'}</span><span className="kpi-value kpi-money">{pkr(Math.abs(m.saved))}</span><span className="kpi-foot">{monthLabel(month)}</span></div>
      </div>
      {cols.length > 1 && <ChartCard title="Saved per month"><ColumnChart rows={cols} fmt={rsShort} label="Saved per month" /></ChartCard>}
      <section className="card table-card">
        <table className="table">
          <thead><tr><th>Date</th><th className="num">Fees & commission</th><th className="num">Sales profit</th><th className="num">Shop exp.</th><th className="num">Home exp.</th><th className="num">Saved</th></tr></thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.day} className="no-click">
                <td data-label="Date">{fmtDate(r.day)}</td>
                <td data-label="Fees & commission" className="num">{pkr(r.fees + r.commission)}</td>
                <td data-label="Sales profit" className="num">{pkr(r.salesProfit)}</td>
                <td data-label="Shop exp." className="num">{pkr(r.shopExp)}</td>
                <td data-label="Home exp." className="num">{pkr(r.homeExp)}</td>
                <td data-label="Saved" className={'num ' + (r.saved >= 0 ? 'pos' : 'neg')}><strong>{pkr(r.saved)}</strong></td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>
    </>
  )
}
