import { useState, type FormEvent } from 'react'
import { useNavigate } from 'react-router-dom'
import { api } from '../lib/api'
import { errMsg } from '../lib/format'
import { useSession } from '../lib/session'
import { INDUSTRIES } from '../lib/types'
import { Alert, Field } from '../components/ui'

export default function CreateCompany() {
  const { user, memberships, refresh, selectCompany } = useSession()
  const [name, setName] = useState('')
  const [industry, setIndustry] = useState(INDUSTRIES[0])
  const [city, setCity] = useState('')
  const [fullName, setFullName] = useState(user?.fullName ?? '')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const nav = useNavigate()

  async function submit(e: FormEvent) {
    e.preventDefault()
    setBusy(true); setError('')
    try {
      const id = await api.createCompany({ name: name.trim(), industry, city: city.trim(), fullName: fullName.trim() })
      await refresh()
      selectCompany(id)
      nav('/')
    } catch (err) {
      setError(errMsg(err))
      setBusy(false)
    }
  }

  return (
    <div className="auth-wrap single">
      <div className="auth-card wide">
        <img src="./logo.png" alt="Bhulan ERP" className="auth-logo-sm" />
        <h1>Set up your company</h1>
        <p className="muted">You will be the owner. You can invite your HR team and managers after this.</p>
        <form onSubmit={submit} className="form-grid">
          {error && <div className="span"><Alert>{error}</Alert></div>}
          <Field label="Company name" span>
            <input required minLength={2} value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Al-Noor Poultry Farms" />
          </Field>
          <Field label="Industry">
            <select value={industry} onChange={(e) => setIndustry(e.target.value)}>
              {INDUSTRIES.map((i) => <option key={i}>{i}</option>)}
            </select>
          </Field>
          <Field label="City">
            <input value={city} onChange={(e) => setCity(e.target.value)} placeholder="e.g. Lahore" />
          </Field>
          <Field label="Your name" span>
            <input required value={fullName} onChange={(e) => setFullName(e.target.value)} />
          </Field>
          <div className="span row-actions">
            {memberships.length > 0 && <button type="button" className="btn btn-ghost" onClick={() => nav('/')}>Cancel</button>}
            {memberships.length === 0 && <button type="button" className="btn btn-ghost" onClick={() => api.signOut()}>Sign out</button>}
            <button className="btn btn-primary" disabled={busy}>{busy ? 'Creating…' : 'Create company'}</button>
          </div>
        </form>
      </div>
    </div>
  )
}
