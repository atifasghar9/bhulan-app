import { useEffect, useState, type FormEvent } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { api } from '../lib/api'
import { formatCnic, isValidCnic } from '../lib/cnic'
import { errMsg } from '../lib/format'
import { useCompany } from '../lib/session'
import { EMPLOYMENT_TYPES, STATUSES, can, type EmployeeInput } from '../lib/types'
import { Alert, Field, PageHead, Spinner } from '../components/ui'

const blank: EmployeeInput = {
  full_name: '', status: 'active', employment_type: 'permanent',
  employee_code: '', father_name: '', cnic: '', cnic_expiry: '', date_of_birth: '', gender: null,
  marital_status: '', phone: '', email: '', address: '', city: '', department: '', designation: '', site: '',
  joining_date: '', basic_salary: null, bank_name: '', bank_account: '', eobi_number: '',
  social_security_number: '', emergency_contact: '', notes: '',
}

const PK_BANKS = ['HBL', 'Meezan Bank', 'UBL', 'MCB Bank', 'Allied Bank', 'Bank Alfalah', 'Bank Al Habib', 'National Bank of Pakistan', 'Faysal Bank', 'Askari Bank', 'Standard Chartered', 'JS Bank', 'Soneri Bank', 'Bank of Punjab', 'Sindh Bank', 'Easypaisa', 'JazzCash']

export default function EmployeeForm() {
  const { id } = useParams()
  const { company, role } = useCompany()
  const nav = useNavigate()
  const [f, setF] = useState<EmployeeInput>(blank)
  const [loading, setLoading] = useState(!!id)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [depts, setDepts] = useState<string[]>([])

  useEffect(() => {
    api.listEmployees(company.id).then((list) => {
      setDepts([...new Set(list.map((e) => e.department).filter(Boolean))].sort() as string[])
      if (!id) {
        // Suggest the next employee code, e.g. EMP-015.
        const nums = list.map((e) => Number(e.employee_code?.match(/(\d+)$/)?.[1])).filter((n) => !Number.isNaN(n))
        const prefix = list.find((e) => e.employee_code)?.employee_code?.replace(/\d+$/, '') || 'EMP-'
        setF((x) => ({ ...x, employee_code: `${prefix}${String((Math.max(0, ...nums) || 0) + 1).padStart(3, '0')}` }))
      }
    }).catch(() => {})
    if (id) {
      api.getEmployee(id).then((e) => {
        if (e) { const { company_id: _c, created_at: _a, updated_at: _u, ...rest } = e; setF({ ...blank, ...rest }) }
        setLoading(false)
      }).catch((e) => { setError(errMsg(e)); setLoading(false) })
    }
  }, [id, company.id])

  if (!can.editEmployees(role)) return <Alert>You do not have permission to edit employees.</Alert>
  if (loading) return <Spinner />

  const set = <K extends keyof EmployeeInput>(k: K) => (v: EmployeeInput[K]) => setF((x) => ({ ...x, [k]: v }))
  const txt = (k: keyof EmployeeInput) => ({
    value: (f[k] as string | null | undefined) ?? '',
    onChange: (e: { target: { value: string } }) => set(k)(e.target.value as never),
  })

  const cnicError = f.cnic && !isValidCnic(f.cnic) ? 'CNIC must have 13 digits, like 35202-1234567-1' : ''

  async function submit(e: FormEvent) {
    e.preventDefault()
    if (cnicError) { setError(cnicError); return }
    setBusy(true); setError('')
    try {
      const saved = await api.saveEmployee(company.id, { ...f, full_name: f.full_name.trim() })
      nav(`/employees/${saved.id}`, { replace: true })
    } catch (err) {
      setError(errMsg(err))
      setBusy(false)
      window.scrollTo({ top: 0, behavior: 'smooth' })
    }
  }

  return (
    <>
      <div className="crumbs"><Link to="/employees">Employees</Link> / {id ? 'Edit' : 'New'}</div>
      <PageHead title={id ? `Edit ${f.full_name}` : 'Add employee'} sub="Only the name is required. Fill the rest when you have it." />
      <form onSubmit={submit} className="stack">
        {error && <Alert>{error}</Alert>}

        <section className="card">
          <h2>Personal and CNIC</h2>
          <div className="form-grid">
            <Field label="Full name *"><input required minLength={2} {...txt('full_name')} /></Field>
            <Field label="Father / husband name"><input {...txt('father_name')} /></Field>
            <Field label="CNIC" error={cnicError} hint="13 digits. Dashes are added for you.">
              <input inputMode="numeric" placeholder="35202-1234567-1" value={f.cnic ?? ''} onChange={(e) => set('cnic')(formatCnic(e.target.value))} />
            </Field>
            <Field label="CNIC expiry date" hint="We alert you 90 and 30 days before it expires."><input type="date" {...txt('cnic_expiry')} /></Field>
            <Field label="Date of birth"><input type="date" {...txt('date_of_birth')} /></Field>
            <Field label="Gender">
              <select value={f.gender ?? ''} onChange={(e) => set('gender')((e.target.value || null) as EmployeeInput['gender'])}>
                <option value="">-</option><option value="male">Male</option><option value="female">Female</option><option value="other">Other</option>
              </select>
            </Field>
            <Field label="Marital status">
              <select {...txt('marital_status')}>
                <option value="">-</option><option>Single</option><option>Married</option><option>Widowed</option><option>Divorced</option>
              </select>
            </Field>
            <Field label="Mobile number"><input type="tel" placeholder="0300-1234567" {...txt('phone')} /></Field>
            <Field label="Email" hint="Use their Bhulan login email so they can check in by phone"><input type="email" {...txt('email')} /></Field>
            <Field label="City"><input {...txt('city')} /></Field>
            <Field label="Address" span><input {...txt('address')} /></Field>
            <Field label="Emergency contact" span hint="Name, relation and phone"><input {...txt('emergency_contact')} /></Field>
          </div>
        </section>

        <section className="card">
          <h2>Job</h2>
          <div className="form-grid">
            <Field label="Employee code"><input {...txt('employee_code')} /></Field>
            <Field label="Status">
              <select value={f.status} onChange={(e) => set('status')(e.target.value as EmployeeInput['status'])}>
                {STATUSES.map((s) => <option key={s.value} value={s.value}>{s.label}</option>)}
              </select>
            </Field>
            <Field label="Department">
              <input list="depts" {...txt('department')} placeholder="e.g. Production" />
              <datalist id="depts">{depts.map((d) => <option key={d} value={d} />)}</datalist>
            </Field>
            <Field label="Designation"><input {...txt('designation')} placeholder="e.g. Shed Supervisor" /></Field>
            <Field label="Site / farm / branch"><input {...txt('site')} /></Field>
            <Field label="Employment type">
              <select value={f.employment_type ?? ''} onChange={(e) => set('employment_type')((e.target.value || null) as EmployeeInput['employment_type'])}>
                <option value="">-</option>
                {EMPLOYMENT_TYPES.map((t) => <option key={t.value} value={t.value}>{t.label}</option>)}
              </select>
            </Field>
            <Field label="Joining date"><input type="date" {...txt('joining_date')} /></Field>
          </div>
        </section>

        <section className="card">
          <h2>Pay and statutory</h2>
          <div className="form-grid">
            <Field label="Basic salary per month (PKR)">
              <input type="number" min={0} step={1} inputMode="numeric" value={f.basic_salary ?? ''}
                onChange={(e) => set('basic_salary')(e.target.value === '' ? null : Number(e.target.value))} />
            </Field>
            <Field label="EOBI registration no"><input {...txt('eobi_number')} /></Field>
            <Field label="Social security no (PESSI / SESSI)"><input {...txt('social_security_number')} /></Field>
            <Field label="Bank or wallet">
              <input list="banks" {...txt('bank_name')} />
              <datalist id="banks">{PK_BANKS.map((b) => <option key={b} value={b} />)}</datalist>
            </Field>
            <Field label="Account number / IBAN" span><input {...txt('bank_account')} placeholder="PK36SCBL0000001123456702" /></Field>
            <Field label="Notes" span><textarea rows={3} {...txt('notes')} /></Field>
          </div>
        </section>

        <div className="row-actions sticky-actions">
          <button type="button" className="btn btn-ghost" onClick={() => nav(-1)}>Cancel</button>
          <button className="btn btn-primary" disabled={busy}>{busy ? 'Saving…' : id ? 'Save changes' : 'Add employee'}</button>
        </div>
      </form>
    </>
  )
}
