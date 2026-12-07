/** Pakistani CNIC helpers. Format: 12345-1234567-1 (13 digits). */

export function formatCnic(raw: string): string {
  const d = raw.replace(/\D/g, '').slice(0, 13)
  if (d.length <= 5) return d
  if (d.length <= 12) return `${d.slice(0, 5)}-${d.slice(5)}`
  return `${d.slice(0, 5)}-${d.slice(5, 12)}-${d.slice(12)}`
}

export function isValidCnic(v: string): boolean {
  return /^\d{5}-\d{7}-\d$/.test(v)
}

export type ExpiryLevel = 'expired' | 'urgent' | 'soon' | 'ok' | 'missing'

export interface ExpiryInfo {
  level: ExpiryLevel
  days: number | null
  label: string
}

const DAY = 86_400_000

export function daysUntil(dateIso: string, today = new Date()): number {
  const t = Date.UTC(today.getFullYear(), today.getMonth(), today.getDate())
  const [y, m, d] = dateIso.slice(0, 10).split('-').map(Number)
  return Math.round((Date.UTC(y, m - 1, d) - t) / DAY)
}

/** expired: past; urgent: within 30 days; soon: within 90 days. */
export function cnicExpiry(expiry?: string | null, today = new Date()): ExpiryInfo {
  if (!expiry) return { level: 'missing', days: null, label: 'No expiry date' }
  const days = daysUntil(expiry, today)
  if (days < 0) return { level: 'expired', days, label: `Expired ${-days} day${days === -1 ? '' : 's'} ago` }
  if (days === 0) return { level: 'urgent', days, label: 'Expires today' }
  if (days <= 30) return { level: 'urgent', days, label: `Expires in ${days} day${days === 1 ? '' : 's'}` }
  if (days <= 90) return { level: 'soon', days, label: `Expires in ${days} days` }
  return { level: 'ok', days, label: 'Valid' }
}
