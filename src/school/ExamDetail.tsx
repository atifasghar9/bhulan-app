import { useEffect, useMemo, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { errMsg } from '../lib/format'
import { useCompany } from '../lib/session'
import { useLoad } from '../lib/useLoad'
import { can } from '../lib/types'
import { Alert, Badge, ConfirmButton, Empty, PageHead, Spinner } from '../components/ui'
import { className, computeResults, loadCore, t, type Exam, type Mark, type Subject } from './data'

type Cell = { marks: string; absent: boolean }

export default function ExamDetail() {
  const { id = '' } = useParams()
  const { company, role } = useCompany()
  const cid = company.id
  const nav = useNavigate()
  const [cls, setCls] = useState('')
  const [tab, setTab] = useState<'marks' | 'results'>('results')
  const [grid, setGrid] = useState<Record<string, Cell>>({})
  const [msg, setMsg] = useState<{ kind: 'ok' | 'error'; text: string } | null>(null)
  const [busy, setBusy] = useState(false)
  const { data, error, loading, reload } = useLoad(async () => {
    const [core, exams, subjects, marks] = await Promise.all([
      loadCore(cid), t.list<Exam>('exams', cid, { eq: { id } }), t.list<Subject>('class_subjects', cid, { order: 'sort_order' }),
      t.list<Mark>('exam_marks', cid, { eq: { exam_id: id } }),
    ])
    return { ...core, exam: exams[0], subjects, marks }
  }, [cid, id])

  const classId = cls || data?.classes[0]?.id || ''
  const students = useMemo(() => (data?.students ?? []).filter((s) => s.status === 'active' && s.class_id === classId)
    .sort((a, b) => (Number(a.roll_no) || 999) - (Number(b.roll_no) || 999)), [data, classId])
  const subjects = useMemo(() => (data?.subjects ?? []).filter((s) => s.class_id === classId), [data, classId])

  useEffect(() => {
    const g: Record<string, Cell> = {}
    for (const m of data?.marks ?? []) g[`${m.student_id}|${m.subject_id}`] = { marks: m.marks == null ? '' : String(m.marks), absent: m.absent }
    setGrid(g)
    if (data && !data.marks.some((m) => students.some((s) => s.id === m.student_id))) setTab('marks')
  }, [data, classId, students])

  if (loading && !data) return <Spinner />
  if (error) return <Alert>{error}</Alert>
  const d = data!
  if (!d.exam) return <Alert>Exam not found.</Alert>

  async function save() {
    setBusy(true); setMsg(null)
    const rows: Record<string, unknown>[] = []
    for (const s of students) for (const sub of subjects) {
      const c = grid[`${s.id}|${sub.id}`]
      if (!c || (c.marks === '' && !c.absent)) continue
      const v = Number(c.marks)
      if (!c.absent && (Number.isNaN(v) || v < 0 || v > sub.max_marks)) {
        setMsg({ kind: 'error', text: `${s.full_name}, ${sub.name}: marks must be between 0 and ${sub.max_marks}.` }); setBusy(false); return
      }
      rows.push({ exam_id: id, student_id: s.id, subject_id: sub.id, marks: c.absent ? null : v, absent: c.absent })
    }
    try {
      await t.upsert('exam_marks', cid, rows, ['exam_id', 'student_id', 'subject_id'])
      setMsg({ kind: 'ok', text: `Saved ${rows.length} marks.` })
      reload()
    } catch (e) { setMsg({ kind: 'error', text: errMsg(e) }) }
    setBusy(false)
  }

  const results = computeResults(students, subjects, d.marks, d.exam.pass_pct).sort((a, b) => a.position - b.position)
  const passed = results.filter((r) => r.pass).length
  const set = (k: string, c: Partial<Cell>) => setGrid({ ...grid, [k]: { ...{ marks: '', absent: false }, ...grid[k], ...c } })

  return (
    <>
      <div className="crumbs"><Link to="/exams">Exams</Link> / {d.exam.name}</div>
      <PageHead title={d.exam.name} sub={`${className(d.classes.find((c) => c.id === classId))} · ${students.length} students · ${subjects.length} subjects`}
        actions={can.deleteEmployees(role) && <ConfirmButton label="Delete exam" confirmLabel="All its marks go too. Sure?" onConfirm={async () => { await t.remove('exams', id); nav('/exams') }} />} />
      <div className="filters">
        <select value={classId} onChange={(e) => setCls(e.target.value)}>
          {d.classes.map((c) => <option key={c.id} value={c.id}>{className(c)}</option>)}
        </select>
        <div className="seg">
          <button className={tab === 'marks' ? 'on' : ''} onClick={() => setTab('marks')}>Enter marks</button>
          <button className={tab === 'results' ? 'on' : ''} onClick={() => setTab('results')}>Results</button>
        </div>
      </div>
      {msg && <Alert kind={msg.kind}>{msg.text}</Alert>}
      {subjects.length === 0 ? (
        <div className="card"><Empty title="This class has no subjects"><Link to="/classes">Add subjects to the class</Link></Empty></div>
      ) : tab === 'marks' ? (
        <section className="card table-card">
          <div className="scroll">
            <table className="table marks-grid">
              <thead><tr><th>Student</th>{subjects.map((s) => <th key={s.id} className="c">{s.name}<span className="block muted">/{s.max_marks}</span></th>)}</tr></thead>
              <tbody>
                {students.map((s) => (
                  <tr key={s.id} className="no-click">
                    <td><strong>{s.roll_no ? `${s.roll_no}. ` : ''}{s.full_name}</strong></td>
                    {subjects.map((sub) => {
                      const k = `${s.id}|${sub.id}`, c = grid[k]
                      return (
                        <td key={sub.id} className="c">
                          <input className="mark-input" inputMode="decimal" value={c?.absent ? 'Abs' : c?.marks ?? ''} disabled={c?.absent}
                            onChange={(e) => set(k, { marks: e.target.value.replace(/[^0-9.]/g, '') })} aria-label={`${s.full_name} ${sub.name}`} />
                          <label className="abs"><input type="checkbox" checked={!!c?.absent} onChange={(e) => set(k, { absent: e.target.checked })} />abs</label>
                        </td>
                      )
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="row-actions pad"><button className="btn btn-primary" onClick={save} disabled={busy}>{busy ? 'Saving…' : 'Save marks'}</button></div>
        </section>
      ) : (
        <>
          <div className="kpis">
            <div className="kpi"><span className="kpi-label">Passed</span><span className="kpi-value pos">{passed}</span><span className="kpi-foot">of {results.length}</span></div>
            <div className={'kpi' + (results.length - passed ? ' kpi-red' : '')}><span className="kpi-label">Failed</span><span className="kpi-value">{results.length - passed}</span><span className="kpi-foot">Below {d.exam.pass_pct}% in a subject</span></div>
            <div className="kpi"><span className="kpi-label">Class average</span><span className="kpi-value">{results.length ? (results.reduce((s, r) => s + r.pct, 0) / results.length).toFixed(1) : 0}%</span><span className="kpi-foot">&nbsp;</span></div>
            <div className="kpi"><span className="kpi-label">Top student</span><span className="kpi-value kpi-money">{results[0]?.student.full_name ?? '-'}</span><span className="kpi-foot">{results[0] ? results[0].pct.toFixed(1) + '%' : ''}</span></div>
          </div>
          <section className="card table-card">
            <table className="table">
              <thead><tr><th className="c">Pos</th><th>Student</th><th className="num">Total</th><th className="num">%</th><th>Grade</th><th>Result</th></tr></thead>
              <tbody>
                {results.map((r) => (
                  <tr key={r.student.id} onClick={() => nav(`/exams/${id}/report/${r.student.id}`)}>
                    <td className="c" data-label="Position"><strong>{r.position}</strong></td>
                    <td><strong>{r.student.full_name}</strong><span className="muted block small">Roll {r.student.roll_no || '-'} · tap for report card</span></td>
                    <td data-label="Total" className="num">{r.total}/{r.max}</td>
                    <td data-label="%" className="num">{r.pct.toFixed(1)}</td>
                    <td data-label="Grade"><strong>{r.grade}</strong></td>
                    <td data-label="Result">{r.pass ? <Badge tone="green">Pass</Badge> : <Badge tone="red">Fail{r.failed.length ? `: ${r.failed.slice(0, 2).join(', ')}${r.failed.length > 2 ? '…' : ''}` : ''}</Badge>}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </section>
        </>
      )}
    </>
  )
}
