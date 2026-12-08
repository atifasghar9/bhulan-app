import { LangSwitch } from '../components/Layout'
import { useState, type FormEvent, type ReactNode } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { api, exitDemo, liveAvailable, startDemo } from '../lib/api'
import { errMsg } from '../lib/format'
import { Alert, Field } from '../components/ui'

function AuthCard({ title, sub, children }: { title: string; sub?: string; children: ReactNode }) {
  return (
    <div className="auth-wrap">
      <div className="auth-side">
        <img src="./logo-light.png" alt="Bhulan ERP" className="auth-logo" />
        <h2>Your business, in one flow.</h2>
        <ul>
          <li>Employees, CNIC and HR records</li>
          <li>Attendance, leave and payroll in PKR</li>
          <li>Poultry farm, school, construction and more</li>
        </ul>
      </div>
      <div className="auth-card">
        <div className="auth-top"><img src="./logo.png" alt="Bhulan ERP" className="auth-logo-sm" /><LangSwitch /></div>
        <h1>{title}</h1>
        {sub && <p className="muted">{sub}</p>}
        {api.mode === 'demo' && (
          <Alert kind="info">
            <strong>Demo mode.</strong> Type any email and password to look around with sample data.
            {liveAvailable && <> <button type="button" className="link-btn" onClick={exitDemo}>Exit demo</button></>}
          </Alert>
        )}
        {children}
      </div>
    </div>
  )
}

export function Login() {
  const [email, setEmail] = useState(api.mode === 'demo' ? 'demo@bhulanerp.com' : '')
  const [password, setPassword] = useState(api.mode === 'demo' ? 'demo1234' : '')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  async function submit(e: FormEvent) {
    e.preventDefault()
    setBusy(true); setError('')
    try {
      await api.signIn(email.trim(), password)
    } catch (err) {
      const m = errMsg(err)
      setError(/invalid login/i.test(m) ? 'Wrong email or password.' : /not confirmed/i.test(m) ? 'Please confirm your email first. Check your inbox for the link.' : m)
      setBusy(false)
    }
  }

  return (
    <AuthCard title="Sign in" sub="Welcome back to Bhulan ERP.">
      <form onSubmit={submit} className="stack">
        {error && <Alert>{error}</Alert>}
        <Field label="Email">
          <input type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} />
        </Field>
        <Field label="Password">
          <input type="password" autoComplete="current-password" required value={password} onChange={(e) => setPassword(e.target.value)} />
        </Field>
        <button className="btn btn-primary btn-block" disabled={busy}>{busy ? 'Signing in…' : 'Sign in'}</button>
        <div className="auth-links">
          <Link to="/forgot">Forgot password?</Link>
          <Link to="/signup">Create a company account</Link>
        </div>
      </form>
      {api.mode === 'live' && (
        <div className="try-demo">
          <span className="muted">Just want to look around?</span>
          <button type="button" className="btn btn-ghost btn-block" onClick={startDemo}>Try the demo, no sign-up</button>
          <span className="muted small">Sample school and poultry farm. Nothing is saved to your account.</span>
        </div>
      )}
    </AuthCard>
  )
}

export function Signup() {
  const [fullName, setFullName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [sent, setSent] = useState(false)

  async function submit(e: FormEvent) {
    e.preventDefault()
    if (password.length < 8) { setError('Password must be at least 8 characters.'); return }
    setBusy(true); setError('')
    try {
      const r = await api.signUp(email.trim(), password, fullName.trim())
      if (r.needsConfirm) setSent(true)
    } catch (err) {
      setError(errMsg(err))
    }
    setBusy(false)
  }

  if (sent) {
    return (
      <AuthCard title="Check your email">
        <Alert kind="ok">We sent a confirmation link to <strong>{email}</strong>. Open it, then sign in.</Alert>
        <Link to="/login" className="btn btn-ghost btn-block">Back to sign in</Link>
      </AuthCard>
    )
  }

  return (
    <AuthCard title="Create your account" sub="Start with your own login. You will add your company next.">
      <form onSubmit={submit} className="stack">
        {error && <Alert>{error}</Alert>}
        <Field label="Your full name">
          <input required autoComplete="name" value={fullName} onChange={(e) => setFullName(e.target.value)} />
        </Field>
        <Field label="Work email" hint="If your company invited you, use that same email.">
          <input type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} />
        </Field>
        <Field label="Password" hint="At least 8 characters.">
          <input type="password" autoComplete="new-password" required value={password} onChange={(e) => setPassword(e.target.value)} />
        </Field>
        <button className="btn btn-primary btn-block" disabled={busy}>{busy ? 'Creating…' : 'Create account'}</button>
        <div className="auth-links"><Link to="/login">I already have an account</Link></div>
      </form>
    </AuthCard>
  )
}

export function ForgotPassword() {
  const [email, setEmail] = useState('')
  const [done, setDone] = useState(false)
  const [error, setError] = useState('')

  async function submit(e: FormEvent) {
    e.preventDefault()
    try { await api.resetPassword(email.trim()); setDone(true) } catch (err) { setError(errMsg(err)) }
  }

  return (
    <AuthCard title="Reset password" sub="We will email you a link to set a new password.">
      {done ? (
        <Alert kind="ok">If an account exists for {email}, a reset link is on its way.</Alert>
      ) : (
        <form onSubmit={submit} className="stack">
          {error && <Alert>{error}</Alert>}
          <Field label="Email">
            <input type="email" required value={email} onChange={(e) => setEmail(e.target.value)} />
          </Field>
          <button className="btn btn-primary btn-block">Send reset link</button>
        </form>
      )}
      <div className="auth-links"><Link to="/login">Back to sign in</Link></div>
    </AuthCard>
  )
}

export function ResetPassword() {
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [done, setDone] = useState(false)
  const nav = useNavigate()

  async function submit(e: FormEvent) {
    e.preventDefault()
    if (password.length < 8) { setError('Password must be at least 8 characters.'); return }
    try { await api.updatePassword(password); setDone(true) } catch (err) { setError(errMsg(err)) }
  }

  return (
    <AuthCard title="Set a new password">
      {done ? (
        <>
          <Alert kind="ok">Your password is changed.</Alert>
          <button className="btn btn-primary btn-block" onClick={() => nav('/')}>Continue</button>
        </>
      ) : (
        <form onSubmit={submit} className="stack">
          {error && <Alert>{error}</Alert>}
          <Field label="New password" hint="At least 8 characters.">
            <input type="password" autoComplete="new-password" required value={password} onChange={(e) => setPassword(e.target.value)} />
          </Field>
          <button className="btn btn-primary btn-block">Save password</button>
        </form>
      )}
    </AuthCard>
  )
}
