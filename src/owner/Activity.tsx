// Owner panel: who is using the app right now, in which module, last seen, and usage numbers per client company.
import { useMemo, useState } from 'react'
import { api } from '../lib/api'
import { useLoad } from '../lib/useLoad'
import { minsAgo, ONLINE_MINS, type ActivityEvent, type Presence } from '../lib/activity'
import { Alert, Badge, Spinner } from '../components/ui'
import { Kpis } from '../generic/Dash'
import { fmtDate } from '../lib/format'
import { tr } from '../i18n'

const PERIODS = [{ days: 1, label: 'Today' }, { days: 7, label: '7 days' }, { days: 30, label: '30 days' }]

export function ago(iso: string) {
  const m = minsAgo(iso)
  if (m < 1) return tr('just now')
  if (m < 60) return `${m} ${tr('min ago')}`
  const h = Math.round(m / 60)
  if (h < 24) return `${h} ${tr(h === 1 ? 'hour ago' : 'hours ago')}`
  return fmtDate(iso.slice(0, 10))
}

function Status({ iso }: { iso: string }) {
  const m = minsAgo(iso)
  if (m <= ONLINE_MINS) return <Badge tone="green">● {tr('Online')}</Badge>
  if (m <= 60) return <Badge tone="amber">{tr('Away')}</Badge>
  return <Badge>{tr('Offline')}</Badge>
}

/** Plain horizontal bars: one colour, the number written beside each bar. */
function Bars({ rows, unit }: { rows: { label: string; value: number }[]; unit: string }) {
  const max = Math.max(1, ...rows.map((r) => r.value))
  if (rows.length === 0) return <p className="muted">{tr('No activity in this period.')}</p>
  return (
    <ul className="hbars">
      {rows.map((r) => (
        <li key={r.label} title={`${tr(r.label)}: ${r.value} ${tr(unit)}`}>
          <span className="hbar-label">{tr(r.label)}</span>
          <span className="hbar-track"><span className="hbar-fill" style={{ width: `${(r.value / max) * 100}%` }} /></span>
          <span className="hbar-num">{r.value}</span>
        </li>
      ))}
    </ul>
  )
}

/** Sign-ins per day as small columns, oldest on the left. */
function Daily({ events, days }: { events: ActivityEvent[]; days: number }) {
  const cols = useMemo(() => {
    const out: { key: string; label: string; n: number }[] = []
    for (let d = days - 1; d >= 0; d--) {
      const dt = new Date(); dt.setDate(dt.getDate() - d)
      const key = dt.toLocaleDateString('en-CA')
      out.push({ key, label: dt.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' }), n: 0 })
    }
    for (const e of events) if (e.kind === 'login') { const c = out.find((o) => o.key === new Date(e.at).toLocaleDateString('en-CA')); if (c) c.n++ }
    return out
  }, [events, days])
  const max = Math.max(1, ...cols.map((c) => c.n))
  return (
    <div className="vbars" role="img" aria-label={tr('Sign-ins per day')}>
      {cols.map((c, i) => (
        <div key={c.key} className="vbar" title={`${c.label}: ${c.n} ${tr('sign-ins')}`}>
          <span className="vbar-num">{c.n || ''}</span>
          <span className="vbar-fill" style={{ height: `${(c.n / max) * 100}%` }} />
          <span className="vbar-label">{i === 0 || i === cols.length - 1 || cols.length <= 7 || i % 7 === 0 ? c.label : ''}</span>
        </div>
      ))}
    </div>
  )
}

export default function ActivityPanel() {
  const a = api.activity
  const [days, setDays] = useState(7)
  const [company, setCompany] = useState('')
  const [tick, setTick] = useState(0)
  const [all, setAll] = useState(false)
  const { data, error, loading } = useLoad(() => (a ? a.report(days) : Promise.resolve({ events: [], presence: [] })), [days, tick])
  if (!a) return <Alert kind="info">{tr('Activity tracking is not switched on yet.')}</Alert>
  if (loading && !data) return <Spinner />
  if (error) return <Alert>{tr('Could not load activity. If this is the live site, run database step 0007 first.')} ({error})</Alert>

  const companies = [...new Map([...data!.presence, ...data!.events].map((x) => [x.company_id, x.company_name ?? x.company_id])).entries()]
    .sort((x, y) => String(x[1]).localeCompare(String(y[1])))
  const keep = <T extends { company_id: string }>(xs: T[]) => (company ? xs.filter((x) => x.company_id === company) : xs)
  const events = keep(data!.events)
  const presence: Presence[] = keep(data!.presence).sort((x, y) => y.last_seen.localeCompare(x.last_seen))
  const online = presence.filter((p) => minsAgo(p.last_seen) <= ONLINE_MINS)
  const logins = events.filter((e) => e.kind === 'login')
  const views = events.filter((e) => e.kind === 'view')
  const activeUsers = new Set(events.map((e) => e.user_id)).size

  const count = (xs: string[]) => [...xs.reduce((m, k) => m.set(k, (m.get(k) ?? 0) + 1), new Map<string, number>())]
    .map(([label, value]) => ({ label, value })).sort((x, y) => y.value - x.value)
  const modules = count(views.map((e) => e.module)).slice(0, 10)

  const perCompany = companies.filter(([id]) => !company || id === company).map(([id, name]) => {
    const ev = data!.events.filter((e) => e.company_id === id)
    const seen = data!.presence.filter((p) => p.company_id === id).map((p) => p.last_seen).sort().pop()
    const top = count(ev.filter((e) => e.kind === 'view').map((e) => e.module))[0]
    return { id, name, users: new Set(ev.map((e) => e.user_id)).size, logins: ev.filter((e) => e.kind === 'login').length, views: ev.filter((e) => e.kind === 'view').length, top: top?.label, seen }
  }).sort((x, y) => y.views - x.views)

  return (
    <>
      <div className="filters-row">
        <div className="seg">{PERIODS.map((p) => <button key={p.days} className={days === p.days ? 'on' : ''} onClick={() => setDays(p.days)}>{tr(p.label)}</button>)}</div>
        <select value={company} onChange={(e) => setCompany(e.target.value)} aria-label={tr('Client company')}>
          <option value="">{tr('All client companies')}</option>
          {companies.map(([id, name]) => <option key={id} value={id}>{name}</option>)}
        </select>
        <button className="btn btn-sm btn-ghost" onClick={() => setTick((t) => t + 1)}>{tr('Refresh')}</button>
      </div>

      <Kpis items={[
        { label: 'Online now', value: String(online.length) },
        { label: 'Active users', value: String(activeUsers) },
        { label: 'Sign-ins', value: String(logins.length) },
        { label: 'Most used module', value: <span className="kpi-text">{modules[0] ? tr(modules[0].label) : '–'}</span> },
      ]} />

      <section className="card table-card">
        <div className="card-head pad"><h2>{tr('Who is active')}</h2><small className="muted">{tr('Online = used the app in the last 5 minutes')}</small></div>
        {presence.length === 0 ? <p className="muted pad">{tr('Nobody has used the app yet.')}</p> : (
          <table className="table">
            <thead><tr><th>{tr('User')}</th><th>{tr('Company')}</th><th>{tr('Module now / last')}</th><th>{tr('Last seen')}</th><th>{tr('Status')}</th></tr></thead>
            <tbody>
              {(all ? presence : presence.slice(0, 10)).map((p) => (
                <tr key={p.user_id + p.company_id} className="no-click">
                  <td data-label={tr('User')}><strong>{p.user_name ?? '—'}</strong></td>
                  <td data-label={tr('Company')}>{p.company_name ?? ''}</td>
                  <td data-label={tr('Module now / last')}>{tr(p.module)}</td>
                  <td data-label={tr('Last seen')}>{ago(p.last_seen)}</td>
                  <td data-label={tr('Status')}><Status iso={p.last_seen} /></td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
        {presence.length > 10 && <div className="pad"><button className="btn btn-sm btn-ghost" onClick={() => setAll((x) => !x)}>{all ? tr('Show fewer') : `${tr('Show all')} (${presence.length})`}</button></div>}
      </section>

      <div className="grid-2">
        <section className="card">
          <div className="card-head"><h2>{tr('Most used modules')}</h2><small className="muted">{tr('times opened')}</small></div>
          <Bars rows={modules} unit="times opened" />
        </section>
        <section className="card">
          <div className="card-head"><h2>{tr('Sign-ins per day')}</h2></div>
          {days === 1 ? <p className="muted">{logins.length} {tr('sign-ins today')}</p> : <Daily events={events} days={days} />}
        </section>
      </div>

      <section className="card table-card">
        <div className="card-head pad"><h2>{tr('Usage by client company')}</h2></div>
        <table className="table">
          <thead><tr><th>{tr('Company')}</th><th className="num">{tr('Active users')}</th><th className="num">{tr('Sign-ins')}</th><th className="num">{tr('Pages opened')}</th><th>{tr('Most used module')}</th><th>{tr('Last activity')}</th></tr></thead>
          <tbody>
            {perCompany.map((c) => (
              <tr key={c.id} className="no-click">
                <td data-label={tr('Company')}><strong>{c.name}</strong></td>
                <td data-label={tr('Active users')} className="num">{c.users}</td>
                <td data-label={tr('Sign-ins')} className="num">{c.logins}</td>
                <td data-label={tr('Pages opened')} className="num">{c.views}</td>
                <td data-label={tr('Most used module')}>{c.top ? tr(c.top) : '–'}</td>
                <td data-label={tr('Last activity')}>{c.seen ? ago(c.seen) : '–'}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>
      <p className="muted small">{tr(api.mode === 'demo'
        ? 'Demo: these are made-up sample users, plus your own clicks in this browser.'
        : 'Counts sign-ins and each module opened. Your own visits to the owner panel are not counted. Kept for 180 days.')}</p>
    </>
  )
}
