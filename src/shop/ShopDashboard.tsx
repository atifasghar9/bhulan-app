import { Link } from 'react-router-dom'
import { greet, tr } from '../i18n'
import { pkr } from '../lib/format'
import { useCompany } from '../lib/session'
import { useLoad } from '../lib/useLoad'
import { Alert, PageHead, Spinner } from '../components/ui'
import { BarList, ChartCard, ColumnChart, dayLabel, rsShort } from '../components/charts'
import { WalletSetup } from './Wallets'
import { addDays, balance, cashWallet, isEWallet, loadShop, monthStart, n0, todayIso, totals } from './data'

export default function ShopDashboard() {
  const { company, user } = useCompany()
  const { data, error, loading, reload } = useLoad(() => loadShop(company.id), [company.id])
  if (loading && !data) return <Spinner />
  if (error) return <Alert>{error}</Alert>
  const d = data!
  const head = <PageHead title={greet(user.fullName)} sub={`${company.name} · ${new Date().toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' })}`}
    actions={<><Link to="/shop/sales" className="btn btn-ghost">Add sale</Link><Link to="/shop/agent" className="btn btn-primary">Easypaisa / JazzCash entry</Link></>} />
  if (!d.wallets.length) return <>{head}<WalletSetup onDone={reload} /></>

  const today = todayIso(), month = monthStart(today)
  const td = totals(d, today, today), mo = totals(d, month, today)
  const wallets = d.wallets.filter((w) => w.active).map((w) => ({ w, bal: balance(d, w) }))
  const cash = cashWallet(d)
  const cashBal = wallets.find((x) => x.w.id === cash?.id)?.bal ?? 0
  const eFloat = wallets.filter((x) => isEWallet(x.w)).reduce((s, x) => s + x.bal, 0)
  const low = wallets.filter((x) => x.w.low_alert > 0 && x.bal < x.w.low_alert)
  const closedToday = !!cash && d.closes.some((c) => c.wallet_id === cash.id && c.date === today)

  const days = Array.from({ length: 14 }, (_, i) => addDays(today, i - 13))
  const savedCols = days.map((day) => { const x = totals(d, day, day); return { key: day, label: dayLabel(day), value: Math.max(0, x.saved), tip: `${dayLabel(day)}: ${tr('income')} ${pkr(x.income)}, ${tr('spent')} ${pkr(x.spent)}, ${tr('saved')} ${pkr(x.saved)}` } })
  const feeRows = d.wallets.filter(isEWallet).map((w) => {
    const list = d.txns.filter((x) => x.wallet_id === w.id && x.date >= month)
    const v = list.reduce((s, x) => s + Number(x.fee) + Number(x.commission), 0)
    return { key: w.id, label: w.name, value: v, tip: `${list.length} ${tr('transactions')}` }
  })
  const cats = [...new Set(d.sales.filter((s) => s.date >= month).map((s) => s.category))]
  const catRows = cats.map((c) => ({ key: c, label: c, value: d.sales.filter((s) => s.date >= month && s.category === c).reduce((s, x) => s + Number(x.amount) - Number(x.cost), 0) })).sort((a, b) => b.value - a.value)

  return (
    <>
      {head}
      <div className="kpis">
        <Link to="/shop/savings" className={'kpi' + (td.saved < 0 ? ' kpi-red' : '')}><span className="kpi-label">Saved today</span><span className="kpi-value kpi-money">{pkr(td.saved)}</span><span className="kpi-foot">{tr('Income')} {pkr(td.income)} · {tr('spent')} {pkr(td.spent)}</span></Link>
        <Link to="/shop/agent" className="kpi"><span className="kpi-label">Fees & commission today</span><span className="kpi-value kpi-money">{pkr(td.fees + td.commission)}</span><span className="kpi-foot">{td.agentCount} {tr('Easypaisa/JazzCash transactions')}</span></Link>
        <Link to="/shop/cash" className={'kpi' + (closedToday ? '' : ' kpi-amber')}><span className="kpi-label">Cash in drawer</span><span className="kpi-value kpi-money">{pkr(cashBal)}</span><span className="kpi-foot">{closedToday ? tr('Cash checked today') : tr('Cash not checked yet today')}</span></Link>
        <Link to="/shop/wallets" className={'kpi' + (low.length ? ' kpi-red' : '')}><span className="kpi-label">E-money float</span><span className="kpi-value kpi-money">{pkr(eFloat)}</span><span className="kpi-foot">{low.length ? `${low.length} ${tr('wallet(s) low')}` : tr('All wallets OK')}</span></Link>
      </div>
      {low.length > 0 && <Alert><strong>{tr('Low balance:')}</strong> {low.map((x) => `${x.w.name} ${pkr(x.bal)}`).join(', ')}. {tr('Top up the float so you don’t have to turn customers away.')} <Link to="/shop/wallets">{tr('Wallets')}</Link></Alert>}
      <div className="chart-row chart-row-3">
        <ChartCard title="Saved per day" sub={tr('Last 2 weeks: fees, commission and sales profit, minus shop and home expenses')} to="/shop/savings" link="Savings"><ColumnChart rows={savedCols} fmt={rsShort} label="Saved per day" /></ChartCard>
        <ChartCard title="Balance by wallet" to="/shop/wallets" link="Wallets"><BarList rows={wallets.map((x) => ({ key: x.w.id, label: x.w.name, value: Math.max(0, x.bal) }))} fmt={rsShort} /></ChartCard>
        <ChartCard title="Fees & commission this month" to="/shop/agent" link="Transactions"><BarList rows={feeRows} fmt={rsShort} /></ChartCard>
      </div>
      <div className="grid-2">
        <section className="card">
          <div className="card-head"><h2>This month</h2><Link to="/shop/savings" className="small">Savings</Link></div>
          <div className="money-row"><span>Fees from customers</span><strong className="pos">{pkr(mo.fees)}</strong></div>
          <div className="money-row"><span>Commission (Easypaisa / JazzCash)</span><strong className="pos">{pkr(mo.commission)}</strong></div>
          <div className="money-row"><span>Profit on sales</span><strong className="pos">{pkr(mo.salesProfit)}</strong></div>
          <div className="money-row"><span>Shop expenses</span><strong className="neg">- {pkr(mo.shopExp)}</strong></div>
          <div className="money-row"><span>Home expenses</span><strong className="neg">- {pkr(mo.homeExp)}</strong></div>
          <div className="money-row total"><span>{mo.saved >= 0 ? tr('Saved') : tr('Overspent')}</span><strong className={mo.saved >= 0 ? 'pos' : 'neg'}>{pkr(Math.abs(mo.saved))}</strong></div>
          <p className="muted small">{n0(mo.agentCount)} {tr('Easypaisa/JazzCash transactions this month.')}</p>
        </section>
        <ChartCard title="Profit by sales category" sub={tr('This month. Photocopy and printing profit')+': '+pkr(mo.photocopyProfit)} to="/shop/sales" link="Sales"><BarList rows={catRows} fmt={rsShort} /></ChartCard>
      </div>
    </>
  )
}
