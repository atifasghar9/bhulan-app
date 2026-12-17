// Small, dependency-free charts for dashboards. They follow the page direction:
// in Urdu (right-to-left) time runs from right to left, like the text.
import { useState, type ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { lang, tr } from '../i18n'

const rtl = () => lang === 'ur'

export interface Point { key?: string; label: string; value: number; tip?: string }

export function ChartCard({ title, sub, to, link, children }: { title: string; sub?: ReactNode; to?: string; link?: string; children: ReactNode }) {
  return (
    <section className="card chart-card">
      <div className="card-head"><h2>{tr(title)}</h2>{to && <Link to={to} className="small">{tr(link ?? 'See all')}</Link>}</div>
      {sub && <p className="muted small chart-sub">{sub}</p>}
      {children}
    </section>
  )
}

/** Vertical columns, e.g. fees collected per month. Hover or tap a bar to see its details. */
export function ColumnChart({ rows, fmt = String, label }: { rows: Point[]; fmt?: (n: number) => string; label: string }) {
  const [hot, setHot] = useState<number | null>(null)
  const max = Math.max(1, ...rows.map((r) => r.value))
  const few = rows.length <= 8
  const step = Math.ceil(rows.length / 6) // about six date labels, counted back from the newest
  if (!rows.length) return <p className="muted">{tr('No data yet')}</p>
  const tip = (r: Point) => r.tip ?? `${r.label}: ${fmt(r.value)}`
  return (
    <>
      <div className="vbars chart-cols" role="img" aria-label={tr(label)} onPointerLeave={() => setHot(null)}>
        {rows.map((r, i) => (
          <div key={r.key ?? r.label} className={'vbar' + (hot === i ? ' hot' : '')} onPointerEnter={() => setHot(i)} onPointerDown={() => setHot(i)}>
            <span className="vbar-num">{few && r.value ? fmt(r.value) : ''}</span>
            <span className="vbar-fill" style={{ height: `${(r.value / max) * 100}%` }} />
            <span className="vbar-label">{few || (rows.length - 1 - i) % step === 0 ? r.label : ''}</span>
          </div>
        ))}
      </div>
      <p className="chart-tip small">{hot != null && rows[hot] ? tip(rows[hot]) : <span className="muted">{tr('Tap a bar to see the details')}</span>}</p>
    </>
  )
}

/** Horizontal bars, e.g. a funnel or a breakdown by category. */
export function BarList({ rows, fmt = String }: { rows: Point[]; fmt?: (n: number) => string }) {
  const max = Math.max(1, ...rows.map((r) => r.value))
  if (!rows.length) return <p className="muted">{tr('No data yet')}</p>
  return (
    <ul className="hbars chart-hbars">
      {rows.map((r) => (
        <li key={r.key ?? r.label} title={r.tip}>
          <span className="hbar-label">{r.label}</span>
          <span className="hbar-track"><span className="hbar-fill" style={{ width: `${(r.value / max) * 100}%` }} /></span>
          <span className="hbar-num">{fmt(r.value)}</span>
        </li>
      ))}
    </ul>
  )
}

/** A trend line with a shaded area. Hover or tap shows the value for that day. */
export function LineChart({ points, fmt = String, min = 0, max, label }: { points: Point[]; fmt?: (n: number) => string; min?: number; max?: number; label: string }) {
  const [hot, setHot] = useState<number | null>(null)
  if (points.length < 2) return <p className="muted">{tr('Not enough data yet')}</p>
  const W = 600, H = 160
  const top = max ?? niceMax(Math.max(...points.map((p) => p.value)))
  const span = Math.max(1, top - min)
  const xf = (i: number) => { const f = i / (points.length - 1); return rtl() ? 1 - f : f }
  const yf = (v: number) => 1 - (Math.min(top, Math.max(min, v)) - min) / span
  const line = points.map((p, i) => `${(xf(i) * W).toFixed(1)},${(yf(p.value) * H).toFixed(1)}`)
  const area = `M${xf(0) * W},${H} L${line.join(' L')} L${xf(points.length - 1) * W},${H} Z`
  const ticks = [min, min + span / 2, top]
  const pick = (clientX: number, el: HTMLElement) => {
    const b = el.getBoundingClientRect()
    let f = (clientX - b.left) / b.width
    if (rtl()) f = 1 - f
    setHot(Math.max(0, Math.min(points.length - 1, Math.round(f * (points.length - 1)))))
  }
  const h = hot == null ? null : points[hot]
  return (
    <div className="line-chart" role="img" aria-label={tr(label)}>
      <div className="lc-axis">{[...ticks].reverse().map((t) => <span key={t}>{fmt(t)}</span>)}</div>
      <div className="lc-plot" onPointerMove={(e) => pick(e.clientX, e.currentTarget)} onPointerDown={(e) => pick(e.clientX, e.currentTarget)} onPointerLeave={() => setHot(null)}>
        <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" aria-hidden="true">
          {ticks.map((t) => <line key={t} x1="0" x2={W} y1={yf(t) * H} y2={yf(t) * H} className="lc-grid" vectorEffect="non-scaling-stroke" />)}
          <path d={area} className="lc-area" />
          <polyline points={line.join(' ')} className="lc-line" vectorEffect="non-scaling-stroke" />
        </svg>
        {h && hot != null && (
          <>
            <span className="lc-cross" style={{ left: `${xf(hot) * 100}%` }} />
            <span className="lc-dot" style={{ left: `${xf(hot) * 100}%`, top: `${yf(h.value) * 100}%` }} />
            <span className={'lc-tip' + (xf(hot) > 0.7 ? ' lc-tip-left' : '')} style={{ left: `${xf(hot) * 100}%` }}>
              <strong>{h.tip ?? fmt(h.value)}</strong><small>{h.label}</small>
            </span>
          </>
        )}
        {points.length > 0 && (() => { const last = points.length - 1; return <span className="lc-dot lc-dot-last" style={{ left: `${xf(last) * 100}%`, top: `${yf(points[last].value) * 100}%` }} /> })()}
      </div>
      <div className="lc-x">
        <span>{points[0].label}</span>
        <span>{points[points.length - 1].label}</span>
      </div>
    </div>
  )
}

function niceMax(v: number) {
  if (v <= 0) return 1
  const p = Math.pow(10, Math.floor(Math.log10(v)))
  const n = v / p
  return (n <= 1 ? 1 : n <= 2 ? 2 : n <= 5 ? 5 : 10) * p
}

/** Short day label such as "9 Dec". */
export const dayLabel = (iso: string) => new Date(iso + 'T00:00:00').toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })
/** Short month label such as "Dec". */
export const monLabel = (iso: string) => new Date(iso.slice(0, 7) + '-01T00:00:00').toLocaleDateString('en-GB', { month: 'short' })
/** Compact rupees for chart labels: Rs 1.2M, Rs 450k. */
export function rsShort(n: number) {
  const a = Math.abs(n)
  if (a >= 1e7) return `Rs ${(n / 1e7).toFixed(1).replace(/\.0$/, '')} cr`
  if (a >= 1e5) return `Rs ${(n / 1e5).toFixed(1).replace(/\.0$/, '')} lac`
  if (a >= 1e3) return `Rs ${Math.round(n / 1e3)}k`
  return `Rs ${Math.round(n)}`
}

/** The last n calendar days as local ISO dates, oldest first. */
export function lastDays(n: number): string[] {
  const out: string[] = []
  for (let i = n - 1; i >= 0; i--) {
    const d = new Date(); d.setHours(0, 0, 0, 0); d.setDate(d.getDate() - i)
    out.push(`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`)
  }
  return out
}

/** The last n months as ISO first-of-month dates, oldest first. */
export function lastMonths(n: number): string[] {
  const out: string[] = []
  for (let i = n - 1; i >= 0; i--) {
    const d = new Date(); d.setDate(1); d.setMonth(d.getMonth() - i)
    out.push(`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-01`)
  }
  return out
}

/** Colours for donut slices: Bhulan teal and sand first, then easy-to-tell-apart partners. */
export const DONUT_COLORS = ['#047567', '#d4a64a', '#2f80b7', '#e07a5f', '#7a5ea8', '#5fb894', '#13314b', '#c2577a']

/** A donut (ring) chart with the total in the middle and a legend. Hover or tap a slice or legend row. */
export function Donut({ rows, fmt = String, center, label }: { rows: Point[]; fmt?: (n: number) => string; center?: string; label: string }) {
  const [hot, setHot] = useState<number | null>(null)
  const list = rows.filter((r) => r.value > 0)
  const total = list.reduce((s, r) => s + r.value, 0)
  if (!total) return <p className="muted">{tr('No data yet')}</p>
  const gap = list.length > 1 ? 0.8 : 0
  let at = 0
  const segs = list.map((r, i) => {
    const pct = (r.value / total) * 100
    const s = { r, i, pct, start: at, len: Math.max(0.01, pct - gap), color: DONUT_COLORS[i % DONUT_COLORS.length] }
    at += pct
    return s
  })
  const h = hot != null ? segs[hot] : null
  return (
    <div className="donut-wrap" onPointerLeave={() => setHot(null)}>
      <div className="donut" role="img" aria-label={`${tr(label)}: ${list.map((r) => `${r.label} ${fmt(r.value)}`).join(', ')}`}>
        <svg viewBox="0 0 42 42">
          <circle cx="21" cy="21" r="15.915" fill="none" stroke="var(--line)" strokeWidth="6" />
          {segs.map((s) => (
            <circle key={s.r.key ?? s.r.label} cx="21" cy="21" r="15.915" fill="none" stroke={s.color}
              strokeWidth={hot === s.i ? 7.4 : 6} strokeDasharray={`${s.len} ${100 - s.len}`} strokeDashoffset={25 - s.start}
              className="donut-seg" style={{ opacity: hot == null || hot === s.i ? 1 : 0.35 }}
              onPointerEnter={() => setHot(s.i)} onPointerDown={() => setHot(s.i)} />
          ))}
        </svg>
        <div className="donut-mid">
          <strong>{h ? fmt(h.r.value) : center ?? fmt(total)}</strong>
          <span>{h ? `${h.r.label} · ${Math.round(h.pct)}%` : tr('Total')}</span>
        </div>
      </div>
      <ul className="donut-legend">
        {segs.map((s) => (
          <li key={s.r.key ?? s.r.label} className={hot === s.i ? 'hot' : ''} onPointerEnter={() => setHot(s.i)} onPointerDown={() => setHot(s.i)} title={s.r.tip}>
            <i style={{ background: s.color }} /><span className="dl-label">{s.r.label}</span><span className="dl-num">{fmt(s.r.value)}</span><span className="dl-pct">{Math.round(s.pct)}%</span>
          </li>
        ))}
      </ul>
    </div>
  )
}
