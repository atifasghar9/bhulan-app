// Bhulan platform owner panel: client companies (create, user limits, suspend; demo only for now) and user activity.
import { useState, type FormEvent } from 'react'
import { useNavigate } from 'react-router-dom'
import { api } from '../lib/api'
import { errMsg, fmtDate } from '../lib/format'
import { useCompany } from '../lib/session'
import { useLoad } from '../lib/useLoad'
import { INDUSTRIES } from '../lib/types'
import { Alert, Badge, Field, PageHead, Spinner } from '../components/ui'
import { Kpis } from '../generic/Dash'
import { tr } from '../i18n'
import ActivityPanel from './Activity'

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

function Companies() {
  const { selectCompany, refresh } = useCompany()
  const nav = useNavigate()
  const p = api.platform
  const [tick, setTick] = useState(0)
  const [msg, setMsg] = useState<{ ok: boolean; t: string } | null>(null)
  const [open, setOpen] = useState(false)
  const blank = { name: '', industry: INDUSTRIES[4], city: '', ownerName: '', ownerEmail: '', plan: 'Starter', maxUsers: 5 }
  const [f, setF] = useState(blank)
  const { data, error, loading } = useLoad(() => (p ? p.companies() : Promise.resolve([])), [tick])
  if (!p) return <Alert kind="info">{tr('The owner panel is available in the demo for now.')}</Alert>
  if (loading && !data) return <Spinner />
  if (error) return <Alert>{error}</Alert>
  const rows = data!
  const reload = () => setTick((t) => t + 1)
  const act = async (fn: () => Promise<unknown>, ok: string) => { setMsg(null); try { await fn(); setMsg({ ok: true, t: ok }); reload(); await refresh() } catch (e) { setMsg({ ok: false, t: errMsg(e) }) } }
  const submit = (e: FormEvent) => {
    e.preventDefault()
    act(async () => { await p.createCompany(f); setF(blank); setOpen(false) }, `${f.name} ${tr('created. The client owner gets a login invite; they cannot create companies themselves.')}`)
  }
  const suspended = rows.filter((r) => r.company.status === 'suspended').length
  return (
    <>
      <div className="row-actions" style={{ justifyContent: 'space-between', marginBottom: 14 }}>
        <p className="muted" style={{ margin: 0 }}>{tr('You create each client company and its first login, set how many users it may have, and suspend it if needed.')}</p>
        <button className="btn btn-primary" onClick={() => setOpen((o) => !o)}>+ {tr('New client company')}</button>
      </div>
      {msg && <Alert kind={msg.ok ? 'ok' : 'error'}>{msg.t}</Alert>}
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
            <Field label={tr('Company name')}><input required value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} placeholder="e.g. Al-Rehman Poultry, Okara" /></Field>
            <Field label={tr('Industry')}><select value={f.industry} onChange={(e) => setF({ ...f, industry: e.target.value })}>{INDUSTRIES.map((i) => <option key={i} value={i}>{tr(i)}</option>)}</select></Field>
            <Field label={tr('City')}><input value={f.city} onChange={(e) => setF({ ...f, city: e.target.value })} /></Field>
            <Field label={tr('Plan')}><select value={f.plan} onChange={(e) => { const pl = PLANS.find((x) => x.name === e.target.value)!; setF({ ...f, plan: pl.name, maxUsers: pl.users }) }}>{PLANS.map((x) => <option key={x.name} value={x.name}>{tr(x.name)} ({x.users} {tr('users')})</option>)}</select></Field>
            <Field label={tr('User limit')}><input type="number" min={1} value={f.maxUsers} onChange={(e) => setF({ ...f, maxUsers: Number(e.target.value) })} /></Field>
            <Field label={tr("Client owner's name")}><input value={f.ownerName} onChange={(e) => setF({ ...f, ownerName: e.target.value })} /></Field>
            <Field label={tr("Client owner's email (their login)")} hint={tr('They get a sign-in invite. Demo: no email is sent.')}><input type="email" value={f.ownerEmail} onChange={(e) => setF({ ...f, ownerEmail: e.target.value })} /></Field>
          </div>
          <div className="row-actions"><button type="button" className="btn btn-ghost" onClick={() => setOpen(false)}>{tr('Cancel')}</button><button className="btn btn-primary">{tr('Create company')}</button></div>
        </form>
      )}
      <div className="card table-card">
        <table className="table">
          <thead><tr><th>{tr('Company')}</th><th>{tr('Industry')}</th><th>{tr('Plan')}</th><th className="num">{tr('Users')}</th><th className="num">{tr('Staff records')}</th><th>{tr('Status')}</th><th /></tr></thead>
          <tbody>
            {rows.map(({ company: c, users, invited, employees }) => {
              const used = users + invited, full = !!c.max_users && used >= c.max_users
              return (
                <tr key={c.id} className="no-click">
                  <td data-label={tr('Company')}><strong>{c.name}</strong><br /><small className="muted">{c.city ?? ''}{c.created_at ? ` · ${tr('since')} ${fmtDate(c.created_at.slice(0, 10))}` : ''}</small></td>
                  <td data-label={tr('Industry')}>{tr(c.industry ?? '')}</td>
                  <td data-label={tr('Plan')}>{tr(c.plan ?? '')}</td>
                  <td data-label={tr('Users')} className="num">
                    <span className={full ? 'neg' : ''}>{used} / {c.max_users ?? '∞'}</span>
                    <div className="mini-steps">
                      <button className="btn btn-sm btn-ghost" disabled={(c.max_users ?? 1) <= Math.max(1, used)} onClick={() => act(() => p.update(c.id, { max_users: (c.max_users ?? used) - 1 }), `${c.name}: ${tr('user limit lowered')}`)}>−</button>
                      <button className="btn btn-sm btn-ghost" onClick={() => act(() => p.update(c.id, { max_users: (c.max_users ?? used) + 1 }), `${c.name}: ${tr('user limit raised')}`)}>+</button>
                    </div>
                  </td>
                  <td data-label={tr('Staff records')} className="num">{employees}</td>
                  <td data-label={tr('Status')}>{c.status === 'suspended' ? <Badge tone="red">{tr('Suspended')}</Badge> : <Badge tone="green">{tr('Active')}</Badge>}</td>
                  <td className="row-actions">
                    <button className="btn btn-sm btn-ghost" onClick={() => { selectCompany(c.id); nav('/') }}>{tr('Open')}</button>
                    <button className="btn btn-sm btn-ghost" onClick={() => { selectCompany(c.id); nav('/team') }}>{tr('Users')}</button>
                    {c.status === 'suspended'
                      ? <button className="btn btn-sm btn-primary" onClick={() => act(() => p.update(c.id, { status: 'active' }), `${c.name} ${tr('is active again.')}`)}>{tr('Re-activate')}</button>
                      : <button className="btn btn-sm btn-danger-ghost" onClick={() => act(() => p.update(c.id, { status: 'suspended' }), `${c.name} ${tr('suspended: its users can no longer sign in.')}`)}>{tr('Suspend')}</button>}
                  </td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>
      <p className="muted small">{tr('In the live system this panel will be connected to the database once you have your first paying client. Demo changes stay in this browser.')}</p>
    </>
  )
}
