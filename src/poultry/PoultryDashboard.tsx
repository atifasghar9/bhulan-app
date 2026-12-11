import { greet } from '../i18n'
import { Link, useNavigate } from 'react-router-dom'
import { fmtDate, pkr } from '../lib/format'
import { useCompany } from '../lib/session'
import { useLoad } from '../lib/useLoad'
import { Alert, Badge, Empty, PageHead, Spinner } from '../components/ui'
import { monthStart } from '../school/data'
import { loadLoans } from '../hr/loans'
import { ChartCard, ColumnChart, LineChart, dayLabel, monLabel, rsShort } from '../components/charts'
import { addMonths } from '../school/data'
import { tr } from '../i18n'
import { addDays, ageLabel, eggStock, flockStats, loadFarm, n0, receivables, shedName, stock, todayIso } from './data'

export default function PoultryDashboard() {
  const { company, user } = useCompany()
  const cid = company.id
  const nav = useNavigate()
  const { data, error, loading } = useLoad(async () => {
    const [farm, loans] = await Promise.all([loadFarm(cid), loadLoans(cid)])
    return { ...farm, loans: loans.loans }
  }, [cid])
  if (loading) return <Spinner />
  if (error) return <Alert>{error}</Alert>
  const d = data!
  const today = todayIso(), month = monthStart(today)
  const active = d.flocks.filter((f) => f.status === 'active').map((f) => ({ f, s: flockStats(f, d) }))
  const broilers = active.filter((x) => x.f.kind === 'broiler').reduce((s, x) => s + x.s.live, 0)
  const layers = active.filter((x) => x.f.kind === 'layer').reduce((s, x) => s + x.s.live, 0)
  const doneToday = active.filter((x) => d.daily.some((r) => r.flock_id === x.f.id && r.date === today)).length
  const layerRows = active.filter((x) => x.f.kind === 'layer').map((x) => d.daily.filter((r) => r.flock_id === x.f.id).pop()).filter(Boolean)
  const eggDay = layerRows.reduce((m, r) => (r!.date > m ? r!.date : m), '')
  const eggsLast = layerRows.filter((r) => r!.date === eggDay).reduce((s, r) => s + r!.eggs_a + r!.eggs_b + r!.eggs_broken, 0)
  const deathsToday = d.daily.filter((r) => r.date === today).reduce((s, r) => s + r.mortality, 0)
  const dues = receivables(d).filter((r) => r.due > 0)
  const due = dues.reduce((s, r) => s + r.due, 0)
  const activeIds = new Set(active.map((x) => x.f.id))
  const health = d.health.filter((h) => !h.done_on && activeIds.has(h.flock_id) && h.due_on <= addDays(today, 2))
  const overdue = health.filter((h) => h.due_on < today).length
  const low = stock(d).filter((x) => x.low)
  const sales = d.sales.filter((s) => s.date >= month).reduce((s, x) => s + Number(x.amount), 0)
  const spent = d.expenses.filter((e) => e.date >= month).reduce((s, e) => s + Number(e.amount), 0)
    + d.moves.filter((m) => m.qty > 0 && m.date >= month).reduce((s, m) => s + Number(m.qty) * Number(m.rate), 0)
    + d.salaries.filter((p) => p.paid_on >= month).reduce((s, p) => s + Number(p.net), 0)
  const requests = d.loans.filter((l) => l.status === 'requested').length
  // Graphs: eggs per day (last 4 weeks) and sales per month (last 6 months).
  const since = addDays(today, -27)
  const eggDays = new Map<string, number>()
  for (const r of d.daily) if (r.date >= since && r.date <= today && (r.eggs_a || r.eggs_b || r.eggs_broken)) eggDays.set(r.date, (eggDays.get(r.date) ?? 0) + r.eggs_a + r.eggs_b + r.eggs_broken)
  const eggPts = [...eggDays.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([date, v]) => ({ key: date, label: dayLabel(date), value: v, tip: `${n0(v)} ${tr('eggs')}` }))
  const deathDays = new Map<string, number>()
  for (const r of d.daily) if (r.date >= since && r.date <= today) deathDays.set(r.date, (deathDays.get(r.date) ?? 0) + r.mortality)
  const deathPts = [...deathDays.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([date, v]) => ({ key: date, label: dayLabel(date), value: v, tip: `${dayLabel(date)}: ${v} ${tr('deaths')}` }))
  const saleCols = Array.from({ length: 6 }, (_, i) => addMonths(month, i - 5)).map((m) => {
    const v = d.sales.filter((x) => x.date >= m && x.date < addMonths(m, 1)).reduce((t, x) => t + Number(x.amount), 0)
    return { key: m, label: monLabel(m), value: v, tip: `${monLabel(m)}: ${pkr(v)}` }
  }).filter((x, i, a) => x.value > 0 || a.slice(0, i).some((y) => y.value > 0))

  return (
    <>
      <PageHead title={greet(user.fullName)}
        sub={`${company.name} · ${new Date().toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' })}`}
        actions={<><Link to="/sales?tab=new" className="btn btn-ghost">Record sale</Link><Link to="/daily" className="btn btn-primary">Daily entry</Link></>} />
      <div className="kpis">
        <Link to="/flocks" className="kpi"><span className="kpi-label">Birds on farm</span><span className="kpi-value">{n0(broilers + layers)}</span><span className="kpi-foot">{n0(broilers)} broilers · {n0(layers)} layers</span></Link>
        <Link to="/daily" className={'kpi' + (doneToday < active.length ? ' kpi-amber' : '')}><span className="kpi-label">Today’s entries</span><span className="kpi-value">{doneToday}/{active.length}</span><span className="kpi-foot">{deathsToday} deaths reported today</span></Link>
        <Link to="/sales" className="kpi"><span className="kpi-label">Eggs</span><span className="kpi-value">{n0(eggsLast)}</span><span className="kpi-foot">{eggDay === today ? 'today' : eggDay ? fmtDate(eggDay) : 'no entry'} · {n0(eggStock(d))} trays in stock</span></Link>
        <Link to="/sales?tab=dues" className={'kpi' + (due ? ' kpi-red' : '')}><span className="kpi-label">To receive</span><span className="kpi-value kpi-money">{pkr(due)}</span><span className="kpi-foot">{dues.length} traders</span></Link>
      </div>
      <div className={'chart-row' + (eggPts.length > 1 ? ' chart-row-3' : '')}>
        {eggPts.length > 1 && <ChartCard title="Eggs per day" sub={tr('Last 4 weeks, all layer flocks')} to="/daily" link="Daily entry"><LineChart points={eggPts} fmt={n0} label="Eggs per day" /></ChartCard>}
        <ChartCard title="Deaths per day" sub={tr('Last 4 weeks, all active flocks')}><ColumnChart rows={deathPts} label="Deaths per day" /></ChartCard>
        <ChartCard title="Sales per month" to="/sales" link="Sales"><ColumnChart rows={saleCols} fmt={rsShort} label="Sales per month" /></ChartCard>
      </div>
      <div className="grid-2">
        <section className="card table-card">
          <div className="card-head pad"><h2>Active flocks</h2><Link to="/flocks" className="small">All flocks</Link></div>
          {active.length === 0 ? <Empty title="No active flocks"><Link to="/flocks">Place a flock</Link></Empty> : (
            <table className="table">
              <thead><tr><th>Flock</th><th className="num">Age</th><th className="num">Alive</th><th className="num">Mort.</th><th className="num">FCR / lay</th><th>Today</th></tr></thead>
              <tbody>
                {active.map(({ f, s }) => (
                  <tr key={f.id} onClick={() => nav(`/flocks/${f.id}`)}>
                    <td><strong>{f.code}</strong><span className="muted block small">{shedName(d, f.shed_id)}</span></td>
                    <td data-label="Age" className="num">{ageLabel(s.age)}</td>
                    <td data-label="Alive" className="num">{n0(s.live)}</td>
                    <td data-label="Mortality" className="num"><span className={s.mortalityPct > 5 ? 'neg' : ''}>{s.mortalityPct.toFixed(1)}%</span></td>
                    <td data-label="FCR / lay" className="num">{f.kind === 'broiler' ? (s.fcr ? s.fcr.toFixed(2) : '-') : s.layPct != null ? `${s.layPct.toFixed(0)}%` : '-'}{f.kind === 'broiler' && s.weightG ? <span className="muted block small">{n0(s.weightG)} g</span> : null}</td>
                    <td data-label="Today">{s.lastEntry === today ? <Badge tone="green">Done</Badge> : <Badge tone="amber">Pending</Badge>}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </section>
        <div className="stack">
          <section className="card">
            <div className="card-head"><h2>Vaccines & medicine</h2><Link to="/health" className="small">Full schedule</Link></div>
            {health.length === 0 ? <p className="muted">Nothing due in the next 2 days.</p> : (
              <ul className="alert-list">
                {health.slice(0, 6).map((h) => {
                  const f = d.flocks.find((x) => x.id === h.flock_id)!
                  return <li key={h.id}><Link to={`/flocks/${f.id}?tab=health`}><div><strong>{h.name}</strong><span className="muted">{f.code} · {h.method}</span></div><Badge tone={h.due_on < today ? 'red' : h.due_on === today ? 'amber' : 'navy'}>{h.due_on < today ? 'Overdue' : h.due_on === today ? 'Today' : 'Soon'}</Badge></Link></li>
                })}
              </ul>
            )}
            {overdue > 0 && <p className="neg small" style={{ marginTop: 8 }}>{overdue} task{overdue > 1 ? 's are' : ' is'} overdue.</p>}
          </section>
          <section className="card">
            <div className="card-head"><h2>This month</h2><Link to="/expenses" className="small">Expenses</Link></div>
            <div className="money-row"><span>Sales</span><strong className="pos">{pkr(sales)}</strong></div>
            <div className="money-row"><span>Purchases, expenses and salaries</span><strong className="neg">- {pkr(spent)}</strong></div>
            <div className="money-row total"><span>Cash {sales - spent >= 0 ? 'surplus' : 'shortfall'}</span><strong>{pkr(Math.abs(sales - spent))}</strong></div>
          </section>
          {low.length > 0 && (
            <Alert kind="error"><strong>Low stock:</strong> {low.map((x) => `${x.item.name} (${n0(x.qty)} ${x.item.unit})`).join(', ')}. <Link to="/store">Open store</Link></Alert>
          )}
          {requests > 0 && <Alert kind="info"><strong>{requests} loan request{requests > 1 ? 's' : ''}</strong> waiting for approval. <Link to="/loans?tab=requests">Review</Link></Alert>}
        </div>
      </div>
    </>
  )
}
