import { useState, type FormEvent } from 'react'
import { useNavigate } from 'react-router-dom'
import { errMsg, fmtDate } from '../lib/format'
import { useCompany } from '../lib/session'
import { useLoad } from '../lib/useLoad'
import { Alert, Empty, Field, PageHead, Spinner } from '../components/ui'
import { t, todayIso, type Exam, type Mark } from './data'

export default function Exams() {
  const { company } = useCompany()
  const cid = company.id
  const nav = useNavigate()
  const { data, error, loading, reload } = useLoad(async () => {
    const [exams, marks] = await Promise.all([t.list<Exam>('exams', cid, { order: 'start_date', desc: true }), t.list<Mark>('exam_marks', cid)])
    return { exams, marks }
  }, [cid])
  const [f, setF] = useState({ name: '', start_date: todayIso(), pass_pct: 33 })
  const [msg, setMsg] = useState('')

  async function add(e: FormEvent) {
    e.preventDefault(); setMsg('')
    try { const [x] = await t.insert<Exam>('exams', cid, [f]); reload(); nav(`/exams/${x.id}`) } catch (er) { setMsg(errMsg(er)) }
  }

  if (loading && !data) return <Spinner />
  if (error) return <Alert>{error}</Alert>
  return (
    <>
      <PageHead title="Exams and results" sub="Create an exam, enter marks class by class, then print report cards." />
      <div className="grid-2 wide-left">
        <section className="card table-card">
          {data!.exams.length === 0 ? <Empty title="No exams yet">Create your first exam on the right.</Empty> : (
            <table className="table">
              <thead><tr><th>Exam</th><th>Date</th><th className="num">Marks entered</th></tr></thead>
              <tbody>
                {data!.exams.map((x) => {
                  const n = data!.marks.filter((m) => m.exam_id === x.id).length
                  return (
                    <tr key={x.id} onClick={() => nav(`/exams/${x.id}`)}>
                      <td><strong>{x.name}</strong><span className="muted block small">Pass mark {x.pass_pct}% per subject</span></td>
                      <td data-label="Date">{fmtDate(x.start_date)}</td>
                      <td data-label="Marks" className="num">{n ? <span className="badge badge-green">{n} entries</span> : <span className="badge badge-amber">Not started</span>}</td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          )}
        </section>
        <section className="card">
          <h2>New exam</h2>
          {msg && <Alert>{msg}</Alert>}
          <form onSubmit={add} className="stack">
            <Field label="Exam name"><input required value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} placeholder="e.g. Mid Term 2027" /></Field>
            <div className="form-grid tight">
              <Field label="Start date"><input type="date" value={f.start_date} onChange={(e) => setF({ ...f, start_date: e.target.value })} /></Field>
              <Field label="Pass mark %"><input type="number" min={0} max={100} value={f.pass_pct} onChange={(e) => setF({ ...f, pass_pct: Number(e.target.value) })} /></Field>
            </div>
            <button className="btn btn-primary btn-block">Create exam</button>
          </form>
        </section>
      </div>
    </>
  )
}
