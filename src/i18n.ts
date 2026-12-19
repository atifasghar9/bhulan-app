import { UR as UR_MAIN } from './i18n.ur'
import { UR_ACTIVITY } from './i18n.ur.activity'
import { UR_CHARTS } from './i18n.ur.charts'
import { UR_EASY } from './i18n.ur.easy'
import { UR_TRAVEL } from './i18n.ur.travel'

const UR: Record<string, string> = { ...UR_ACTIVITY, ...UR_CHARTS, ...UR_TRAVEL, ...UR_MAIN, ...UR_EASY }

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

// Text such as "+ New lead" or "Next ›": translate the words, keep the symbols around them.
const EDGE = /^([\s+\-–•·›‹:*]*)(.*?)([\s+\-–•·›‹:*?]*)$/s
function trText(s: string): string | null {
  const k = s.trim()
  if (UR[k]) return s.replace(k, UR[k])
  const m = EDGE.exec(s)
  if (!m || !m[2]) return null
  const hit = UR[m[2]] ?? trParts(m[2])
  return hit ? m[1] + hit + m[3] : null
}

// Labels joined from pieces, such as "Sale: Accessories", "Bike · Cash drawer" or "Cash out (withdraw) (out)":
// translate each known piece and keep the rest (names, amounts) as they are.
const INOUT: Record<string, string> = { in: 'آئی', out: 'گئی' }
function trParts(s: string): string | null {
  const io = /^(.+) \((in|out)\)$/.exec(s)
  if (io) return (UR[io[1]] ?? trParts(io[1]) ?? io[1]) + ' (' + INOUT[io[2]] + ')'
  for (const sep of [' · ', ': ']) {
    if (!s.includes(sep)) continue
    const parts = s.split(sep)
    const out = parts.map((p) => UR[p.trim()] ?? trParts(p.trim()) ?? p)
    return out.some((p, i) => p !== parts[i]) ? out.join(sep) : null
  }
  return null
}

const SKIP = new Set(['SCRIPT', 'STYLE', 'TEXTAREA', 'INPUT', 'CODE', 'PRE'])
const ATTRS = ['placeholder', 'aria-label', 'title']

function walk(root: Node) {
  if (root.nodeType === Node.TEXT_NODE) {
    const p = root.parentElement
    if (!p || SKIP.has(p.tagName) || p.closest('[translate="no"]')) return
    const t = trText(root.nodeValue ?? '')
    if (t !== null && t !== root.nodeValue) root.nodeValue = t
    return
  }
  if (root.nodeType !== Node.ELEMENT_NODE) return
  const el = root as Element
  if (SKIP.has(el.tagName) && el.tagName !== 'INPUT' && el.tagName !== 'TEXTAREA') return
  for (const a of ATTRS) {
    const v = el.getAttribute(a)
    if (v) { const t = trText(v); if (t !== null && t !== v) el.setAttribute(a, t) }
  }
  if (el.closest('[translate="no"]')) return
  for (const c of Array.from(el.childNodes)) walk(c)
}

/** Sets the page direction and, in Urdu, translates every known English string on screen as React renders it. */
export function applyLang() {
  document.documentElement.lang = lang
  document.documentElement.dir = lang === 'ur' ? 'rtl' : 'ltr'
  if (lang !== 'ur') return
  const link = document.createElement('link')
  link.rel = 'stylesheet'
  link.href = 'https://fonts.googleapis.com/css2?family=Noto+Nastaliq+Urdu:wght@400;600;700&display=swap'
  document.head.appendChild(link)
  const start = () => {
    walk(document.body)
    new MutationObserver((list) => {
      for (const m of list) {
        if (m.type === 'characterData') walk(m.target)
        else if (m.type === 'attributes') walk(m.target)
        else m.addedNodes.forEach(walk)
      }
    }).observe(document.body, { childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: ATTRS })
  }
  if (document.body) start(); else document.addEventListener('DOMContentLoaded', start)
}

/** "Assalam o Alaikum, Kamran" in the current language. */
export function greet(fullName?: string | null): string {
  const first = fullName ? fullName.split(' ')[0] : ''
  if (lang === 'ur') return first ? `السلام علیکم، ${first}` : 'السلام علیکم'
  return first ? `Assalam o Alaikum, ${first}` : 'Assalam o Alaikum'
}
