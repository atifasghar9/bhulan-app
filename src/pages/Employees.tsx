import { useMemo, useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { api } from '../lib/api'
import { cnicExpiry } from '../lib/cnic'
import { downloadCsv, fmtDate, initials, pkr } from '../lib/format'
import { useCompany } from '../lib/session'
import { useLoad } from '../lib/useLoad'
import { EMPLOYMENT_TYPES, STATUSES, can } from '../lib/types'
import { Alert, Badge, CnicBadge, Empty, PageHead, Spinner } from '../components/ui'

const CNIC_FILTERS = [
  { value: '', label: 'Any CNIC status' },
  { value: 'expired', label: 'CNIC expired' },
  { value: 'urgent', label: 'Expiring in 30 days' },
  { value: 'soon', label: 'Expiring in 31–90 days' },
  { value: 'missing', label: 'No expiry date' },
]

export default function Employees() {
  const { company, role } = useCompany()
  const nav = useNavigate()
  const [params, setParams] = useSearchParams()
  const [q, setQ] = useState('')
  const [dept, setDept] = useState('')
  const [status, setStatus] = useState('current')
  const cnic = params.get('cnic') ?? ''
  const { data, error, loading } = useLoad(() => api.listEmployees(company.id), [company.id])

  const depts = useMemo(() => [...new Set((data ?? []).map((e) => e.department).filter(Boolean))].sort() as string[], [data])

  const rows = useMemo(() => {
    const s = q.trim().toLowerCase()
    return (data ?? []).filter((e) => {
      if (status === 'current' && !(e.status === 'active' || e.status === 'on_leave')) return false
      if (status !== 'current' && status !== 'all' && e.status !== status) return false
      if (dept && e.department !== dept) return false
      if (cnic && cnicExpiry(e.cnic_expiry).level !== cnic) return false
      if (!s) return true
      return [e.full_name, e.employee_code, e.cnic, e.phone, e.designation, e.department, e.site]
        .some((v) => v?.toLowerCase().includes(s))
    })
  }, [data, q, dept, status, cnic])

  function exportCsv() {
    const typeLabel = (v?: string | null) => EMPLOYMENT_TYPES.find((t) => t.value === v)?.label ?? ''
    downloadCsv(`${company.name} employees.csv`, [
      ['Code', 'Name', 'Father name', 'CNIC', 'CNIC expiry', 'Phone', 'Department', 'Designation', 'Site', 'Type', 'Joining date', 'Status', 'Basic salary (PKR)', 'EOBI no', 'Social security no', 'Bank', 'Account / IBAN'],
      ...rows.map((e) => [e.employee_code, e.full_name, e.father_name, e.cnic, e.cnic_expiry, e.phone, e.department, e.designation, e.site, typeLabel(e.employment_type), e.joining_date, e.status, e.basic_salary, e.eobi_number, e.social_security_number, e.bank_name, e.bank_account]),
    ])
  }

  return (
    <>
      <PageHead
        title="Employees"
        sub={data ? `${rows.length} of ${data.length} shown` : undefined}
        actions={<>
          <button className="btn btn-ghost" onClick={exportCsv} disabled={!rows.length}>Export to Excel (CSV)</button>
          {can.editEmployees(role) && <Link to="/employees/new" className="btn btn-primary">+ Add employee</Link>}
        </>}
      />

      <div className="filters">
        <input type="search" placeholder="Search name, code, CNIC, phone…" value={q} onChange={(e) => setQ(e.target.value)} />
        <select value={dept} onChange={(e) => setDept(e.target.value)}>
          <option value="">All departments</option>
          {depts.map((d) => <option key={d}>{d}</option>)}
        </select>
        <select value={status} onChange={(e) => setStatus(e.target.value)}>
          <option value="current">Active and on leave</option>
          <option value="all">Everyone</option>
          {STATUSES.map((s) => <option key={s.value} value={s.value}>{s.label}</option>)}
        </select>
        <select value={cnic} onChange={(e) => { const v = e.target.value; setParams(v ? { cnic: v } : {}) }}>
          {CNIC_FILTERS.map((f) => <option key={f.value} value={f.value}>{f.label}</option>)}
        </select>
      </div>

      {loading ? <Spinner /> : error ? <Alert>{error}</Alert> : rows.length === 0 ? (
        <div className="card">
          <Empty title={data?.length ? 'No one matches these filters' : 'No employees yet'}>
            {!data?.length && can.editEmployees(role) && <Link to="/employees/new">Add your first employee</Link>}
          </Empty>
        </div>
      ) : (
        <div className="card table-card">
          <table className="table">
            <thead>
              <tr>
                <th>Employee</th><th>CNIC</th><th>Department</th><th>Joined</th><th className="num">Basic salary</th><th>Status</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((e) => (
                <tr key={e.id} onClick={() => nav(`/employees/${e.id}`)} tabIndex={0} onKeyDown={(k) => k.key === 'Enter' && nav(`/employees/${e.id}`)}>
                  <td>
                    <div className="person">
                      <span className="avatar sm">{initials(e.full_name)}</span>
                      <div>
                        <strong>{e.full_name}</strong>
                        <span className="muted">{e.employee_code || '-'} · {e.designation || '-'}</span>
                      </div>
                    </div>
                  </td>
                  <td data-label="CNIC">
                    <div className="cell-stack"><span className="mono">{e.cnic || '-'}</span><CnicBadge expiry={e.cnic_expiry} /></div>
                  </td>
                  <td data-label="Department" className="hide-sm">{e.department || '-'}<span className="muted block">{e.site}</span></td>
                  <td data-label="Joined" className="hide-sm">{fmtDate(e.joining_date)}</td>
                  <td data-label="Basic salary" className="num hide-sm">{pkr(e.basic_salary)}</td>
                  <td data-label="Status"><StatusBadge s={e.status} /></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </>
  )
}

export function StatusBadge({ s }: { s: string }) {
  const label = STATUSES.find((x) => x.value === s)?.label ?? s
  return <Badge tone={s === 'active' ? 'green' : s === 'on_leave' ? 'amber' : 'grey'}>{label}</Badge>
}
