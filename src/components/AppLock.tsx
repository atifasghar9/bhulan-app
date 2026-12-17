import { useCallback, useEffect, useRef, useState } from 'react'
import { tr } from '../i18n'
import { CompanyMark, PoweredBy } from './Layout'

/** Fingerprint / face lock for the Android app. Uses the NativeBiometric plugin inside the APK; does nothing on the website. */

type Cap = {
  isNativePlatform?: () => boolean
  isPluginAvailable?: (name: string) => boolean
  nativePromise?: (plugin: string, method: string, opts?: object) => Promise<unknown>
}
const cap = () => (window as unknown as { Capacitor?: Cap }).Capacitor
const KEY = 'bhulan-applock'
const AWAY_MS = 60_000 // lock again after a minute in the background

export function lockSupported() {
  const c = cap()
  return !!(c?.isNativePlatform?.() && c.isPluginAvailable?.('NativeBiometric') && c.nativePromise)
}
export function lockEnabled() { return lockSupported() && localStorage.getItem(KEY) !== 'off' }
export function setLockEnabled(on: boolean) { localStorage.setItem(KEY, on ? 'on' : 'off') }

async function deviceCanLock() {
  try {
    const r = await cap()!.nativePromise!('NativeBiometric', 'isAvailable', { useFallback: true }) as { isAvailable?: boolean }
    return !!r?.isAvailable
  } catch { return false }
}

export default function AppLock({ company }: { company: { name: string; logo?: string | null } }) {
  const [locked, setLocked] = useState(lockEnabled)
  const [msg, setMsg] = useState('')
  const busy = useRef(false)
  const away = useRef(0)

  const unlock = useCallback(async () => {
    if (busy.current) return
    busy.current = true; setMsg('')
    try {
      // Fingerprint, face, or the phone's own PIN / pattern, so nobody is ever locked out.
      await cap()!.nativePromise!('NativeBiometric', 'verifyIdentity', {
        title: tr('Unlock'), subtitle: company.name, reason: tr('Unlock'),
        allowedBiometryTypes: [3, 4, 5, 7], maxAttempts: 5,
      })
      setLocked(false)
    } catch {
      setMsg(tr('Not unlocked. Try again.'))
    } finally { busy.current = false }
  }, [company.name])

  // First open: if the phone has no fingerprint, face or screen lock, don't lock the app.
  useEffect(() => {
    if (!locked) return
    void deviceCanLock().then((ok) => { if (ok) void unlock(); else setLocked(false) })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  useEffect(() => {
    if (!lockSupported()) return
    const onVis = () => {
      if (document.visibilityState === 'hidden') { away.current = Date.now(); return }
      if (lockEnabled() && away.current && Date.now() - away.current > AWAY_MS) { setLocked(true); void unlock() }
    }
    document.addEventListener('visibilitychange', onVis)
    return () => document.removeEventListener('visibilitychange', onVis)
  }, [unlock])

  if (!locked) return null
  return (
    <div className="app-lock" role="dialog" aria-modal="true" aria-label={tr('App locked')}>
      <div className="app-lock-box">
        <CompanyMark company={company} />
        <strong className="app-lock-name">{company.name}</strong>
        <span className="app-lock-sub">{tr('App locked')}</span>
        <button className="btn btn-primary app-lock-btn" onClick={() => void unlock()}>
          <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" aria-hidden><path d="M12 11v3M8.5 8.5A5 5 0 0 1 17 12v2a12 12 0 0 1-1 5M7 12a5 5 0 0 1 .5-2.2M7 15a14 14 0 0 0 .8 4M10 21a17 17 0 0 1-1-6v-3a3 3 0 0 1 6 0v1M5 7a9 9 0 0 1 14 0M3.5 12.5A9 9 0 0 1 4 9" /></svg>
          {tr('Unlock')}
        </button>
        {msg && <span className="app-lock-msg">{msg}</span>}
      </div>
      <PoweredBy />
    </div>
  )
}
