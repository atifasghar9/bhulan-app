import { useState, type FormEvent } from 'react'
import { api } from '../lib/api'
import { errMsg } from '../lib/format'
import { useCompany } from '../lib/session'
import { INDUSTRIES, can, type Company } from '../lib/types'
import { Alert, Field, PageHead } from '../components/ui'

export default function Settings() {
  const { company, role, refresh } = useCompany()
  const [f, setF] = useState<Company>(company)
  const [msg, setMsg] = useState<{ kind: 'ok' | 'error'; text: string } | null>(null)
  const [busy, setBusy] = useState(false)
  const edit = can.editCompany(role)

  const txt = (k: keyof Company) => ({
    value: (f[k] as string | null | undefined) ?? '',
    onChange: (e: { target: { value: string } }) => setF((x) => ({ ...x, [k]: e.target.value })),
    disabled: !edit,
  })

  async function submit(e: FormEvent) {
    e.preventDefault()
    setBusy(true); setMsg(null)
    try {
      await api.updateCompany(company.id, { name: f.name.trim(), industry: f.industry, city: f.city, phone: f.phone, ntn: f.ntn, address: f.address })
      await refresh()
      setMsg({ kind: 'ok', text: 'Saved.' })
    } catch (err) { setMsg({ kind: 'error', text: errMsg(err) }) }
    setBusy(false)
  }

  return (
    <>
      <PageHead title="Company profile" sub={edit ? 'These details appear on payslips and reports.' : 'Only owners and admins can change these.'} />
      <form onSubmit={submit} className="card form-grid">
        {msg && <div className="span"><Alert kind={msg.kind}>{msg.text}</Alert></div>}
        <Field label="Company name" span><input required minLength={2} {...txt('name')} /></Field>
        <Field label="Industry">
          <select {...txt('industry')}>{INDUSTRIES.map((i) => <option key={i}>{i}</option>)}</select>
        </Field>
        <Field label="City"><input {...txt('city')} /></Field>
        <Field label="Phone"><input type="tel" {...txt('phone')} /></Field>
        <Field label="NTN (FBR)" hint="National Tax Number"><input {...txt('ntn')} /></Field>
        <Field label="Address" span><input {...txt('address')} /></Field>
        <Field label="Currency"><input value={f.currency} disabled /></Field>
        {edit && <div className="span row-actions"><button className="btn btn-primary" disabled={busy}>{busy ? 'Saving…' : 'Save'}</button></div>}
      </form>
    </>
  )
}
