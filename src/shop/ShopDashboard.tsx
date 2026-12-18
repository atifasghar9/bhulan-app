import { Link } from 'react-router-dom'
import { greet, tr } from '../i18n'
import { pkr } from '../lib/format'
import { useCompany } from '../lib/session'
import { useLoad } from '../lib/useLoad'
import { Alert, PageHead, Spinner } from '../components/ui'
import { BarList, ChartCard, ColumnChart, Donut, dayLabel, rsShort } from '../components/charts'
import { WalletSetup } from './Wallets'
import { PoweredBy } from '../components/Layout'
import { GIcon, MiniBars, Sparkline, type Tone } from './ui'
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
  const monthExp = d.expenses.filter((e) => e.date >= month && e.date <= today)
  const expCats = [...new Set(monthExp.map((e) => `${e.scope === 'home' ? tr('Home') : tr('Shop')}: ${tr(e.category)}`))]
  const expRows = expCats.map((c) => ({ key: c, label: c, value: monthExp.filter((e) => `${e.scope === 'home' ? tr('Home') : tr('Shop')}: ${tr(e.category)}` === c).reduce((s, x) => s + Number(x.amount), 0) }))
    .sort((a, b) => b.value - a.value)
  const topExp = [...expRows.slice(0, 5), ...(expRows.length > 5 ? [{ key: 'other', label: tr('Other'), value: expRows.slice(5).reduce((s, x) => s + x.value, 0) }] : [])]
  const incomeRows = [
    { key: 'fees', label: tr('Fees from customers'), value: mo.fees },
    { key: 'comm', label: tr('Commission'), value: mo.commission },
    { key: 'sales', label: tr('Profit on sales'), value: Math.max(0, mo.salesProfit) },
  ]
  const cats = [...new Set(d.sales.filter((s) => s.date >= month).map((s) => s.category))]
  const catRows = cats.map((c) => ({ key: c, label: c, value: d.sales.filter((s) => s.date >= month && s.category === c).reduce((s, x) => s + Number(x.amount) - Number(x.cost), 0) })).sort((a, b) => b.value - a.value)

  const week = days.slice(-7)
  const weekSaved = week.map((day) => Math.max(0, totals(d, day, day).saved))
  const weekEarned = week.map((day) => { const x = totals(d, day, day); return x.fees + x.commission })
  const weekCount = week.map((day) => totals(d, day, day).agentCount)
  const allMoney = wallets.reduce((s, x) => s + Math.max(0, x.bal), 0)
  const wid = (re: RegExp) => d.wallets.find((w) => w.active && isEWallet(w) && re.test(w.name))?.id
  const ep = wid(/easy/i), jc = wid(/jazz/i)
  const tiles: { to: string; label: string; icon: string; tone: Tone }[] = [
    { to: '/shop/agent' + (ep ? '?w=' + ep : ''), label: 'Easypaisa', icon: 'swap', tone: 'ep' },
    { to: '/shop/agent' + (jc ? '?w=' + jc : ''), label: 'JazzCash', icon: 'swap', tone: 'jc' },
    { to: '/shop/sales?cat=Photocopy', label: 'Photocopy', icon: 'print', tone: 'pc' },
    { to: '/shop/sales?cat=Accessories', label: 'Accessories', icon: 'phone', tone: 'acc' },
    { to: '/shop/expenses', label: 'Expense', icon: 'bill', tone: 'exp' },
    { to: '/shop/loans', label: 'Loans', icon: 'hand', tone: 'loan' },
  ]

  return (
    <>
      <section className="sh-hero">
        <div className="sh-hero-text">
          <span className="sh-hello">{greet(user.fullName)}</span>
          <span className="sh-label">{tr('Saved today')}</span>
          <strong className={'sh-big' + (td.saved < 0 ? ' neg' : '')}>{pkr(td.saved)}</strong>
          <span className="sh-sub">{tr('Income')} <b>{pkr(td.income)}</b> · {tr('Spent')} <b>{pkr(td.spent)}</b></span>
        </div>
        <div className="sh-hero-side">
          <Sparkline values={weekSaved} label={tr('Saved per day')} />
          <Link to="/shop/cash" className={'sh-pill' + (closedToday ? '' : ' warn')}>{tr('Cash in drawer')} {pkr(cashBal)} · {closedToday ? '✓' : tr('not checked')}</Link>
        </div>
      </section>
      <section className="card sh-float">
        <div className="card-head"><h2>Money in wallets</h2><Link to="/shop/wallets" className="small">{pkr(allMoney)} ›</Link></div>
        <Donut rows={wallets.map((x) => ({ key: x.w.id, label: x.w.name, value: Math.max(0, x.bal) }))} fmt={rsShort} label="Money in wallets" />
      </section>
      <div className="sh-kpis">
        <Link to="/shop/agent" className="card sh-kpi"><span className="sh-kpi-label">{tr('Fees & commission today')}</span><strong>{pkr(td.fees + td.commission)}</strong><MiniBars values={weekEarned} color="#0d8b7a" /><span className="sh-kpi-foot pos">{tr('Last 7 days')}</span></Link>
        <Link to="/shop/agent" className="card sh-kpi"><span className="sh-kpi-label">{tr('Transactions today')}</span><strong>{n0(td.agentCount)}</strong><MiniBars values={weekCount} color="#3b6fd8" /><span className="sh-kpi-foot blue">{tr('E-money float')} {pkr(eFloat)}</span></Link>
      </div>
      <div className="sh-tiles">
        {tiles.map((x) => <Link key={x.label} to={x.to} className="card sh-tile"><GIcon name={x.icon} tone={x.tone} /><b>{tr(x.label)}</b></Link>)}
      </div>
      {low.length > 0 && <Alert><strong>{tr('Low balance:')}</strong> {low.map((x) => `${x.w.name} ${pkr(x.bal)}`).join(', ')}. {tr('Top up the float so you don’t have to turn customers away.')} <Link to="/shop/wallets">{tr('Wallets')}</Link></Alert>}
      <div className="grid-2">
        <ChartCard title="Income this month" sub={tr('Fees, commission and profit on sales')} to="/shop/savings" link="Savings"><Donut rows={incomeRows} fmt={rsShort} label="Income this month" /></ChartCard>
        <ChartCard title="Spending this month" sub={tr('Shop and home expenses by type')} to="/shop/expenses" link="Expenses"><Donut rows={topExp} fmt={rsShort} label="Spending this month" /></ChartCard>
      </div>
      <div className="grid-2">
        <ChartCard title="Saved per day" sub={tr('Last 2 weeks: fees, commission and sales profit, minus shop and home expenses')} to="/shop/savings" link="Savings"><ColumnChart rows={savedCols} fmt={rsShort} label="Saved per day" /></ChartCard>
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
      </div>
      <div className="grid-2">
        <ChartCard title="Profit by sales category" sub={tr('This month. Photocopy and printing profit')+': '+pkr(mo.photocopyProfit)} to="/shop/sales" link="Sales"><Donut rows={catRows} fmt={rsShort} label="Profit by sales category" /></ChartCard>
        <ChartCard title="Fees & commission this month" to="/shop/agent" link="Transactions"><BarList rows={feeRows} fmt={rsShort} /></ChartCard>
      </div>
      <PoweredBy />
    </>
  )
}
