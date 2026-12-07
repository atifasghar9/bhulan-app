import type { ReactNode } from 'react'
import { cnicExpiry } from '../lib/cnic'

export function Spinner() {
  return <div className="spinner" role="status" aria-label="Loading" />
}

export function Field({ label, hint, error, children, span }: {
  label: string; hint?: string; error?: string; children: ReactNode; span?: boolean
}) {
  return (
    <label className={'field' + (span ? ' span' : '')}>
      <span className="field-label">{label}</span>
      {children}
      {error ? <span className="field-error">{error}</span> : hint ? <span className="field-hint">{hint}</span> : null}
    </label>
  )
}

export function Alert({ kind = 'error', children }: { kind?: 'error' | 'ok' | 'info'; children: ReactNode }) {
  return <div className={`alert alert-${kind}`} role={kind === 'error' ? 'alert' : 'status'}>{children}</div>
}

export function Badge({ tone = 'grey', children }: { tone?: 'grey' | 'green' | 'red' | 'amber' | 'navy'; children: ReactNode }) {
  return <span className={`badge badge-${tone}`}>{children}</span>
}

export function CnicBadge({ expiry }: { expiry?: string | null }) {
  const x = cnicExpiry(expiry)
  const tone = x.level === 'expired' ? 'red' : x.level === 'urgent' ? 'red' : x.level === 'soon' ? 'amber' : x.level === 'ok' ? 'green' : 'grey'
  return <Badge tone={tone}>{x.level === 'ok' ? 'Valid' : x.label}</Badge>
}

export function Empty({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <div className="empty">
      <div className="empty-icon" aria-hidden>◌</div>
      <strong>{title}</strong>
      {children && <div className="muted">{children}</div>}
    </div>
  )
}

export function PageHead({ title, sub, actions }: { title: string; sub?: ReactNode; actions?: ReactNode }) {
  return (
    <div className="page-head">
      <div>
        <h1>{title}</h1>
        {sub && <p className="muted">{sub}</p>}
      </div>
      {actions && <div className="page-actions">{actions}</div>}
    </div>
  )
}
