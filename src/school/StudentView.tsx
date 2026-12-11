import { useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { errMsg, fmtDate, pkr } from '../lib/format'
import { IdCard, sessionLabel } from './IdCards'
import { Photo, PhotoInput } from '../components/PhotoInput'
import { useCompany } from '../lib/session'
import { useLoad } from '../lib/useLoad'
import { can } from '../lib/types'
import { Alert, Badge, ConfirmButton, PageHead, Spinner } from '../components/ui'
import {
  ATT, className, computeResults, loadCore, monthLabel, studentFee, t,
  type Attendance, type Exam, type Invoice, type Mark, type Payment, type Subject,
} from './data'

export default function StudentView() {
  const { id = '' } = useParams()
  const { company, role } = useCompany()
  const cid = company.id
  const nav = useNavigate()
  const [err, setErr] = useState('')
  const [editPhoto, setEditPhoto] = useState(false)
  const { data, error, loading, reload } = useLoad(async () => {
    const [core, inv, pay, att, exams, subjects] = await Promise.all([
      loadCore(cid),
      t.list<Invoice>('fee_invoices', cid, { eq: { student_id: id } }),
      t.list<Payment>('fee_payments', cid, { eq: { student_id: id } }),
      t.list<Attendance>('student_attendance', cid, { eq: { student_id: id } }),
      t.list<Exam>('exams', cid, { order: 'start_date' }),
      t.list<Subject>('class_subjects', cid, { order: 'sort_order' }),
    ])
    const s = core.students.find((x) => x.id === id)
    const marks = s ? await t.list<Mark>('exam_marks', cid, { eq: { student_id: id } }) : []
    return { ...core, s, inv, pay, att, exams, subjects, marks }
  }, [cid, id])

  if (loading) return <Spinner />
  if (error) return <Alert>{error}</Alert>
  const d = data!
  const s = d.s
  if (!s) return <Alert>Student not found.</Alert>
  const cls = d.classes.find((c) => c.id === s.class_id)

  // Fee ledger with running balance
  type L = { date: string; text: string; debit: number; credit: number; ref?: string }
  const ledger: L[] = [
    ...d.inv.map((i) => ({ date: i.month, text: `${i.title}, ${monthLabel(i.month)}`, debit: Number(i.amount), credit: 0 })),
    ...d.pay.map((p) => ({ date: p.paid_on, text: `Paid (${p.method})${p.receipt_no ? ' · ' + p.receipt_no : ''}`, debit: 0, credit: Number(p.amount), ref: p.id })),
  ].sort((a, b) => a.date.localeCompare(b.date) || b.debit - a.debit)
  let run = 0
  const ledgerRows = ledger.map((l) => ({ ...l, bal: (run += l.debit - l.credit) }))
  const due = run

  const attCount = (st: string) => d.att.filter((a) => a.status === st).length
  const attPct = d.att.length ? Math.round(((attCount('present') + attCount('late')) / d.att.length) * 100) : null
  const subs = d.subjects.filter((x) => x.class_id === s.class_id)
  const examResults = d.exams
    .map((ex) => ({ ex, marks: d.marks.filter((m) => m.exam_id === ex.id) }))
    .filter((x) => x.marks.length)
    .map(({ ex, marks }) => ({ ex, r: computeResults([s], subs, marks, ex.pass_pct)[0] }))

  async function remove() {
    try { await t.remove('students', s!.id); nav('/students') } catch (e) { setErr(errMsg(e)) }
  }

  return (
    <>
      <div className="crumbs"><Link to="/students">Students</Link> / {s.full_name}</div>
      <PageHead
        title={s.full_name}
        sub={<>{s.admission_no || 'No admission no'} · {className(cls)}{s.roll_no ? ` · Roll ${s.roll_no}` : ''} · {s.status === 'active' ? <Badge tone="green">Studying</Badge> : <Badge>{s.status}</Badge>}</>}
        actions={<>
          {can.deleteEmployees(role) && <ConfirmButton label="Delete" confirmLabel="Deletes fees and marks too. Sure?" onConfirm={remove} />}
          <Link className="btn btn-ghost" to={`/students/cards?ids=${s.id}`}>Print ID card</Link>
          <Link className="btn btn-ghost" to={`/students/${s.id}/edit`}>Edit</Link>
          <Link className="btn btn-primary" to={`/fees?student=${s.id}`}>Receive fee</Link>
        </>}
      />
      {err && <Alert>{err}</Alert>}

      <div className="kpis">
        <div className={'kpi' + (due > 0 ? ' kpi-red' : '')}><span className="kpi-label">Pending fee</span><span className="kpi-value kpi-money">{pkr(Math.max(0, due))}</span><span className="kpi-foot">{due < 0 ? `Advance ${pkr(-due)}` : `Monthly fee ${pkr(studentFee(s, cls))}`}</span></div>
        <div className={'kpi' + (attPct != null && attPct < 75 ? ' kpi-amber' : '')}><span className="kpi-label">Attendance</span><span className="kpi-value">{attPct == null ? '-' : attPct + '%'}</span><span className="kpi-foot">{attCount('absent')} absent · {attCount('late')} late · {attCount('leave')} leave</span></div>
        <div className="kpi"><span className="kpi-label">Last result</span><span className="kpi-value">{examResults.length ? examResults[examResults.length - 1].r.grade : '-'}</span><span className="kpi-foot">{examResults.length ? `${examResults[examResults.length - 1].r.pct.toFixed(1)}% · ${examResults[examResults.length - 1].ex.name}` : 'No exams yet'}</span></div>
        <div className="kpi"><span className="kpi-label">Admitted</span><span className="kpi-value kpi-money">{fmtDate(s.admission_date)}</span><span className="kpi-foot">{s.discount_pct ? `${s.discount_pct}% discount` : 'No discount'}</span></div>
      </div>

      <div className="grid-2">
        <section className="card">
          {editPhoto ? (
            <PhotoInput value={s.photo} name={s.full_name} onChange={async (photo) => {
              try { await t.update('students', s.id, { photo }); setEditPhoto(false); reload() } catch (e) { setErr(errMsg(e)) }
            }} />
          ) : (
            <div className="profile-head">
              <button className="photo-btn" onClick={() => setEditPhoto(true)} title="Change photo">
                <Photo src={s.photo} name={s.full_name} size="lg" />
                <span>{s.photo ? 'Change' : 'Add photo'}</span>
              </button>
              <div><strong>{s.full_name}</strong><span className="muted">{s.gender === 'female' ? 'Daughter' : 'Son'} of {s.father_name || '-'}</span><span className="muted">{s.guardian_phone || 'No phone'}</span></div>
            </div>
          )}
          <dl className="dl">
            {([
              ['Date of birth', fmtDate(s.date_of_birth)], ['B-Form', s.b_form], ['Father CNIC', s.father_cnic],
              ['Address', s.address], ['Class teacher', cls?.class_teacher], ['Notes', s.notes],
            ] as [string, string | null | undefined][]).map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v || '-'}</dd></div>)}
          </dl>
          <div className="card-head" style={{ marginTop: 14 }}><h2>ID card</h2><Link to={`/students/cards?ids=${s.id}`} className="small">Print ID card</Link></div>
          <div className="idcard-preview"><IdCard s={s} cls={cls} session={sessionLabel()} /></div>
          <p className="muted small">Scan the QR code at the gate to mark attendance.</p>
        </section>

        <section className="card">
          <div className="card-head"><h2>Exam results</h2></div>
          {examResults.length === 0 ? <p className="muted">No marks entered yet.</p> : (
            <ul className="alert-list">
              {examResults.map(({ ex, r }) => (
                <li key={ex.id}>
                  <Link to={`/exams/${ex.id}/report/${s.id}`}>
                    <div><strong>{ex.name}</strong><span className="muted">{r.total}/{r.max} · {r.pct.toFixed(1)}% · position {r.position}</span></div>
                    <Badge tone={r.pass ? 'green' : 'red'}>{r.grade} · {r.pass ? 'Pass' : 'Fail'}</Badge>
                  </Link>
                </li>
              ))}
            </ul>
          )}
          <div className="card-head" style={{ marginTop: 14 }}><h2>Recent attendance</h2></div>
          <div className="att-strip">
            {[...d.att].sort((a, b) => b.date.localeCompare(a.date)).slice(0, 24).map((a) => (
              <span key={a.id} className={`att-dot att-${a.status}`} title={`${fmtDate(a.date)}: ${a.status}`}>{ATT.find((x) => x.value === a.status)?.short}</span>
            ))}
            {d.att.length === 0 && <span className="muted">No attendance marked yet.</span>}
          </div>
        </section>
      </div>

      <section className="card table-card">
        <div className="card-head pad"><h2>Fee ledger</h2><span className="muted">Balance {due > 0 ? `due ${pkr(due)}` : due < 0 ? `advance ${pkr(-due)}` : 'clear'}</span></div>
        <table className="table">
          <thead><tr><th>Date</th><th>Details</th><th className="num">Charged</th><th className="num">Paid</th><th className="num">Balance</th></tr></thead>
          <tbody>
            {ledgerRows.length === 0 && <tr className="no-click"><td colSpan={5} className="muted">No fees charged yet.</td></tr>}
            {[...ledgerRows].reverse().map((l, i) => (
              <tr key={i} className={l.ref ? '' : 'no-click'} onClick={() => l.ref && nav(`/fees/receipt/${l.ref}`)}>
                <td data-label="Date">{fmtDate(l.date)}</td>
                <td data-label="Details">{l.text}</td>
                <td data-label="Charged" className="num">{l.debit ? pkr(l.debit) : ''}</td>
                <td data-label="Paid" className="num">{l.credit ? <span className="pos">{pkr(l.credit)}</span> : ''}</td>
                <td data-label="Balance" className="num"><strong>{pkr(l.bal)}</strong></td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>
    </>
  )
}
