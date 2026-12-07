import type { ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { useCompany } from '../lib/session'
import { PageHead } from '../components/ui'
import { tr } from '../i18n'
import type { Kpi } from './types'

export function Kpis({ items }: { items: Kpi[] }) {
  return (
    <div className="kpis">
      {items.map((k) => {
        const body = <><span className="kpi-label">{tr(k.label)}</span><span className={'kpi-value' + (typeof k.value === 'string' && k.value.startsWith('Rs') ? ' kpi-money' : '')}>{k.value}</span>{k.foot && <span className="kpi-foot">{k.foot}</span>}</>
        const cls = 'kpi' + (k.tone ? ` kpi-${k.tone}` : '')
        return k.to ? <Link key={k.label} to={k.to} className={cls}>{body}</Link> : <div key={k.label} className={cls}>{body}</div>
      })}
    </div>
  )
}

export function Hello({ actions }: { actions?: ReactNode }) {
  const { company, user } = useCompany()
  return <PageHead title={`${tr('Assalam o Alaikum')}${user.fullName ? ', ' + user.fullName.split(' ')[0] : ''}`}
    sub={`${company.name} · ${new Date().toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' })}`} actions={actions} />
}

export function ListCard({ title, to, items, empty }: { title: string; to?: string; empty?: string; items: { key: string; to?: string; main: ReactNode; sub?: ReactNode; right?: ReactNode }[] }) {
  return (
    <section className="card">
      <div className="card-head"><h2>{tr(title)}</h2>{to && <Link to={to} className="small">{tr('See all')}</Link>}</div>
      {items.length === 0 ? <p className="muted">{tr(empty ?? 'Nothing here')}</p> : (
        <ul className="alert-list">
          {items.map((i) => {
            const inner = <><div><strong>{i.main}</strong>{i.sub && <span className="muted">{i.sub}</span>}</div>{i.right}</>
            return <li key={i.key}>{i.to ? <Link to={i.to}>{inner}</Link> : <div>{inner}</div>}</li>
          })}
        </ul>
      )}
    </section>
  )
}

export function Bars({ title, rows, fmt }: { title: string; rows: { label: string; value: number }[]; fmt?: (n: number) => string }) {
  const max = Math.max(1, ...rows.map((r) => r.value))
  return (
    <section className="card">
      <h2>{tr(title)}</h2>
      <ul className="bars">
        {rows.map((r) => <li key={r.label}><span className="bar-label">{r.label}</span><span className="bar-track"><span className="bar-fill" style={{ width: `${(r.value / max) * 100}%` }} /></span><span className="bar-n wide">{fmt ? fmt(r.value) : r.value}</span></li>)}
      </ul>
    </section>
  )
}
