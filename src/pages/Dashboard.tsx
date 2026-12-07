import { Link } from 'react-router-dom'
import { api } from '../lib/api'
import { cnicExpiry } from '../lib/cnic'
import { fmtDate, pkr } from '../lib/format'
import { useCompany } from '../lib/session'
import { useLoad } from '../lib/useLoad'
import { can } from '../lib/types'
import { Alert, CnicBadge, Empty, PageHead, Spinner } from '../components/ui'

export default function Dashboard() {
  const { company, role, user } = useCompany()
  const canView = can.viewEmployees(role)
  const { data, error, loading } = useLoad(
    () => (canView ? api.listEmployees(company.id) : Promise.resolve([])),
    [company.id, canView],
  )

  const hello = `Assalam o Alaikum${user.fullName ? ', ' + user.fullName.split(' ')[0] : ''}`

  if (!canView) {
    return (
      <>
        <PageHead title={hello} sub={company.name} />
        <div className="card stack"><p>Your account is set up. Check in from your phone when you arrive at work.</p><Link to="/checkin" className="btn btn-primary">Check in now</Link></div>
      </>
    )
  }

  if (loading) return <Spinner />
  if (error) return <Alert>{error}</Alert>
  const all = data ?? []
  const current = all.filter((e) => e.status === 'active' || e.status === 'on_leave')
  const withExp = current.map((e) => ({ e, x: cnicExpiry(e.cnic_expiry) }))
  const expired = withExp.filter((w) => w.x.level === 'expired')
  const urgent = withExp.filter((w) => w.x.level === 'urgent')
  const soon = withExp.filter((w) => w.x.level === 'soon')
  const missing = withExp.filter((w) => w.x.level === 'missing' || !w.e.cnic)
  const alerts = [...expired, ...urgent, ...soon].sort((a, b) => (a.x.days ?? 0) - (b.x.days ?? 0))
  const payroll = current.reduce((s, e) => s + (e.basic_salary ?? 0), 0)

  const byDept = new Map<string, number>()
  current.forEach((e) => byDept.set(e.department || 'No department', (byDept.get(e.department || 'No department') ?? 0) + 1))
  const depts = [...byDept.entries()].sort((a, b) => b[1] - a[1])
  const maxDept = Math.max(1, ...depts.map((d) => d[1]))

  return (
    <>
      <PageHead
        title={hello}
        sub={`${company.name} · ${new Date().toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' })}`}
        actions={can.editEmployees(role) && <Link to="/employees/new" className="btn btn-primary">+ Add employee</Link>}
      />

      <div className="kpis">
        <Link to="/employees" className="kpi">
          <span className="kpi-label">Active employees</span>
          <span className="kpi-value">{current.length}</span>
          <span className="kpi-foot">{all.length - current.length} left the company</span>
        </Link>
        <Link to="/employees?cnic=expired" className={'kpi' + (expired.length ? ' kpi-red' : '')}>
          <span className="kpi-label">CNIC expired</span>
          <span className="kpi-value">{expired.length}</span>
          <span className="kpi-foot">Renew now</span>
        </Link>
        <Link to="/employees?cnic=urgent" className={'kpi' + (urgent.length ? ' kpi-amber' : '')}>
          <span className="kpi-label">CNIC expiring in 30 days</span>
          <span className="kpi-value">{urgent.length}</span>
          <span className="kpi-foot">{soon.length} more within 90 days</span>
        </Link>
        <div className="kpi">
          <span className="kpi-label">Monthly basic salaries</span>
          <span className="kpi-value kpi-money">{pkr(payroll)}</span>
          <span className="kpi-foot">Before allowances and deductions</span>
        </div>
      </div>

      <div className="grid-2">
        <section className="card">
          <div className="card-head">
            <h2>CNIC alerts</h2>
            <span className="muted">Expired or expiring within 90 days</span>
          </div>
          {alerts.length === 0 ? (
            <Empty title="All CNICs are valid">No CNIC expires in the next 90 days.</Empty>
          ) : (
            <ul className="alert-list">
              {alerts.map(({ e }) => (
                <li key={e.id}>
                  <Link to={`/employees/${e.id}`}>
                    <div>
                      <strong>{e.full_name}</strong>
                      <span className="muted">{e.designation || '-'} · {e.cnic || 'No CNIC'} · {fmtDate(e.cnic_expiry)}</span>
                    </div>
                    <CnicBadge expiry={e.cnic_expiry} />
                  </Link>
                </li>
              ))}
            </ul>
          )}
          {missing.length > 0 && (
            <p className="muted small">{missing.length} employee{missing.length > 1 ? 's have' : ' has'} no CNIC or expiry date on file.</p>
          )}
        </section>

        <section className="card">
          <div className="card-head"><h2>Headcount by department</h2></div>
          {depts.length === 0 ? (
            <Empty title="No employees yet">
              {can.editEmployees(role) && <Link to="/employees/new">Add your first employee</Link>}
            </Empty>
          ) : (
            <ul className="bars">
              {depts.map(([d, n]) => (
                <li key={d}>
                  <span className="bar-label">{d}</span>
                  <span className="bar-track"><span className="bar-fill" style={{ width: `${(n / maxDept) * 100}%` }} /></span>
                  <span className="bar-n">{n}</span>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </>
  )
}
