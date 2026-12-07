import { Link, useParams } from 'react-router-dom'
import { fmtDate } from '../lib/format'
import { useCompany } from '../lib/session'
import { useLoad } from '../lib/useLoad'
import { Alert, Spinner } from '../components/ui'
import { className, computeResults, grade, loadCore, t, type Attendance, type Exam, type Mark, type Subject } from './data'

export default function ReportCard() {
  const { id = '', sid = '' } = useParams()
  const { company } = useCompany()
  const cid = company.id
  const { data, error, loading } = useLoad(async () => {
    const [core, exams, subjects, marks, att] = await Promise.all([
      loadCore(cid), t.list<Exam>('exams', cid, { eq: { id } }), t.list<Subject>('class_subjects', cid, { order: 'sort_order' }),
      t.list<Mark>('exam_marks', cid, { eq: { exam_id: id } }), t.list<Attendance>('student_attendance', cid, { eq: { student_id: sid } }),
    ])
    return { ...core, exam: exams[0], subjects, marks, att }
  }, [cid, id, sid])
  if (loading) return <Spinner />
  if (error) return <Alert>{error}</Alert>
  const d = data!
  const s = d.students.find((x) => x.id === sid)
  if (!d.exam || !s) return <Alert>Report card not found.</Alert>
  const cls = d.classes.find((c) => c.id === s.class_id)
  const subs = d.subjects.filter((x) => x.class_id === s.class_id)
  const classmates = d.students.filter((x) => x.status === 'active' && x.class_id === s.class_id)
  const r = computeResults(classmates, subs, d.marks, d.exam.pass_pct).find((x) => x.student.id === sid)!
  const present = d.att.filter((a) => a.status === 'present' || a.status === 'late').length
  const remark = r.pct >= 80 ? 'Excellent work. Keep it up.' : r.pct >= 60 ? 'Good effort. Can do even better.' : r.pct >= 33 ? 'Needs more practice and regular study at home.' : 'Needs serious attention. Please meet the class teacher.'

  return (
    <>
      <div className="crumbs no-print"><Link to={`/exams/${id}`}>{d.exam.name}</Link> / {s.full_name}</div>
      <div className="receipt report card">
        <div className="receipt-head">
          <div><h1>{company.name}</h1><span className="muted">{[company.address, company.city].filter(Boolean).join(' · ')}</span></div>
          <div className="num"><strong>RESULT CARD</strong><span className="muted block">{d.exam.name}</span></div>
        </div>
        <div className="report-info">
          <div><span>Student</span><strong>{s.full_name}</strong></div>
          <div><span>Father</span><strong>{s.father_name || '-'}</strong></div>
          <div><span>Class</span><strong>{className(cls)}</strong></div>
          <div><span>Roll / Adm no</span><strong>{s.roll_no || '-'} / {s.admission_no || '-'}</strong></div>
        </div>
        <table className="table plain">
          <thead><tr><th>Subject</th><th className="num">Total</th><th className="num">Obtained</th><th className="num">%</th><th className="c">Grade</th></tr></thead>
          <tbody>
            {subs.map((sub) => {
              const m = d.marks.find((x) => x.student_id === sid && x.subject_id === sub.id)
              const v = m?.absent ? null : m?.marks ?? null
              const pct = v == null ? 0 : (Number(v) / sub.max_marks) * 100
              return (
                <tr key={sub.id} className="no-click">
                  <td>{sub.name}</td>
                  <td className="num">{sub.max_marks}</td>
                  <td className={'num' + (pct < d.exam.pass_pct ? ' neg' : '')}>{m?.absent ? 'Absent' : v ?? '-'}</td>
                  <td className="num">{v == null ? '-' : pct.toFixed(0)}</td>
                  <td className="c"><strong>{v == null ? '-' : grade(pct)}</strong></td>
                </tr>
              )
            })}
            <tr className="no-click total-row"><td>Total</td><td className="num">{r.max}</td><td className="num">{r.total}</td><td className="num">{r.pct.toFixed(1)}</td><td className="c">{r.grade}</td></tr>
          </tbody>
        </table>
        <div className="report-summary">
          <div><span>Result</span><strong className={r.pass ? 'pos' : 'neg'}>{r.pass ? 'PASS' : 'FAIL'}</strong></div>
          <div><span>Position in class</span><strong>{r.position} of {classmates.length}</strong></div>
          <div><span>Attendance</span><strong>{d.att.length ? `${present}/${d.att.length} days` : '-'}</strong></div>
          <div><span>Exam date</span><strong>{fmtDate(d.exam.start_date)}</strong></div>
        </div>
        <p><strong>Remarks:</strong> {remark}</p>
        <p className="muted small">Grades: A+ 90% and above, A 80, B 70, C 60, D 50, E 33, F below 33. Pass needs {d.exam.pass_pct}% in every subject.</p>
        <div className="sign-row"><span>Class teacher{cls?.class_teacher ? `: ${cls.class_teacher}` : ''}</span><span>Principal</span><span>Parent</span></div>
      </div>
      <div className="row-actions no-print">
        <button className="btn btn-primary" onClick={() => { try { window.print() } catch { /* blocked in preview */ } }}>Print report card</button>
      </div>
    </>
  )
}
