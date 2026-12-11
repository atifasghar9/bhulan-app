import { greet } from '../i18n'
import { Link } from 'react-router-dom'
import { pkr } from '../lib/format'
import { useCompany } from '../lib/session'
import { useLoad } from '../lib/useLoad'
import { Alert, Badge, Empty, PageHead, Spinner } from '../components/ui'
import { cnicExpiry } from '../lib/cnic'
import { api } from '../lib/api'
import { BarList, ChartCard, ColumnChart, LineChart, dayLabel, monLabel, rsShort } from '../components/charts'
import { ADM_STAGES } from '../shared/admissions'
import { tr } from '../i18n'
import { IdCard, sessionLabel } from './IdCards'
import { addMonths, balances, className, loadCore, localIso, monthEnd, monthLabel, monthStart, t, todayIso, type Attendance, type Invoice, type Payment } from './data'

export default function SchoolDashboard() {
  const { company, user } = useCompany()
  const cid = company.id
  const today = todayIso(), month = monthStart(today)
  const { data, error, loading } = useLoad(async () => {
    const from = new Date(); from.setDate(from.getDate() - 30)
    const [core, inv, pay, attAll, exp, staff, adm] = await Promise.all([
      loadCore(cid), t.list<Invoice>('fee_invoices', cid), t.list<Payment>('fee_payments', cid),
      t.list<Attendance>('student_attendance', cid, { gte: ['date', localIso(from)] }),
      t.list<{ amount: number }>('expenses', cid, { gte: ['date', month], lte: ['date', monthEnd(month)] }),
      api.listEmployees(cid),
      // Admissions are in the demo only for now.
      api.mode === 'demo' ? t.list<{ id: string; stage: string }>('admissions', cid) : Promise.resolve([]),
    ])
    return { ...core, inv, pay, att: attAll.filter((a) => a.date === today), attAll, exp, staff, adm }
  }, [cid])
  if (loading) return <Spinner />
  if (error) return <Alert>{error}</Alert>
  const d = data!
  const active = d.students.filter((s) => s.status === 'active')
  const bal = balances(d.inv, d.pay)
  const pending = active.reduce((s, x) => s + Math.max(0, (bal.get(x.id)?.billed ?? 0) - (bal.get(x.id)?.paid ?? 0)), 0)
  const collected = d.pay.filter((p) => p.paid_on >= month).reduce((s, p) => s + Number(p.amount), 0)
  const billedMonth = d.inv.filter((i) => i.month === month).reduce((s, i) => s + Number(i.amount), 0)
  const spent = d.exp.reduce((s, e) => s + Number(e.amount), 0)
  const present = d.att.filter((a) => a.status === 'present' || a.status === 'late').length
  const absent = d.att.filter((a) => a.status === 'absent').length
  const defaulters = active.map((s) => ({ s, due: (bal.get(s.id)?.billed ?? 0) - (bal.get(s.id)?.paid ?? 0) })).filter((x) => x.due > 0).sort((a, b) => b.due - a.due)
  const cnicAlerts = d.staff.filter((e) => e.status === 'active' && ['expired', 'urgent'].includes(cnicExpiry(e.cnic_expiry).level))
  const perClass = d.classes.map((c) => ({ c, n: active.filter((s) => s.class_id === c.id).length }))
  const maxN = Math.max(1, ...perClass.map((x) => x.n))
  // Graphs: attendance per school day, fees collected per month.
  const days = new Map<string, { p: number; n: number }>()
  for (const a of d.attAll) { const x = days.get(a.date) ?? { p: 0, n: 0 }; x.n++; if (a.status === 'present' || a.status === 'late') x.p++; days.set(a.date, x) }
  const attPts = [...days.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([date, x]) => ({ key: date, label: dayLabel(date), value: Math.round((x.p / x.n) * 100), tip: `${Math.round((x.p / x.n) * 100)}% ${tr('present')} (${x.p}/${x.n})` }))
  const attLow = attPts.length ? Math.max(0, Math.floor((Math.min(...attPts.map((p) => p.value)) - 5) / 10) * 10) : 0
  const months = Array.from({ length: 6 }, (_, i) => addMonths(month, i - 5)).filter((m) => d.inv.some((i) => i.month === m) || d.pay.some((p) => monthStart(p.paid_on) === m))
  const feeCols = months.map((m) => {
    const got = d.pay.filter((p) => monthStart(p.paid_on) === m).reduce((s, p) => s + Number(p.amount), 0)
    const billed = d.inv.filter((i) => i.month === m).reduce((s, i) => s + Number(i.amount), 0)
    return { key: m, label: monLabel(m), value: got, tip: `${monthLabel(m)}: ${pkr(got)} ${tr('collected')}${billed ? ` (${Math.round((got / billed) * 100)}% ${tr('of challans')})` : ''}` }
  })

  return (
    <>
      <PageHead title={greet(user.fullName)}
        sub={`${company.name} · ${new Date().toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' })}`}
        actions={<><Link to="/attendance" className="btn btn-ghost">Mark attendance</Link><Link to="/fees?tab=collect" className="btn btn-primary">Receive fee</Link></>} />
      <div className="kpis">
        <Link to="/students" className="kpi"><span className="kpi-label">Students</span><span className="kpi-value">{active.length}</span><span className="kpi-foot">{d.classes.length} classes · {d.staff.filter((e) => e.status === 'active').length} staff</span></Link>
        <Link to="/attendance" className={'kpi' + (d.att.length ? '' : ' kpi-amber')}><span className="kpi-label">Present today</span><span className="kpi-value">{d.att.length ? `${Math.round((present / d.att.length) * 100)}%` : '-'}</span><span className="kpi-foot">{d.att.length ? `${absent} absent` : 'Not marked yet'}</span></Link>
        <Link to="/fees?tab=payments" className="kpi"><span className="kpi-label">Collected in {monthLabel(month).split(' ')[0]}</span><span className="kpi-value kpi-money pos">{pkr(collected)}</span><span className="kpi-foot">{billedMonth ? `${Math.round((collected / billedMonth) * 100)}% of this month’s challans` : 'No challans yet'}</span></Link>
        <Link to="/fees" className={'kpi' + (pending ? ' kpi-red' : '')}><span className="kpi-label">Pending fees</span><span className="kpi-value kpi-money">{pkr(pending)}</span><span className="kpi-foot">{defaulters.length} students</span></Link>
      </div>
      <div className="chart-row">
        <ChartCard title="Attendance, last 4 weeks" sub={tr('Students present each school day')} to="/attendance" link="Attendance">
          <LineChart points={attPts} min={attLow} max={100} fmt={(n) => `${n}%`} label="Attendance, last 4 weeks" />
        </ChartCard>
        <ChartCard title="Fees collected per month" sub={tr('Money received from parents, with share of challans')} to="/fees?tab=payments" link="Payments">
          <ColumnChart rows={feeCols} fmt={rsShort} label="Fees collected per month" />
        </ChartCard>
      </div>
      <div className="grid-2">
        <section className="card">
          <div className="card-head"><h2>Fee defaulters</h2><Link to="/fees" className="small">See all</Link></div>
          {defaulters.length === 0 ? <Empty title="No pending fees" /> : (
            <ul className="alert-list">
              {defaulters.slice(0, 7).map(({ s, due }) => (
                <li key={s.id}><Link to={`/students/${s.id}`}>
                  <div><strong>{s.full_name}</strong><span className="muted">{className(d.classes.find((c) => c.id === s.class_id))} · {s.guardian_phone || 'no phone'}</span></div>
                  <Badge tone="red">{pkr(due)}</Badge>
                </Link></li>
              ))}
            </ul>
          )}
        </section>
        <div className="stack">
          {active.length > 0 && (
            <section className="card idcard-promo">
              <div className="card-head"><h2>{tr('Student ID cards with QR code')}</h2><Link to="/students/cards" className="small">{tr('All cards')}</Link></div>
              <div className="idcard-promo-body">
                <IdCard s={active[0]} cls={d.classes.find((c) => c.id === active[0].class_id)} session={sessionLabel()} />
                <ul className="idcard-promo-points">
                  <li>{tr('Print cards for one class or the whole school, 10 per A4 page.')}</li>
                  <li>{tr('Scan the QR at the gate to mark attendance in seconds.')}</li>
                </ul>
              </div>
              <div className="row-actions start">
                <Link to="/students/cards" className="btn btn-primary">{tr('Print ID cards')}</Link>
                <Link to="/attendance/scan" className="btn btn-ghost">{tr('Scan ID cards')}</Link>
              </div>
            </section>
          )}
          <section className="card">
            <div className="card-head"><h2>This month</h2><Link to="/expenses" className="small">Expenses</Link></div>
            <div className="money-row"><span>Fees collected</span><strong className="pos">{pkr(collected)}</strong></div>
            <div className="money-row"><span>Expenses</span><strong className="neg">- {pkr(spent)}</strong></div>
            <div className="money-row total"><span>{collected - spent >= 0 ? 'Surplus' : 'Shortfall'}</span><strong>{pkr(Math.abs(collected - spent))}</strong></div>
          </section>
          <section className="card">
            <div className="card-head"><h2>Students per class</h2><Link to="/classes" className="small">Classes</Link></div>
            <ul className="bars">
              {perClass.map(({ c, n }) => (
                <li key={c.id}><span className="bar-label">{className(c)}</span><span className="bar-track"><span className="bar-fill" style={{ width: `${(n / maxN) * 100}%` }} /></span><span className="bar-n">{n}</span></li>
              ))}
            </ul>
          </section>
          {d.adm.length > 0 && (
            <ChartCard title="Admissions" to="/crm" link="Admissions board">
              <BarList rows={ADM_STAGES.map((st) => ({ key: st.value, label: tr(st.label), value: d.adm.filter((a) => a.stage === st.value).length }))} />
            </ChartCard>
          )}
          {cnicAlerts.length > 0 && (
            <Alert kind="error"><strong>Staff CNIC:</strong> {cnicAlerts.map((e) => e.full_name).join(', ')} {cnicAlerts.length > 1 ? 'have' : 'has'} an expired or expiring CNIC. <Link to="/employees?cnic=urgent">Check staff</Link></Alert>
          )}
        </div>
      </div>
    </>
  )
}
