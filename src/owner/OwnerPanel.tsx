// Bhulan platform owner panel: client companies (create with login, user limits, suspend) and user activity.
import { useState, type FormEvent } from 'react'
import { useNavigate } from 'react-router-dom'
import { api, type PlatformUser } from '../lib/api'
import { errMsg, fmtDate } from '../lib/format'
import { useSession } from '../lib/session'
import { useLoad } from '../lib/useLoad'
import { INDUSTRIES, ROLES, type Company, type Role } from '../lib/types'
import { Alert, Badge, Field, PageHead, Spinner } from '../components/ui'
import { Kpis } from '../generic/Dash'
import { tr } from '../i18n'
import ActivityPanel, { ago } from './Activity'
import { CompanyMark } from '../components/Layout'
import { fitImage } from '../lib/image'

const PLANS = [{ name: 'Starter', users: 5 }, { name: 'Business', users: 15 }, { name: 'Pro', users: 50 }]

export default function OwnerPanel() {
  const [tab, setTab] = useState<'companies' | 'activity'>(api.platform ? 'companies' : 'activity')
  return (
    <>
      <PageHead title={tr('Owner panel')} sub={tr('Only you (Bhulan) see this. Manage client companies and see who is using the app.')} />
      <div className="tabs" style={{ marginBottom: 14 }}>
        <button className={tab === 'companies' ? 'on' : ''} onClick={() => setTab('companies')}>{tr('Client companies')}</button>
        <button className={tab === 'activity' ? 'on' : ''} onClick={() => setTab('activity')}>{tr('Activity & analytics')}</button>
      </div>
      {tab === 'companies' ? <Companies /> : <div className="owner-act"><ActivityPanel /></div>}
    </>
  )
}

const APP_URL = 'https://app.bhulanerp.com'
const APK = 'https://github.com/atifasghar9/bhulan-app/releases/download/android-latest/bhulan-erp.apk'

/** A password that is easy to read out on the phone: no 0/O or 1/l. */
function makePassword() {
  const a = 'abcdefghjkmnpqrstuvwxyz', A = 'ABCDEFGHJKLMNPQRSTUVWXYZ', d = '23456789'
  const r = (s: string) => s[crypto.getRandomValues(new Uint32Array(1))[0] % s.length]
  return r(A) + Array.from({ length: 5 }, () => r(a)).join('') + r(d) + r(d) + r(d) + r(d)
}

/** The message Bhulan forwards to a client, with their login. Shown once, never stored. */
function Share({ company, name, email, password, onClose }: { company: string; name: string; email: string; password: string; onClose: () => void }) {
  const [copied, setCopied] = useState(false)
  const text = `Assalam o Alaikum${name ? ' ' + name : ''}. Your ${company} account on Bhulan ERP is ready.\n\n` +
    `Android app: ${APK}\n(Open the file and allow "Install unknown apps" if the phone asks.)\n` +
    `On a computer: ${APP_URL}\n\nEmail: ${email}\nPassword: ${password}\n\nPlease keep this password private.`
  return (
    <section className="card share-card">
      <h3>{tr('Login details to send')}</h3>
      <p className="muted small">{tr('Copy this and send it to the client on WhatsApp. The password is shown only now; if it is lost, use Reset password.')}</p>
      <pre className="share-text">{text}</pre>
      <div className="row-actions">
        <button className="btn btn-primary" onClick={async () => { try { await navigator.clipboard.writeText(text); setCopied(true) } catch { setCopied(false) } }}>{copied ? tr('Copied') : tr('Copy message')}</button>
        <a className="btn btn-ghost" target="_blank" rel="noreferrer" href={`https://wa.me/?text=${encodeURIComponent(text)}`}>{tr('Open in WhatsApp')}</a>
        <button className="btn btn-ghost" onClick={onClose}>{tr('Done')}</button>
      </div>
    </section>
  )
}

function PasswordField({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  return (
    <Field label={tr('Password (you choose)')} hint={tr('At least 8 characters')}>
      <div className="row-gap">
        <input required minLength={8} value={value} onChange={(e) => onChange(e.target.value)} autoComplete="new-password" />
        <button type="button" className="btn btn-sm btn-ghost" onClick={() => onChange(makePassword())}>{tr('Generate')}</button>
      </div>
    </Field>
  )
}

function Companies() {
  const { selectCompany, refresh } = useSession()
  const nav = useNavigate()
  const p = api.platform
  const demo = api.mode === 'demo'
  const [tick, setTick] = useState(0)
  const [msg, setMsg] = useState<{ ok: boolean; t: string } | null>(null)
  const [open, setOpen] = useState(false)
  const [busy, setBusy] = useState(false)
  const [share, setShare] = useState<{ company: string; name: string; email: string; password: string } | null>(null)
  const [logins, setLogins] = useState<string | null>(null)
  const [rename, setRename] = useState<{ id: string; name: string } | null>(null)
  const blank = { name: '', industry: INDUSTRIES[0], city: '', ownerName: '', ownerEmail: '', password: '', plan: 'Starter', maxUsers: 5, logo: null as string | null }
  const [f, setF] = useState(blank)
  const { data, error, loading } = useLoad(() => (p ? p.companies() : Promise.resolve([])), [tick])
  if (!p) return <Alert kind="info">{tr('The owner panel is not available.')}</Alert>
  if (loading && !data) return <Spinner />
  if (error) return <Alert>{error}</Alert>
  const rows = data!
  const reload = () => setTick((t) => t + 1)
  const act = async (fn: () => Promise<unknown>, ok: string) => { setMsg(null); try { await fn(); setMsg({ ok: true, t: ok }); reload(); await refresh() } catch (e) { setMsg({ ok: false, t: errMsg(e) }) } }
  const submit = async (e: FormEvent) => {
    e.preventDefault(); setMsg(null); setBusy(true)
    try {
      const newId = await p.createCompany(f)
      if (f.logo) { try { await p.update(newId, { logo: f.logo }) } catch { /* logo can be added later */ } }
      setShare({ company: f.name.trim(), name: f.ownerName.trim(), email: f.ownerEmail.trim().toLowerCase(), password: f.password })
      setF(blank); setOpen(false); reload(); await refresh()
    } catch (er) { setMsg({ ok: false, t: errMsg(er) }) }
    setBusy(false)
  }
  const suspended = rows.filter((r) => r.company.status === 'suspended').length
  return (
    <>
      <div className="row-actions" style={{ justifyContent: 'space-between', marginBottom: 14 }}>
        <p className="muted" style={{ margin: 0 }}>{tr('You create each client company and its logins. Clients only see their own company.')}</p>
        <button className="btn btn-primary" onClick={() => { setOpen((o) => !o); setShare(null) }}>+ {tr('New client company')}</button>
      </div>
      {msg && <Alert kind={msg.ok ? 'ok' : 'error'}>{msg.t}</Alert>}
      {share && <Share {...share} onClose={() => setShare(null)} />}
      <Kpis items={[
        { label: 'Client companies', value: String(rows.length) },
        { label: 'Active', value: String(rows.length - suspended) },
        { label: 'Suspended', value: String(suspended), tone: suspended ? 'red' : undefined },
        { label: 'Users (all clients)', value: String(rows.reduce((s, r) => s + r.users + r.invited, 0)) },
      ]} />
      {open && (
        <form className="card form-card" onSubmit={submit}>
          <h3>{tr('New client company')}</h3>
          <div className="form-grid">
            <Field label={tr('Company name')}><input required minLength={2} value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} placeholder="e.g. Al-Rehman Poultry, Okara" /></Field>
            <Field label={tr('Industry')}><select value={f.industry} onChange={(e) => setF({ ...f, industry: e.target.value })}>{INDUSTRIES.map((i) => <option key={i} value={i}>{tr(i)}</option>)}</select></Field>
            <Field label={tr('City')}><input value={f.city} onChange={(e) => setF({ ...f, city: e.target.value })} /></Field>
            <Field label={tr('Plan')}><select value={f.plan} onChange={(e) => { const pl = PLANS.find((x) => x.name === e.target.value)!; setF({ ...f, plan: pl.name, maxUsers: pl.users }) }}>{PLANS.map((x) => <option key={x.name} value={x.name}>{tr(x.name)} ({x.users} {tr('users')})</option>)}</select></Field>
            <Field label={tr('User limit')}><input type="number" min={1} value={f.maxUsers} onChange={(e) => setF({ ...f, maxUsers: Number(e.target.value) })} /></Field>
            <Field label={tr("Client owner's name")}><input value={f.ownerName} onChange={(e) => setF({ ...f, ownerName: e.target.value })} /></Field>
            <Field label={tr("Client owner's email (their login)")}><input type="email" required value={f.ownerEmail} onChange={(e) => setF({ ...f, ownerEmail: e.target.value })} /></Field>
            <PasswordField value={f.password} onChange={(v) => setF({ ...f, password: v })} />
            <Field label={tr('Client logo')} hint={tr('Shows inside their app instead of Bhulan')}>
              <LogoPick value={f.logo} onChange={(logo) => setF({ ...f, logo })} />
            </Field>
          </div>
          <div className="row-actions"><button type="button" className="btn btn-ghost" onClick={() => setOpen(false)}>{tr('Cancel')}</button><button className="btn btn-primary" disabled={busy}>{busy ? tr('Creating…') : tr('Create company and login')}</button></div>
        </form>
      )}
      <div className="card table-card">
        <table className="table">
          <thead><tr><th>{tr('Company')}</th><th>{tr('Industry')}</th><th>{tr('Plan')}</th><th className="num">{tr('Users')}</th><th>{tr('Status')}</th><th /></tr></thead>
          <tbody>
            {rows.map(({ company: c, users, invited }) => {
              const used = users + invited, full = !!c.max_users && used >= c.max_users
              return (
                <tr key={c.id} className="no-click">
                  <td data-label={tr('Company')}>
                    {rename?.id === c.id ? (
                      <span className="row-gap">
                        <input value={rename.name} onChange={(e) => setRename({ id: c.id, name: e.target.value })} aria-label={tr('Company name')} />
                        <button className="btn btn-sm btn-primary" disabled={rename.name.trim().length < 2} onClick={() => { const n = rename.name.trim(); setRename(null); void act(() => p.update(c.id, { name: n }), `${tr('Renamed to')} ${n}`) }}>{tr('Save')}</button>
                        <button className="btn btn-sm btn-ghost" onClick={() => setRename(null)}>{tr('Cancel')}</button>
                      </span>
                    ) : (
                      <div className="co-cell">
                        <CompanyMark company={c} small />
                        <div className="co-text">
                          <strong>{c.name}</strong>
                          <small className="muted">{[c.city, c.created_at && `${tr('since')} ${fmtDate(c.created_at.slice(0, 10))}`].filter(Boolean).join(' · ')}</small>
                          <span className="co-tools">
                            <button className="btn btn-xs btn-ghost" onClick={() => setRename({ id: c.id, name: c.name })}>{tr('Rename')}</button>
                            <LogoPick value={c.logo ?? null} compact onChange={(logo) => act(() => p.update(c.id, { logo }), logo ? `${c.name}: ${tr('logo saved')}` : `${c.name}: ${tr('logo removed')}`)} />
                          </span>
                        </div>
                      </div>
                    )}
                  </td>
                  <td data-label={tr('Industry')}>{tr(c.industry ?? '')}</td>
                  <td data-label={tr('Plan')}>{tr(c.plan ?? '-')}</td>
                  <td data-label={tr('Users')} className="num">
                    <span className={full ? 'neg' : ''}>{used} / {c.max_users ?? '∞'}</span>
                    <div className="mini-steps">
                      <button className="btn btn-sm btn-ghost" disabled={(c.max_users ?? 1) <= Math.max(1, used)} onClick={() => act(() => p.update(c.id, { max_users: (c.max_users ?? used) - 1 }), `${c.name}: ${tr('user limit lowered')}`)}>−</button>
                      <button className="btn btn-sm btn-ghost" onClick={() => act(() => p.update(c.id, { max_users: (c.max_users ?? used) + 1 }), `${c.name}: ${tr('user limit raised')}`)}>+</button>
                    </div>
                  </td>
                  <td data-label={tr('Status')}>{c.status === 'suspended' ? <Badge tone="red">{tr('Suspended')}</Badge> : <Badge tone="green">{tr('Active')}</Badge>}</td>
                  <td className="actions-cell"><div className="row-actions">
                    <button className="btn btn-sm btn-ghost" onClick={() => setLogins(logins === c.id ? null : c.id)}>{tr('Logins')}</button>
                    {demo && <button className="btn btn-sm btn-ghost" onClick={() => { selectCompany(c.id); nav('/') }}>{tr('Open')}</button>}
                    {c.status === 'suspended'
                      ? <button className="btn btn-sm btn-primary" onClick={() => act(() => p.update(c.id, { status: 'active' }), `${c.name} ${tr('is active again.')}`)}>{tr('Re-activate')}</button>
                      : <button className="btn btn-sm btn-danger-ghost" onClick={() => act(() => p.update(c.id, { status: 'suspended' }), `${c.name} ${tr('suspended: its users can no longer open its data.')}`)}>{tr('Suspend')}</button>}
                  </div></td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>
      {logins && <Logins company={rows.find((r) => r.company.id === logins)!.company} onShare={setShare} onChange={reload} />}
    </>
  )
}

/** The logins of one client company: add one, or reset a password. */
function Logins({ company, onShare, onChange }: { company: Company; onShare: (s: { company: string; name: string; email: string; password: string }) => void; onChange: () => void }) {
  const p = api.platform!
  const [tick, setTick] = useState(0)
  const { data, error, loading } = useLoad(() => p.users(company.id), [company.id, tick])
  const [f, setF] = useState({ fullName: '', email: '', password: '', role: 'manager' as Role })
  const [reset, setReset] = useState<{ id: string; pw: string } | null>(null)
  const [msg, setMsg] = useState('')
  const [busy, setBusy] = useState(false)
  async function add(e: FormEvent) {
    e.preventDefault(); setMsg(''); setBusy(true)
    try {
      await p.addLogin(company.id, f)
      onShare({ company: company.name, name: f.fullName.trim(), email: f.email.trim().toLowerCase(), password: f.password })
      setF({ fullName: '', email: '', password: '', role: 'manager' }); setTick((t) => t + 1); onChange()
    } catch (er) { setMsg(errMsg(er)) }
    setBusy(false)
  }
  async function doReset(u: PlatformUser) {
    if (!reset) return
    setMsg(''); setBusy(true)
    try { await p.setPassword(u.user_id, reset.pw); onShare({ company: company.name, name: u.full_name ?? '', email: u.email ?? '', password: reset.pw }); setReset(null) }
    catch (er) { setMsg(errMsg(er)) }
    setBusy(false)
  }
  return (
    <section className="card">
      <div className="card-head"><h2>{company.name}: {tr('logins')}</h2></div>
      {msg && <Alert>{msg}</Alert>}
      {loading && !data ? <Spinner /> : error ? <Alert>{error}</Alert> : (
        <table className="table">
          <thead><tr><th>{tr('Name')}</th><th>{tr('Email')}</th><th>{tr('Role')}</th><th>{tr('Last login')}</th><th>{tr('Last seen')}</th><th>{tr('Location')}</th><th /></tr></thead>
          <tbody>
            {data!.map((u) => (
              <tr key={u.user_id} className="no-click">
                <td data-label={tr('Name')}>{u.full_name || '-'}</td>
                <td data-label={tr('Email')}>{u.email}</td>
                <td data-label={tr('Role')}>{tr(ROLES.find((r) => r.value === u.role)?.label ?? u.role)}</td>
                <td data-label={tr('Last login')}>{u.last_login ? <span title={new Date(u.last_login).toLocaleString()}>{ago(u.last_login)}</span> : <span className="muted">{tr('Never')}</span>}</td>
                <td data-label={tr('Last seen')}>{u.last_seen ? <span title={new Date(u.last_seen).toLocaleString()}>{ago(u.last_seen)}</span> : '–'}</td>
                <td data-label={tr('Location')}>{[u.city, u.country].filter(Boolean).join(', ') || '–'}{u.device && <><br /><small className="muted">{u.device}</small></>}</td>
                <td className="actions-cell"><div className="row-actions">
                  {reset?.id === u.user_id ? (
                    <span className="row-gap">
                      <input value={reset.pw} minLength={8} onChange={(e) => setReset({ id: u.user_id, pw: e.target.value })} aria-label="New password" />
                      <button className="btn btn-sm btn-primary" disabled={busy || reset.pw.length < 8} onClick={() => doReset(u)}>{tr('Save')}</button>
                      <button className="btn btn-sm btn-ghost" onClick={() => setReset(null)}>{tr('Cancel')}</button>
                    </span>
                  ) : <button className="btn btn-sm btn-ghost" onClick={() => setReset({ id: u.user_id, pw: makePassword() })}>{tr('Reset password')}</button>}
                </div></td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      <form onSubmit={add} className="stack" style={{ marginTop: 12 }}>
        <h3>{tr('Add a login')}</h3>
        <div className="form-grid">
          <Field label={tr('Name')}><input value={f.fullName} onChange={(e) => setF({ ...f, fullName: e.target.value })} /></Field>
          <Field label={tr('Email (their login)')}><input type="email" required value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} /></Field>
          <Field label={tr('Role')}><select value={f.role} onChange={(e) => setF({ ...f, role: e.target.value as Role })}>{ROLES.map((r) => <option key={r.value} value={r.value}>{tr(r.label)}</option>)}</select></Field>
          <PasswordField value={f.password} onChange={(v) => setF({ ...f, password: v })} />
        </div>
        <button className="btn btn-primary" disabled={busy}>{tr('Add login')}</button>
      </form>
    </section>
  )
}

/** Pick a logo image (kept small, transparent background kept). */
function LogoPick({ value, onChange, compact }: { value: string | null; onChange: (v: string | null) => void; compact?: boolean }) {
  const [err, setErr] = useState('')
  return (
    <span className={'logo-pick' + (compact ? ' compact' : '')}>
      {!compact && value && <img src={value} alt="" />}
      <label className={'btn btn-ghost ' + (compact ? 'btn-xs' : 'btn-sm')}>{value ? tr('Change logo') : tr('Upload logo')}
        <input type="file" accept="image/*" hidden onChange={async (e) => { const file = e.target.files?.[0]; e.target.value = ''; if (!file) return; setErr(''); try { onChange(await fitImage(file, 320)) } catch (er) { setErr(errMsg(er)) } }} />
      </label>
      {value && <button type="button" className={'btn btn-danger-ghost ' + (compact ? 'btn-xs' : 'btn-sm')} onClick={() => onChange(null)}>{tr('Remove')}</button>}
      {err && <span className="field-error">{err}</span>}
    </span>
  )
}
