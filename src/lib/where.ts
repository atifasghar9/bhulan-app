// Approximate location (city/country from the internet connection, via our own
// Cloudflare Worker at /api/where) and a short device name. Looked up once per
// browser session; never blocks the app.
export interface Where { city: string | null; country: string | null; device: string }

const KEY = 'bhulan-where'
let pending: Promise<Where> | null = null

export function deviceName(ua = navigator.userAgent): string {
  const app = (window as unknown as { Capacitor?: unknown }).Capacitor ? ' (app)' : ''
  const os = /Android/i.test(ua) ? 'Android' : /iPhone|iPad|iPod/i.test(ua) ? 'iPhone' : /Windows/i.test(ua) ? 'Windows PC'
    : /Macintosh|Mac OS X/i.test(ua) ? 'Mac' : /Linux/i.test(ua) ? 'Linux PC' : 'Other'
  const br = app ? '' : /Edg\//.test(ua) ? ', Edge' : /Chrome\//.test(ua) ? ', Chrome' : /Firefox\//.test(ua) ? ', Firefox' : /Safari\//.test(ua) ? ', Safari' : ''
  return os + br + app
}

const COUNTRIES: Record<string, string> = { PK: 'Pakistan', AE: 'UAE', SA: 'Saudi Arabia', GB: 'UK', US: 'USA', IN: 'India', QA: 'Qatar', OM: 'Oman', KW: 'Kuwait', BH: 'Bahrain' }

export function whereAmI(): Promise<Where> {
  if (pending) return pending
  pending = (async () => {
    try { const c = sessionStorage.getItem(KEY); if (c) return JSON.parse(c) as Where } catch { /* ignore */ }
    const w: Where = { city: null, country: null, device: deviceName() }
    try {
      const r = await fetch('/api/where', { cache: 'no-store' })
      if (r.ok && (r.headers.get('content-type') ?? '').includes('json')) {
        const j = (await r.json()) as { city?: string | null; country?: string | null }
        w.city = j.city ?? null
        w.country = j.country ? COUNTRIES[j.country] ?? j.country : null
      }
    } catch { /* offline or not on Cloudflare (local/demo) */ }
    try { sessionStorage.setItem(KEY, JSON.stringify(w)) } catch { /* ignore */ }
    return w
  })()
  return pending
}
