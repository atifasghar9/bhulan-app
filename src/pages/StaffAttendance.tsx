import { useState } from 'react'
import { api } from '../lib/api'
import { errMsg, fmtDate, initials } from '../lib/format'
import { useCompany } from '../lib/session'
import { useLoad } from '../lib/useLoad'
import { Alert, Badge, Empty, PageHead, Spinner } from '../components/ui'
import { t, todayIso } from '../school/data'

interface SA { id: string; employee_id: string; date: string; status: string; check_in?: string | null; check_out?: string | null; in_distance_m?: number | null; method: string }
const time = (iso?: string | null) => (iso ? new Date(iso).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' }) : '-')
const STATUS = [['present', 'Present', 'green'], ['late', 'Late', 'amber'], ['half_day', 'Half day', 'amber'], ['leave', 'Leave', 'navy'], ['absent', 'Absent', 'red']] as const

export default function StaffAttendance() {
  const { company } = useCompany()
  const cid = company.id
  const [date, setDate] = useState(todayIso())
  const [msg, setMsg] = useState('')
  const { data, error, loading, reload } = useLoad(async () => {
    const [emps, att] = await Promise.all([api.listEmployees(cid), t.list<SA>('staff_attendance', cid, { eq: { date } })])
    return { emps: emps.filter((e) => e.status === 'active' || e.status === 'on_leave'), att }
  }, [cid, date])

  async function mark(employee_id: string, status: string) {
    setMsg('')
    try { await t.upsert('staff_attendance', cid, [{ employee_id, date, status, method: 'manual' }], ['employee_id', 'date']); reload() }
    catch (e) { setMsg(errMsg(e)) }
  }

  if (loading && !data) return <Spinner />
  if (error) return <Alert>{error}</Alert>
  const { emps, att } = data!
  const by = new Map(att.map((a) => [a.employee_id, a]))
  const count = (s: string) => att.filter((a) => a.status === s).length

  return (
    <>
      <PageHead title="Staff attendance" sub={<>{fmtDate(date)} · {count('present') + count('late')} in · {count('absent')} absent · {emps.length - att.length} not checked in</>}
        actions={<input type="date" value={date} max={todayIso()} onChange={(e) => e.target.value && setDate(e.target.value)} className="w-auto" />} />
      {company.geo_lat == null && <Alert kind="info">Set the workplace location in Company profile so staff can check in from their phones.</Alert>}
      {msg && <Alert>{msg}</Alert>}
      <section className="card table-card">
        {emps.length === 0 ? <Empty title="No staff yet" /> : (
          <table className="table">
            <thead><tr><th>Staff</th><th>In</th><th>Out</th><th>How</th><th>Status</th></tr></thead>
            <tbody>
              {emps.map((e) => {
                const a = by.get(e.id)
                const st = STATUS.find((s) => s[0] === a?.status)
                return (
                  <tr key={e.id} className="no-click">
                    <td><div className="person"><span className="avatar sm">{initials(e.full_name)}</span><div><strong>{e.full_name}</strong><span className="muted">{e.designation || '-'}</span></div></div></td>
                    <td data-label="In">{time(a?.check_in)}</td>
                    <td data-label="Out">{time(a?.check_out)}</td>
                    <td data-label="How" className="hide-sm">{a ? (a.method === 'gps' ? `Phone · ${a.in_distance_m ?? '?'} m` : 'Marked by admin') : '-'}</td>
                    <td data-label="Status">
                      <div className="status-pick">
                        {st && <Badge tone={st[2]}>{st[1]}</Badge>}
                        <select value="" onChange={(ev) => ev.target.value && mark(e.id, ev.target.value)} aria-label="Change status">
                          <option value="">{a ? 'Change' : 'Mark'}</option>
                          {STATUS.map((s) => <option key={s[0]} value={s[0]}>{s[1]}</option>)}
                        </select>
                      </div>
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        )}
      </section>
    </>
  )
}
