import { useState, type FormEvent } from 'react'
import { api } from '../lib/api'
import { errMsg } from '../lib/format'
import { useCompany } from '../lib/session'
import { INDUSTRIES, can, type Company } from '../lib/types'
import { Alert, Field, PageHead } from '../components/ui'
import { fitImage } from '../lib/image'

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
      await api.updateCompany(company.id, { name: f.name.trim(), industry: f.industry, city: f.city, phone: f.phone, ntn: f.ntn, address: f.address, logo: f.logo ?? null,
        geo_lat: f.geo_lat ?? null, geo_lng: f.geo_lng ?? null, geo_radius_m: f.geo_radius_m ?? 150 })
      await refresh()
      setMsg({ kind: 'ok', text: 'Saved.' })
    } catch (err) { setMsg({ kind: 'error', text: errMsg(err) }) }
    setBusy(false)
  }

  const [locMsg, setLocMsg] = useState('')
  function useHere() {
    setLocMsg('Finding your location…')
    if (!navigator.geolocation) { setLocMsg('This browser cannot share its location.'); return }
    navigator.geolocation.getCurrentPosition(
      (p) => { setF((x) => ({ ...x, geo_lat: +p.coords.latitude.toFixed(6), geo_lng: +p.coords.longitude.toFixed(6) })); setLocMsg(`Got it (accurate to about ${Math.round(p.coords.accuracy)} m). Press Save.`) },
      () => setLocMsg('Could not read your location. Allow location access, or paste the numbers from Google Maps.'),
      { enableHighAccuracy: true, timeout: 15000 })
  }
  const num = (k: 'geo_lat' | 'geo_lng' | 'geo_radius_m') => ({
    value: f[k] ?? '', disabled: !edit, type: 'number', step: 'any',
    onChange: (e: { target: { value: string } }) => setF((x) => ({ ...x, [k]: e.target.value === '' ? null : Number(e.target.value) })),
  })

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
        <div className="span settings-block">
          <h2>Logo</h2>
          <p className="muted small">Shown on ID cards, receipts and report cards.</p>
          <div className="photo-input">
            {f.logo ? <img src={f.logo} alt="" className="logo-preview" /> : <span className="photo lg empty">Logo</span>}
            {edit && (
              <div className="stack-sm">
                <label className="btn btn-sm btn-ghost">Upload logo<input type="file" accept="image/*" hidden onChange={async (e) => { const file = e.target.files?.[0]; if (file) { const logo = await fitImage(file); setF((x) => ({ ...x, logo })) } }} /></label>
                {f.logo && <button type="button" className="btn btn-sm btn-danger-ghost" onClick={() => setF((x) => ({ ...x, logo: null }))}>Remove</button>}
              </div>
            )}
          </div>
        </div>
        <div className="span settings-block">
          <h2>Workplace location (for phone check-in)</h2>
          <p className="muted small">Staff can only check in when their phone is inside this circle. Stand at the main gate and press the button, or copy the numbers from Google Maps (long-press the spot).</p>
          <div className="form-grid tight">
            <Field label="Latitude"><input {...num('geo_lat')} placeholder="30.2105" /></Field>
            <Field label="Longitude"><input {...num('geo_lng')} placeholder="71.4580" /></Field>
            <Field label="Allowed radius (metres)" hint="150 m suits most schools and offices"><input {...num('geo_radius_m')} min={20} max={5000} /></Field>
          </div>
          {edit && <div className="row-actions start"><button type="button" className="btn btn-ghost" onClick={useHere}>Use my current location</button>
            {f.geo_lat != null && f.geo_lng != null && <a className="btn btn-ghost" href={`https://www.google.com/maps?q=${f.geo_lat},${f.geo_lng}`} target="_blank" rel="noreferrer">Check on Google Maps</a>}</div>}
          {locMsg && <p className="muted small">{locMsg}</p>}
        </div>
        {edit && <div className="span row-actions"><button className="btn btn-primary" disabled={busy}>{busy ? 'Saving…' : 'Save'}</button></div>}
      </form>
    </>
  )
}
