import { Link, useNavigate, useParams } from 'react-router-dom'
import { useState } from 'react'
import { api } from '../lib/api'
import { cnicExpiry } from '../lib/cnic'
import { errMsg, fmtDate, initials, pkr } from '../lib/format'
import { useCompany } from '../lib/session'
import { useLoad } from '../lib/useLoad'
import { EMPLOYMENT_TYPES, can } from '../lib/types'
import { Alert, CnicBadge, PageHead, Spinner } from '../components/ui'
import { StatusBadge } from './Employees'

export default function EmployeeView() {
  const { id = '' } = useParams()
  const { role } = useCompany()
  const nav = useNavigate()
  const [err, setErr] = useState('')
  const { data: e, error, loading } = useLoad(() => api.getEmployee(id), [id])

  if (loading) return <Spinner />
  if (error) return <Alert>{error}</Alert>
  if (!e) return <Alert>Employee not found.</Alert>

  const x = cnicExpiry(e.cnic_expiry)
  const rows = (pairs: [string, React.ReactNode][]) => (
    <dl className="dl">{pairs.map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v || '-'}</dd></div>)}</dl>
  )

  async function remove() {
    if (!confirm(`Delete ${e!.full_name}? This cannot be undone. To keep history, set the status to Resigned instead.`)) return
    try { await api.deleteEmployee(e!.id); nav('/employees') } catch (er) { setErr(errMsg(er)) }
  }

  return (
    <>
      <div className="crumbs"><Link to="/employees">Employees</Link> / {e.full_name}</div>
      <PageHead
        title={e.full_name}
        sub={<>{e.employee_code || 'No code'} · {e.designation || 'No designation'} · <StatusBadge s={e.status} /></>}
        actions={<>
          {can.deleteEmployees(role) && <button className="btn btn-danger-ghost" onClick={remove}>Delete</button>}
          {can.editEmployees(role) && <Link className="btn btn-primary" to={`/employees/${e.id}/edit`}>Edit</Link>}
        </>}
      />
      {err && <Alert>{err}</Alert>}
      {(x.level === 'expired' || x.level === 'urgent' || x.level === 'soon') && (
        <Alert kind={x.level === 'soon' ? 'info' : 'error'}>CNIC {x.label.toLowerCase()} ({fmtDate(e.cnic_expiry)}). Ask for a renewed copy.</Alert>
      )}

      <div className="profile-head card">
        <span className="avatar lg">{initials(e.full_name)}</span>
        <div>
          <strong>{e.full_name}</strong>
          <span className="muted">s/o, d/o {e.father_name || '-'}</span>
          <span className="muted">{e.phone || 'No phone'}{e.email ? ' · ' + e.email : ''}</span>
        </div>
      </div>

      <div className="grid-2">
        <section className="card">
          <h2>Identity</h2>
          {rows([
            ['CNIC', <span className="mono">{e.cnic}</span>],
            ['CNIC expiry', <>{fmtDate(e.cnic_expiry)} <CnicBadge expiry={e.cnic_expiry} /></>],
            ['Date of birth', fmtDate(e.date_of_birth)],
            ['Gender', e.gender ? e.gender[0].toUpperCase() + e.gender.slice(1) : ''],
            ['Marital status', e.marital_status],
            ['City', e.city],
            ['Address', e.address],
            ['Emergency contact', e.emergency_contact],
          ])}
        </section>
        <section className="card">
          <h2>Job</h2>
          {rows([
            ['Department', e.department],
            ['Designation', e.designation],
            ['Site / branch', e.site],
            ['Employment type', EMPLOYMENT_TYPES.find((t) => t.value === e.employment_type)?.label],
            ['Joining date', fmtDate(e.joining_date)],
          ])}
          <h2>Pay and statutory</h2>
          {rows([
            ['Basic salary', pkr(e.basic_salary)],
            ['EOBI number', e.eobi_number],
            ['Social security (PESSI/SESSI)', e.social_security_number],
            ['Bank', e.bank_name],
            ['Account / IBAN', <span className="mono">{e.bank_account}</span>],
          ])}
        </section>
      </div>
      {e.notes && <section className="card"><h2>Notes</h2><p className="pre">{e.notes}</p></section>}
    </>
  )
}
