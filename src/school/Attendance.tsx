import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { errMsg, fmtDate } from '../lib/format'
import { useCompany } from '../lib/session'
import { useLoad } from '../lib/useLoad'
import { Alert, Empty, PageHead, Spinner } from '../components/ui'
import { ATT, className, loadCore, monthEnd, monthLabel, monthStart, t, todayIso, type AttStatus, type Attendance as A } from './data'

export default function Attendance() {
  const { company } = useCompany()
  const cid = company.id
  const [date, setDate] = useState(todayIso())
  const [cls, setCls] = useState('')
  const [view, setView] = useState<'day' | 'month'>('day')
  const [marks, setMarks] = useState<Record<string, AttStatus>>({})
  const [msg, setMsg] = useState<{ kind: 'ok' | 'error'; text: string } | null>(null)
  const [busy, setBusy] = useState(false)

  const core = useLoad(() => loadCore(cid), [cid])
  const classId = cls || core.data?.classes[0]?.id || ''
  const month = monthStart(date)
  const att = useLoad(
    () => t.list<A>('student_attendance', cid, { gte: ['date', month], lte: ['date', monthEnd(month)] }),
    [cid, month],
  )

  const students = useMemo(
    () => (core.data?.students ?? []).filter((s) => s.status === 'active' && s.class_id === classId)
      .sort((a, b) => (Number(a.roll_no) || 999) - (Number(b.roll_no) || 999) || a.full_name.localeCompare(b.full_name)),
    [core.data, classId],
  )

  useEffect(() => {
    const m: Record<string, AttStatus> = {}
    for (const a of att.data ?? []) if (a.date === date) m[a.student_id] = a.status
    setMarks(m)
  }, [att.data, date, classId])
  useEffect(() => setMsg(null), [date, classId])

  if (core.loading && !core.data) return <Spinner />
  if (core.error) return <Alert>{core.error}</Alert>
  const classes = core.data!.classes
  if (!classes.length) return <div className="card"><Empty title="No classes yet"><Link to="/classes">Add classes first</Link></Empty></div>

  const saved = (att.data ?? []).some((a) => a.date === date && students.some((s) => s.id === a.student_id))
  const count = (st: AttStatus) => students.filter((s) => marks[s.id] === st).length
  const unmarked = students.filter((s) => !marks[s.id]).length

  async function save() {
    setBusy(true); setMsg(null)
    try {
      const rows = students.filter((s) => marks[s.id]).map((s) => ({ student_id: s.id, date, status: marks[s.id] }))
      await t.upsert('student_attendance', cid, rows, ['student_id', 'date'])
      setMsg({ kind: 'ok', text: `Saved attendance for ${rows.length} students on ${fmtDate(date)}.` })
      att.reload()
    } catch (e) { setMsg({ kind: 'error', text: errMsg(e) }) }
    setBusy(false)
  }

  // Monthly register
  const days = [...new Set((att.data ?? []).map((a) => a.date))].sort()

  return (
    <>
      <PageHead title="Student attendance" sub={view === 'day' ? `${fmtDate(date)} · ${className(classes.find((c) => c.id === classId))}` : monthLabel(month)}
        actions={<Link to="/attendance/scan" className="btn btn-primary">Scan ID cards</Link>} />
      <div className="filters">
        <select value={classId} onChange={(e) => setCls(e.target.value)}>
          {classes.map((c) => <option key={c.id} value={c.id}>{className(c)}</option>)}
        </select>
        <input type="date" value={date} max={todayIso()} onChange={(e) => e.target.value && setDate(e.target.value)} />
        <div className="seg">
          <button className={view === 'day' ? 'on' : ''} onClick={() => setView('day')}>Mark today</button>
          <button className={view === 'month' ? 'on' : ''} onClick={() => setView('month')}>Monthly register</button>
        </div>
      </div>
      {msg && <Alert kind={msg.kind}>{msg.text}</Alert>}

      {view === 'day' ? (
        <section className="card table-card">
          <div className="card-head pad">
            <div className="att-summary">
              <span className="att-dot att-present">P</span> {count('present')}
              <span className="att-dot att-absent">A</span> {count('absent')}
              <span className="att-dot att-late">L</span> {count('late')}
              <span className="att-dot att-leave">Lv</span> {count('leave')}
              {unmarked > 0 && <span className="muted"> · {unmarked} not marked</span>}
              {saved && <span className="badge badge-green">Saved before</span>}
            </div>
            <button className="btn btn-sm btn-ghost" onClick={() => setMarks(Object.fromEntries(students.map((s) => [s.id, marks[s.id] ?? 'present'])))}>Mark rest present</button>
          </div>
          {students.length === 0 ? <Empty title="No students in this class" /> : (
            <ul className="att-list">
              {students.map((s) => (
                <li key={s.id}>
                  <div><strong>{s.roll_no ? `${s.roll_no}. ` : ''}{s.full_name}</strong><span className="muted small">{s.father_name}</span></div>
                  <div className="seg att-seg">
                    {ATT.map((o) => (
                      <button key={o.value} className={marks[s.id] === o.value ? `on att-${o.value}` : ''} onClick={() => setMarks({ ...marks, [s.id]: o.value })} title={o.label}>{o.short}</button>
                    ))}
                  </div>
                </li>
              ))}
            </ul>
          )}
          <div className="row-actions pad">
            <button className="btn btn-primary" onClick={save} disabled={busy || !students.length}>{busy ? 'Saving…' : 'Save attendance'}</button>
          </div>
        </section>
      ) : (
        <section className="card table-card scroll">
          {days.length === 0 ? <Empty title="No attendance this month yet" /> : (
            <table className="table register">
              <thead><tr><th>Student</th>{days.map((d) => <th key={d} className="c">{Number(d.slice(8))}</th>)}<th className="num">%</th></tr></thead>
              <tbody>
                {students.map((s) => {
                  const mine = (att.data ?? []).filter((a) => a.student_id === s.id)
                  const pct = mine.length ? Math.round((mine.filter((a) => a.status === 'present' || a.status === 'late').length / mine.length) * 100) : null
                  return (
                    <tr key={s.id} className="no-click">
                      <td><strong>{s.full_name}</strong></td>
                      {days.map((d) => { const a = mine.find((x) => x.date === d); return <td key={d} className="c">{a ? <span className={`att-dot sm att-${a.status}`}>{ATT.find((x) => x.value === a.status)?.short}</span> : ''}</td> })}
                      <td className="num"><strong className={pct != null && pct < 75 ? 'neg' : ''}>{pct ?? '-'}{pct != null && '%'}</strong></td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          )}
        </section>
      )}
    </>
  )
}
