import { useMemo, useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { downloadCsv, pkr } from '../lib/format'
import { Photo } from '../components/PhotoInput'
import { useCompany } from '../lib/session'
import { useLoad } from '../lib/useLoad'
import { Alert, Badge, Empty, PageHead, Spinner } from '../components/ui'
import { balances, className, loadCore, studentFee, t, type Invoice, type Payment } from './data'

export default function Students() {
  const { company } = useCompany()
  const cid = company.id
  const nav = useNavigate()
  const [params, setParams] = useSearchParams()
  const cls = params.get('class') ?? ''
  const [q, setQ] = useState('')
  const [status, setStatus] = useState('active')
  const [dues, setDues] = useState(params.get('dues') === '1')
  const { data, error, loading } = useLoad(async () => {
    const [core, inv, pay] = await Promise.all([loadCore(cid), t.list<Invoice>('fee_invoices', cid), t.list<Payment>('fee_payments', cid)])
    return { ...core, bal: balances(inv, pay) }
  }, [cid])

  const rows = useMemo(() => {
    if (!data) return []
    const s = q.trim().toLowerCase()
    return data.students.filter((x) => {
      if (status !== 'all' && x.status !== status) return false
      if (cls && x.class_id !== cls) return false
      if (dues) { const b = data.bal.get(x.id); if (!b || b.billed - b.paid <= 0) return false }
      return !s || [x.full_name, x.father_name, x.admission_no, x.guardian_phone, x.b_form].some((v) => v?.toLowerCase().includes(s))
    })
  }, [data, q, status, cls, dues])

  if (loading && !data) return <Spinner />
  if (error) return <Alert>{error}</Alert>
  const { classes, bal } = data!
  const cName = (id?: string | null) => className(classes.find((c) => c.id === id))
  const pending = rows.reduce((s, r) => s + Math.max(0, (bal.get(r.id)?.billed ?? 0) - (bal.get(r.id)?.paid ?? 0)), 0)

  function exportCsv() {
    downloadCsv(`${company.name} students.csv`, [
      ['Admission no', 'Name', 'Father', 'Class', 'Roll no', 'B-Form', 'Father CNIC', 'Phone', 'Monthly fee', 'Pending dues', 'Status'],
      ...rows.map((s) => {
        const b = bal.get(s.id)
        return [s.admission_no, s.full_name, s.father_name, cName(s.class_id), s.roll_no, s.b_form, s.father_cnic, s.guardian_phone,
          studentFee(s, classes.find((c) => c.id === s.class_id)), (b?.billed ?? 0) - (b?.paid ?? 0), s.status]
      }),
    ])
  }

  return (
    <>
      <PageHead
        title="Students"
        sub={<>{rows.length} shown · pending dues <strong>{pkr(pending)}</strong></>}
        actions={<>
          <button className="btn btn-ghost" onClick={exportCsv} disabled={!rows.length}>Export (CSV)</button>
          <Link to={`/students/cards${cls ? `?class=${cls}` : ''}`} className="btn btn-ghost">Print ID cards</Link>
          <Link to="/students/new" className="btn btn-primary">+ Admit student</Link>
        </>}
      />
      <div className="filters">
        <input type="search" placeholder="Search name, father, admission no, phone…" value={q} onChange={(e) => setQ(e.target.value)} />
        <select value={cls} onChange={(e) => setParams(e.target.value ? { class: e.target.value } : {})}>
          <option value="">All classes</option>
          {classes.map((c) => <option key={c.id} value={c.id}>{className(c)}</option>)}
        </select>
        <select value={status} onChange={(e) => setStatus(e.target.value)}>
          <option value="active">Current students</option><option value="left">Left</option><option value="graduated">Graduated</option><option value="all">Everyone</option>
        </select>
        <label className="check"><input type="checkbox" checked={dues} onChange={(e) => setDues(e.target.checked)} /> Only with pending fees</label>
      </div>
      {rows.length === 0 ? (
        <div className="card"><Empty title={data!.students.length ? 'No students match' : 'No students yet'}>
          {!classes.length ? <Link to="/classes">First add your classes</Link> : !data!.students.length && <Link to="/students/new">Admit your first student</Link>}
        </Empty></div>
      ) : (
        <div className="card table-card">
          <table className="table">
            <thead><tr><th>Student</th><th>Class</th><th>Guardian phone</th><th className="num">Monthly fee</th><th className="num">Pending</th></tr></thead>
            <tbody>
              {rows.map((s) => {
                const b = bal.get(s.id), due = (b?.billed ?? 0) - (b?.paid ?? 0)
                return (
                  <tr key={s.id} onClick={() => nav(`/students/${s.id}`)}>
                    <td>
                      <div className="person">
                        <Photo src={s.photo} name={s.full_name} className={s.gender === 'female' ? 'pink' : ''} />
                        <div><strong>{s.full_name}</strong><span className="muted">{s.admission_no || '-'} · s/o, d/o {s.father_name || '-'}</span></div>
                      </div>
                    </td>
                    <td data-label="Class">{cName(s.class_id)}{s.roll_no && <span className="muted"> · Roll {s.roll_no}</span>}</td>
                    <td data-label="Phone" className="hide-sm">{s.guardian_phone || '-'}</td>
                    <td data-label="Monthly fee" className="num hide-sm">{pkr(studentFee(s, classes.find((c) => c.id === s.class_id)))}{s.discount_pct > 0 && <span className="muted small"> (-{s.discount_pct}%)</span>}</td>
                    <td data-label="Pending" className="num">{due > 0 ? <Badge tone="red">{pkr(due)}</Badge> : <Badge tone="green">Clear</Badge>}</td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      )}
    </>
  )
}
