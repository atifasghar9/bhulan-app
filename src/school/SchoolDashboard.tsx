import { Link } from 'react-router-dom'
import { pkr } from '../lib/format'
import { useCompany } from '../lib/session'
import { useLoad } from '../lib/useLoad'
import { Alert, Badge, Empty, PageHead, Spinner } from '../components/ui'
import { cnicExpiry } from '../lib/cnic'
import { api } from '../lib/api'
import { balances, className, loadCore, monthEnd, monthLabel, monthStart, t, todayIso, type Attendance, type Invoice, type Payment } from './data'

export default function SchoolDashboard() {
  const { company, user } = useCompany()
  const cid = company.id
  const today = todayIso(), month = monthStart(today)
  const { data, error, loading } = useLoad(async () => {
    const [core, inv, pay, att, exp, staff] = await Promise.all([
      loadCore(cid), t.list<Invoice>('fee_invoices', cid), t.list<Payment>('fee_payments', cid),
      t.list<Attendance>('student_attendance', cid, { eq: { date: today } }),
      t.list<{ amount: number }>('expenses', cid, { gte: ['date', month], lte: ['date', monthEnd(month)] }),
      api.listEmployees(cid),
    ])
    return { ...core, inv, pay, att, exp, staff }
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

  return (
    <>
      <PageHead title={`Assalam o Alaikum${user.fullName ? ', ' + user.fullName.split(' ')[0] : ''}`}
        sub={`${company.name} · ${new Date().toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' })}`}
        actions={<><Link to="/attendance" className="btn btn-ghost">Mark attendance</Link><Link to="/fees?tab=collect" className="btn btn-primary">Receive fee</Link></>} />
      <div className="kpis">
        <Link to="/students" className="kpi"><span className="kpi-label">Students</span><span className="kpi-value">{active.length}</span><span className="kpi-foot">{d.classes.length} classes · {d.staff.filter((e) => e.status === 'active').length} staff</span></Link>
        <Link to="/attendance" className={'kpi' + (d.att.length ? '' : ' kpi-amber')}><span className="kpi-label">Present today</span><span className="kpi-value">{d.att.length ? `${Math.round((present / d.att.length) * 100)}%` : '-'}</span><span className="kpi-foot">{d.att.length ? `${absent} absent` : 'Not marked yet'}</span></Link>
        <Link to="/fees?tab=payments" className="kpi"><span className="kpi-label">Collected in {monthLabel(month).split(' ')[0]}</span><span className="kpi-value kpi-money pos">{pkr(collected)}</span><span className="kpi-foot">{billedMonth ? `${Math.round((collected / billedMonth) * 100)}% of this month’s challans` : 'No challans yet'}</span></Link>
        <Link to="/fees" className={'kpi' + (pending ? ' kpi-red' : '')}><span className="kpi-label">Pending fees</span><span className="kpi-value kpi-money">{pkr(pending)}</span><span className="kpi-foot">{defaulters.length} students</span></Link>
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
          {cnicAlerts.length > 0 && (
            <Alert kind="error"><strong>Staff CNIC:</strong> {cnicAlerts.map((e) => e.full_name).join(', ')} {cnicAlerts.length > 1 ? 'have' : 'has'} an expired or expiring CNIC. <Link to="/employees?cnic=urgent">Check staff</Link></Alert>
          )}
        </div>
      </div>
    </>
  )
}
