import { UR } from './i18n.ur'

export type Lang = 'en' | 'ur'
const KEY = 'bhulan-lang'

export const lang: Lang = (() => { try { return localStorage.getItem(KEY) === 'ur' ? 'ur' : 'en' } catch { return 'en' } })()

/** Translate an English UI string. Unknown strings stay in English. */
export function tr(s: string): string {
  if (lang !== 'ur' || !s) return s
  return UR[s] ?? s
}

export function setLang(l: Lang) {
  try { localStorage.setItem(KEY, l) } catch { /* ignore */ }
  location.reload()
}

export function applyLang() {
  document.documentElement.lang = lang
  document.documentElement.dir = lang === 'ur' ? 'rtl' : 'ltr'
}
