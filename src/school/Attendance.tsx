import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { errMsg, fmtDate } from '../lib/format'
import { useCompany } from '../lib/session'
import { useLoad } from '../lib/useLoad'
import { Alert, Empty, PageHead, Spinner } from '../components/ui'
import { ChartCard, LineChart, dayLabel } from '../components/charts'
import { tr } from '../i18n'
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

  // Like a paper register: a new day starts with everyone present, and the teacher only taps
  // the children who are absent, late or on leave. Saved days show what was saved.
  useEffect(() => {
    const m: Record<string, AttStatus> = {}
    for (const a of att.data ?? []) if (a.date === date) m[a.student_id] = a.status
    for (const st of students) m[st.id] ??= 'present'
    setMarks(m)
  }, [att.data, date, classId, students])
  useEffect(() => setMsg(null), [date, classId])

  if (core.loading && !core.data) return <Spinner />
  if (core.error) return <Alert>{core.error}</Alert>
  const classes = core.data!.classes
  if (!classes.length) return <div className="card"><Empty title="No classes yet"><Link to="/classes">Add classes first</Link></Empty></div>

  const saved = (att.data ?? []).some((a) => a.date === date && students.some((s) => s.id === a.student_id))
  const count = (st: AttStatus) => students.filter((s) => marks[s.id] === st).length
  const savedFor = new Set((att.data ?? []).filter((a) => a.date === date).map((a) => a.student_id))
  const changed = students.some((s) => (att.data ?? []).find((a) => a.date === date && a.student_id === s.id)?.status !== marks[s.id])
  const away = students.filter((s) => marks[s.id] && marks[s.id] !== 'present')
  const isSunday = new Date(date + 'T00:00:00').getDay() === 0
  // This class, each school day of the month: share of children present (late counts as present).
  const ids = new Set(students.map((s) => s.id))
  const byDay = new Map<string, { p: number; n: number }>()
  for (const a of att.data ?? []) if (ids.has(a.student_id)) { const x = byDay.get(a.date) ?? { p: 0, n: 0 }; x.n++; if (a.status === 'present' || a.status === 'late') x.p++; byDay.set(a.date, x) }
  const trend = [...byDay.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([d, x]) => ({ key: d, label: dayLabel(d), value: Math.round((x.p / x.n) * 100), tip: `${Math.round((x.p / x.n) * 100)}% ${tr('present')} (${x.p}/${x.n})` }))
  const low = trend.length ? Math.max(0, Math.floor((Math.min(...trend.map((p) => p.value)) - 5) / 10) * 10) : 0

  async function save() {
    setBusy(true); setMsg(null)
    try {
      const rows = students.filter((s) => marks[s.id] && (marks[s.id] !== (att.data ?? []).find((a) => a.date === date && a.student_id === s.id)?.status || !savedFor.has(s.id))).map((s) => ({ student_id: s.id, date, status: marks[s.id] }))
      await t.upsert('student_attendance', cid, rows, ['student_id', 'date'])
      setMsg({ kind: 'ok', text: `${tr('Attendance saved for')} ${fmtDate(date)}: ${students.length - away.length} ${tr('present')}, ${away.length} ${tr('away')}.` })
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
        <>
        {isSunday && <Alert kind="info">{tr('This date is a Sunday.')}</Alert>}
        <section className="card table-card">
          <div className="card-head pad">
            <div className="att-summary">
              {ATT.map((o) => <span key={o.value} className={`att-chip att-${o.value}`}>{tr(o.label)} <b>{count(o.value)}</b></span>)}
              {saved && !changed ? <span className="badge badge-green">{tr('Saved')}</span> : <span className="badge badge-amber">{tr('Not saved yet')}</span>}
            </div>
            <button className="btn btn-sm btn-ghost" onClick={() => setMarks(Object.fromEntries(students.map((s) => [s.id, 'present'])))}>{tr('Mark all present')}</button>
          </div>
          {!saved && students.length > 0 && <p className="att-hint">{tr('Everyone starts as present. Tap only the children who are absent, late or on leave, then save.')}</p>}
          {students.length === 0 ? <Empty title="No students in this class" /> : (
            <ul className="att-list">
              {students.map((s) => (
                <li key={s.id} className={marks[s.id] && marks[s.id] !== 'present' ? `att-row-${marks[s.id]}` : ''}>
                  <div><strong>{s.roll_no ? `${s.roll_no}. ` : ''}{s.full_name}</strong>{s.father_name && <span className="muted small">{tr(s.gender === 'female' ? 'd/o' : s.gender === 'male' ? 's/o' : 'Father')} {s.father_name}</span>}</div>
                  <div className="seg att-seg" role="radiogroup" aria-label={s.full_name}>
                    {ATT.map((o) => (
                      <button key={o.value} role="radio" aria-checked={marks[s.id] === o.value} className={marks[s.id] === o.value ? `on att-${o.value}` : ''} onClick={() => setMarks({ ...marks, [s.id]: o.value })} title={tr(o.label)}>
                        <span className="att-long">{tr(o.label)}</span><span className="att-short">{o.short}</span>
                      </button>
                    ))}
                  </div>
                </li>
              ))}
            </ul>
          )}
          <div className="att-foot pad">
            <span className="muted small">{away.length ? `${tr('Away today')}: ${away.map((x) => x.full_name).join(', ')}` : tr('Everyone is present.')}</span>
            <button className="btn btn-primary" onClick={save} disabled={busy || !students.length || (saved && !changed)}>{busy ? 'Saving…' : saved ? tr('Save changes') : 'Save attendance'}</button>
          </div>
        </section>
        <div className="chart-row" style={{ marginTop: 14 }}>
          <ChartCard title="This class, day by day" sub={`${monthLabel(month)} · ${tr('share of children present')}`}>
            <LineChart points={trend} min={low} max={100} fmt={(n) => `${n}%`} label="This class, day by day" />
          </ChartCard>
          <ChartCard title="Most absent this month" sub={tr('Call these parents')}>
            {(() => {
              const rows = students.map((st) => ({ st, n: (att.data ?? []).filter((a) => a.student_id === st.id && a.status === 'absent').length })).filter((x) => x.n > 0).sort((a, b) => b.n - a.n).slice(0, 6)
              return rows.length === 0 ? <p className="muted">{tr('No absences this month.')}</p> : (
                <ul className="alert-list">{rows.map(({ st, n }) => <li key={st.id}><Link to={`/students/${st.id}`}><div><strong>{st.full_name}</strong><span className="muted">{st.guardian_phone || ''}</span></div><span className="badge badge-red">{n} {tr(n === 1 ? 'day absent' : 'days absent')}</span></Link></li>)}</ul>
              )
            })()}
          </ChartCard>
        </div>
        </>
      ) : (
        <section className="card table-card scroll">
          <div className="card-head pad"><div className="att-summary">{ATT.map((o) => <span key={o.value} className="att-legend"><span className={`att-dot sm att-${o.value}`}>{o.short}</span> {tr(o.label)}</span>)}</div></div>
          {days.length === 0 ? <Empty title="No attendance this month yet" /> : (
            <table className="table register">
              <thead><tr><th>Student</th>{days.map((d) => <th key={d} className="c">{Number(d.slice(8))}</th>)}<th className="num">{tr('Absent')}</th><th className="num">%</th></tr></thead>
              <tbody>
                {students.map((s) => {
                  const mine = (att.data ?? []).filter((a) => a.student_id === s.id)
                  const pct = mine.length ? Math.round((mine.filter((a) => a.status === 'present' || a.status === 'late').length / mine.length) * 100) : null
                  return (
                    <tr key={s.id} className="no-click">
                      <td><strong>{s.full_name}</strong></td>
                      {days.map((d) => { const a = mine.find((x) => x.date === d); return <td key={d} className="c">{a ? <span className={`att-dot sm att-${a.status}`}>{ATT.find((x) => x.value === a.status)?.short}</span> : ''}</td> })}
                      <td className="num">{mine.filter((a) => a.status === 'absent').length}</td>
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
