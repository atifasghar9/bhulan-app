/** Small visual pieces for the shop's "Pearl" look: gradient icon squares, a sparkline and mini bars. */

const PATHS: Record<string, string> = {
  in: 'M12 4v11M7 10l5 5 5-5M5 20h14',
  out: 'M12 15V4M7 9l5-5 5 5M5 20h14',
  swap: 'M7 7h12l-3.5-3.5M17 17H5l3.5 3.5',
  send: 'M4 12l16-8-6 16-3-7z',
  receive: 'M20 12H6M11 7l-5 5 5 5M20 5v14',
  bill: 'M6 3h12v18l-3-2-3 2-3-2-3 2zM9 8h6M9 12h6',
  phone: 'M9.5 2.5h5a2.5 2.5 0 0 1 2.5 2.5v14a2.5 2.5 0 0 1-2.5 2.5h-5A2.5 2.5 0 0 1 7 19V5a2.5 2.5 0 0 1 2.5-2.5zM11 18.5h2',
  print: 'M7 9V3h10v6M4 9h16v8H4zM8 15h8v6H8z',
  hand: 'M3 13h4l3-2.5h5a1.5 1.5 0 0 1 0 3h-3M7 19l3-2h6l5-4.5',
  plus: 'M12 5v14M5 12h14',
  chart: 'M4 20V11M10 20V5M16 20v-6M21 20H3',
  user: 'M12 4a4 4 0 1 1 0 8 4 4 0 0 1 0-8zM4 20c1.5-4 4.5-5.5 8-5.5s6.5 1.5 8 5.5',
  hash: 'M5 9h14M5 15h14M10 4 8 20M16 4l-2 16',
  cal: 'M4 6h16v14H4zM4 10h16M8 3v4M16 3v4',
  note: 'M5 4h14v16H5zM8 9h8M8 13h8M8 17h5',
  gift: 'M4 10h16v10H4zM3 7h18v3H3zM12 7v13M12 7c-2-4-6-3-5 0M12 7c2-4 6-3 5 0',
  cart: 'M4 5h2l2 10h9l2-7H7.5M9.5 19.5h.01M16.5 19.5h.01',
}

export type Tone = 'ep' | 'jc' | 'pc' | 'acc' | 'exp' | 'loan'

/** A coloured gradient square with a white line icon (the "Ivory" icons). */
export function GIcon({ name, tone, size = 40 }: { name: keyof typeof PATHS | string; tone: Tone; size?: number }) {
  const s = Math.round(size * 0.5)
  return (
    <span className={'gi gi-' + tone} style={{ width: size, height: size, borderRadius: Math.round(size * 0.33) }} aria-hidden>
      <svg width={s} height={s} viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round"><path d={PATHS[name] ?? PATHS.plus} /></svg>
    </span>
  )
}

/** A smooth little line chart, white on the teal header. */
export function Sparkline({ values, width = 130, height = 64, label }: { values: number[]; width?: number; height?: number; label: string }) {
  if (values.length < 2) return null
  const mx = Math.max(1, ...values), top = 8, bot = height - 8
  const xs = values.map((_, i) => 8 + (i * (width - 16)) / (values.length - 1))
  const ys = values.map((v) => bot - (Math.max(0, v) / mx) * (bot - top))
  let d = `M${xs[0]},${ys[0]}`
  for (let i = 1; i < xs.length; i++) { const cx = (xs[i - 1] + xs[i]) / 2; d += ` C${cx},${ys[i - 1]} ${cx},${ys[i]} ${xs[i]},${ys[i]}` }
  const n = xs.length - 1
  return (
    <svg className="sparkline" width={width} height={height} viewBox={`0 0 ${width} ${height}`} role="img" aria-label={label}>
      <defs><linearGradient id="spk" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#fff" stopOpacity=".45" /><stop offset="1" stopColor="#fff" stopOpacity="0" /></linearGradient></defs>
      <path d={`${d} L${xs[n]},${bot} L${xs[0]},${bot} Z`} fill="url(#spk)" />
      <path d={d} fill="none" stroke="#fff" strokeWidth="2.5" strokeLinecap="round" />
      <circle cx={xs[n]} cy={ys[n]} r="5" fill="#0b7f6e" stroke="#fff" strokeWidth="3" />
    </svg>
  )
}

/** Seven small bars; the last (today) is solid. */
export function MiniBars({ values, color }: { values: number[]; color: string }) {
  const mx = Math.max(1, ...values)
  return (
    <div className="mini-bars" aria-hidden>
      {values.map((v, i) => <span key={i} style={{ height: Math.max(3, Math.round((v / mx) * 28)), background: color, opacity: i === values.length - 1 ? 1 : 0.28 }} />)}
    </div>
  )
}
