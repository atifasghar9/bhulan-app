import { useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import { errMsg, pkr } from '../lib/format'
import { useCompany } from '../lib/session'
import { useLoad } from '../lib/useLoad'
import { can } from '../lib/types'
import { Alert, ConfirmButton, Empty, Field, PageHead, Spinner } from '../components/ui'
import { className, sortClasses, t, type SClass, type Student, type Subject } from './data'

const blank = { name: '', section: 'A', class_teacher: '', monthly_fee: '' as number | '' }

export default function Classes() {
  const { company, role } = useCompany()
  const cid = company.id
  const { data, error, loading, reload } = useLoad(async () => {
    const [classes, subjects, students] = await Promise.all([
      t.list<SClass>('school_classes', cid), t.list<Subject>('class_subjects', cid, { order: 'sort_order' }),
      t.list<Student>('students', cid, { eq: { status: 'active' } }),
    ])
    return { classes: sortClasses(classes), subjects, students }
  }, [cid])
  const [f, setF] = useState(blank)
  const [editing, setEditing] = useState<string | null>(null)
  const [open, setOpen] = useState<string | null>(null)
  const [msg, setMsg] = useState('')

  async function save(e: FormEvent) {
    e.preventDefault(); setMsg('')
    const row = { name: f.name.trim(), section: f.section.trim() || null, class_teacher: f.class_teacher.trim() || null, monthly_fee: Number(f.monthly_fee) || 0 }
    try {
      if (editing) await t.update('school_classes', editing, row)
      else await t.insert('school_classes', cid, [{ ...row, sort_order: data?.classes.length ?? 0 }])
      setF(blank); setEditing(null); reload()
    } catch (err) { setMsg(errMsg(err)) }
  }

  if (loading && !data) return <Spinner />
  if (error) return <Alert>{error}</Alert>
  const { classes, subjects, students } = data!

  return (
    <>
      <PageHead title="Classes and subjects" sub={`${classes.length} classes · ${students.length} active students`} />
      {msg && <Alert>{msg}</Alert>}
      <div className="grid-2 wide-left">
        <section className="card table-card">
          {classes.length === 0 ? <Empty title="No classes yet">Add your first class on the right, e.g. Class 1, section A.</Empty> : (
            <table className="table">
              <thead><tr><th>Class</th><th>Class teacher</th><th className="num">Students</th><th className="num">Monthly fee</th><th /></tr></thead>
              <tbody>
                {classes.map((c) => {
                  const subs = subjects.filter((s) => s.class_id === c.id)
                  return [
                    <tr key={c.id} onClick={() => setOpen(open === c.id ? null : c.id)}>
                      <td><strong>{className(c)}</strong><span className="muted block small">{subs.length} subjects · tap to {open === c.id ? 'close' : 'manage'}</span></td>
                      <td data-label="Teacher">{c.class_teacher || '-'}</td>
                      <td data-label="Students" className="num"><Link to={`/students?class=${c.id}`} onClick={(e) => e.stopPropagation()}>{students.filter((s) => s.class_id === c.id).length}</Link></td>
                      <td data-label="Monthly fee" className="num">{pkr(c.monthly_fee)}</td>
                      <td className="num">
                        <button className="btn btn-sm btn-ghost" onClick={(e) => { e.stopPropagation(); setEditing(c.id); setF({ name: c.name, section: c.section ?? '', class_teacher: c.class_teacher ?? '', monthly_fee: c.monthly_fee }) }}>Edit</button>
                      </td>
                    </tr>,
                    open === c.id && (
                      <tr key={c.id + '-subs'} className="no-click sub-row">
                        <td colSpan={5}><SubjectEditor cls={c} subjects={subs} onChange={reload} canDelete={can.deleteEmployees(role)} /></td>
                      </tr>
                    ),
                  ]
                })}
              </tbody>
            </table>
          )}
        </section>
        <section className="card">
          <h2>{editing ? 'Edit class' : 'Add a class'}</h2>
          <form onSubmit={save} className="stack">
            <div className="form-grid tight">
              <Field label="Class name"><input required value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} placeholder="Class 1" /></Field>
              <Field label="Section"><input value={f.section} onChange={(e) => setF({ ...f, section: e.target.value })} placeholder="A" /></Field>
            </div>
            <Field label="Class teacher"><input value={f.class_teacher} onChange={(e) => setF({ ...f, class_teacher: e.target.value })} /></Field>
            <Field label="Monthly tuition fee (PKR)"><input type="number" min={0} required value={f.monthly_fee} onChange={(e) => setF({ ...f, monthly_fee: e.target.value === '' ? '' : Number(e.target.value) })} /></Field>
            <div className="row-actions">
              {editing && can.deleteEmployees(role) && (
                <ConfirmButton label="Delete class" confirmLabel="Students stay, unassigned. Sure?" onConfirm={async () => { await t.remove('school_classes', editing); setEditing(null); setF(blank); reload() }} />
              )}
              {editing && <button type="button" className="btn btn-ghost" onClick={() => { setEditing(null); setF(blank) }}>Cancel</button>}
              <button className="btn btn-primary">{editing ? 'Save' : 'Add class'}</button>
            </div>
          </form>
        </section>
      </div>
    </>
  )
}

function SubjectEditor({ cls, subjects, onChange, canDelete }: { cls: SClass; subjects: Subject[]; onChange: () => void; canDelete: boolean }) {
  const { company } = useCompany()
  const [name, setName] = useState('')
  const [max, setMax] = useState(100)
  const [err, setErr] = useState('')
  async function add(e: FormEvent) {
    e.preventDefault(); setErr('')
    try { await t.insert('class_subjects', company.id, [{ class_id: cls.id, name: name.trim(), max_marks: max, sort_order: subjects.length }]); setName(''); onChange() }
    catch (er) { setErr(errMsg(er)) }
  }
  return (
    <div className="stack">
      {err && <Alert>{err}</Alert>}
      <div className="chips">
        {subjects.map((s) => (
          <span key={s.id} className="chip">
            {s.name} <span className="muted">/{s.max_marks}</span>
            {canDelete && <button type="button" aria-label={`Remove ${s.name}`} onClick={async () => { await t.remove('class_subjects', s.id); onChange() }}>×</button>}
          </span>
        ))}
        {subjects.length === 0 && <span className="muted">No subjects yet. Add the subjects that appear on the report card.</span>}
      </div>
      <form onSubmit={add} className="inline-form">
        <input required placeholder="Subject, e.g. Maths" value={name} onChange={(e) => setName(e.target.value)} />
        <input type="number" min={1} value={max} onChange={(e) => setMax(Number(e.target.value))} aria-label="Total marks" title="Total marks" />
        <button className="btn btn-sm btn-primary">Add subject</button>
      </form>
    </div>
  )
}
