import { useEffect, useState, type FormEvent } from 'react'
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { formatCnic, isValidCnic } from '../lib/cnic'
import { errMsg, pkr } from '../lib/format'
import { useCompany } from '../lib/session'
import { Alert, Field, PageHead, Spinner } from '../components/ui'
import { PhotoInput } from '../components/PhotoInput'
import { className, loadCore, studentFee, t, todayIso, type SClass, type Student } from './data'

type F = Omit<Student, 'id' | 'company_id'>
const blank: F = {
  full_name: '', father_name: '', father_cnic: '', b_form: '', gender: null, date_of_birth: '', admission_date: todayIso(),
  guardian_phone: '', address: '', class_id: '', roll_no: '', admission_no: '', monthly_fee: null, discount_pct: 0, status: 'active', notes: '', photo: null,
}

export default function StudentForm() {
  const { id } = useParams()
  const [qs] = useSearchParams()
  const { company } = useCompany()
  const nav = useNavigate()
  const [f, setF] = useState<F>(blank)
  const [classes, setClasses] = useState<SClass[]>([])
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    loadCore(company.id).then(({ classes, students }) => {
      setClasses(classes)
      if (id) {
        const s = students.find((x) => x.id === id)
        if (s) { const { id: _i, company_id: _c, ...rest } = s; setF({ ...blank, ...rest }) }
      } else {
        const nums = students.map((s) => Number(s.admission_no?.match(/(\d+)$/)?.[1])).filter((n) => !Number.isNaN(n))
        const prefix = students.find((s) => s.admission_no)?.admission_no?.replace(/\d+$/, '') || 'ADM-'
        // Coming from an admission inquiry: fill in what the school already knows.
        const want = (qs.get('class') ?? '').toLowerCase()
        const cls = (want && classes.find((c) => c.name.toLowerCase() === want)) || classes[0]
        setF((x) => ({
          ...x, admission_no: prefix + String((Math.max(0, ...nums) || 0) + 1).padStart(4, '0'), class_id: cls?.id ?? '',
          full_name: qs.get('name') ?? x.full_name, father_name: qs.get('father') ?? x.father_name, guardian_phone: qs.get('phone') ?? x.guardian_phone,
        }))
      }
      setLoading(false)
    }).catch((e) => { setError(errMsg(e)); setLoading(false) })
  }, [id, company.id])

  if (loading) return <Spinner />
  const txt = (k: keyof F) => ({ value: (f[k] as string | null) ?? '', onChange: (e: { target: { value: string } }) => setF({ ...f, [k]: e.target.value }) })
  const cnicField = (k: 'b_form' | 'father_cnic') => ({ value: f[k] ?? '', inputMode: 'numeric' as const, placeholder: '36302-1234567-1', onChange: (e: { target: { value: string } }) => setF({ ...f, [k]: formatCnic(e.target.value) }) })
  const bad = (v?: string | null) => (v && !isValidCnic(v) ? 'Must be 13 digits' : '')
  const cls = classes.find((c) => c.id === f.class_id)

  async function submit(e: FormEvent) {
    e.preventDefault()
    if (bad(f.b_form) || bad(f.father_cnic)) { setError('Check the B-Form and CNIC numbers: 13 digits each.'); return }
    setBusy(true); setError('')
    const row = { ...f, class_id: f.class_id || null, full_name: f.full_name.trim() }
    try {
      const saved = id ? await t.update<Student>('students', id, row) : (await t.insert<Student>('students', company.id, [row]))[0]
      nav(`/students/${saved.id}`, { replace: true })
    } catch (err) {
      const m = errMsg(err)
      setError(/admission_no|duplicate/i.test(m) ? 'Another student already has this admission number.' : m); setBusy(false)
    }
  }

  return (
    <>
      <div className="crumbs"><Link to="/students">Students</Link> / {id ? 'Edit' : 'Admission'}</div>
      <PageHead title={id ? `Edit ${f.full_name}` : 'New admission'} sub="Only name is required. Everything else can be filled later." />
      <form onSubmit={submit} className="stack">
        {error && <Alert>{error}</Alert>}
        <section className="card">
          <h2>Student</h2>
          <PhotoInput value={f.photo} name={f.full_name} onChange={(photo) => setF({ ...f, photo })} />
          <div className="form-grid" style={{ marginTop: 12 }}>
            <Field label="Full name *"><input required minLength={2} {...txt('full_name')} /></Field>
            <Field label="Gender">
              <select value={f.gender ?? ''} onChange={(e) => setF({ ...f, gender: (e.target.value || null) as F['gender'] })}>
                <option value="">-</option><option value="male">Boy</option><option value="female">Girl</option>
              </select>
            </Field>
            <Field label="Date of birth"><input type="date" {...txt('date_of_birth')} /></Field>
            <Field label="B-Form number" error={bad(f.b_form)}><input {...cnicField('b_form')} /></Field>
          </div>
        </section>
        <section className="card">
          <h2>Parent / guardian</h2>
          <div className="form-grid">
            <Field label="Father / guardian name"><input {...txt('father_name')} /></Field>
            <Field label="Father CNIC" error={bad(f.father_cnic)}><input {...cnicField('father_cnic')} /></Field>
            <Field label="Mobile (for fee and absence SMS)"><input type="tel" placeholder="0300-1234567" {...txt('guardian_phone')} /></Field>
            <Field label="Address" span><input {...txt('address')} /></Field>
          </div>
        </section>
        <section className="card">
          <h2>Admission and fee</h2>
          <div className="form-grid">
            <Field label="Admission number"><input {...txt('admission_no')} /></Field>
            <Field label="Class">
              <select value={f.class_id ?? ''} onChange={(e) => setF({ ...f, class_id: e.target.value })}>
                <option value="">Not assigned</option>
                {classes.map((c) => <option key={c.id} value={c.id}>{className(c)}</option>)}
              </select>
            </Field>
            <Field label="Roll number"><input {...txt('roll_no')} /></Field>
            <Field label="Admission date"><input type="date" {...txt('admission_date')} /></Field>
            <Field label="Monthly fee (PKR)" hint={`Leave empty to use the class fee${cls ? ` (${pkr(cls.monthly_fee)})` : ''}`}>
              <input type="number" min={0} value={f.monthly_fee ?? ''} onChange={(e) => setF({ ...f, monthly_fee: e.target.value === '' ? null : Number(e.target.value) })} />
            </Field>
            <Field label="Discount %" hint="Sibling, staff child or scholarship">
              <input type="number" min={0} max={100} value={f.discount_pct} onChange={(e) => setF({ ...f, discount_pct: Number(e.target.value) || 0 })} />
            </Field>
            <Field label="Fee after discount"><input disabled value={pkr(studentFee({ ...f, id: '', company_id: '' }, cls))} /></Field>
            <Field label="Status">
              <select value={f.status} onChange={(e) => setF({ ...f, status: e.target.value as F['status'] })}>
                <option value="active">Studying</option><option value="left">Left school</option><option value="graduated">Graduated</option>
              </select>
            </Field>
            <Field label="Notes" span><textarea rows={2} {...txt('notes')} /></Field>
          </div>
        </section>
        <div className="row-actions sticky-actions">
          <button type="button" className="btn btn-ghost" onClick={() => nav(-1)}>Cancel</button>
          <button className="btn btn-primary" disabled={busy}>{busy ? 'Saving…' : id ? 'Save changes' : 'Admit student'}</button>
        </div>
      </form>
    </>
  )
}
