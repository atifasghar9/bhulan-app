import { useState } from 'react'
import { api, type CheckResult } from '../lib/api'
import { errMsg } from '../lib/format'
import { useCompany } from '../lib/session'
import { Alert, PageHead } from '../components/ui'

function getPosition(): Promise<GeolocationPosition> {
  return new Promise((resolve, reject) => {
    if (!navigator.geolocation) { reject(new Error('This phone or browser cannot share its location.')); return }
    navigator.geolocation.getCurrentPosition(resolve, (e) => reject(new Error(
      e.code === 1 ? 'Location permission was refused. Allow location for this site in your browser settings, then try again.'
        : 'Could not get your location. Turn on GPS / location and try again outdoors or near a window.')),
    { enableHighAccuracy: true, timeout: 15000, maximumAge: 0 })
  })
}

const time = (iso?: string | null) => (iso ? new Date(iso).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' }) : '-')

export default function CheckIn() {
  const { company } = useCompany()
  const [busy, setBusy] = useState<'in' | 'out' | null>(null)
  const [res, setRes] = useState<CheckResult | null>(null)
  const [err, setErr] = useState('')
  const [canSimulate, setCanSimulate] = useState(false)
  const now = new Date()

  async function go(action: 'in' | 'out', simulate = false) {
    setBusy(action); setErr('')
    try {
      let lat: number, lng: number, acc = 0
      if (simulate) { lat = company.geo_lat! + 0.0003; lng = company.geo_lng! + 0.0002 } else {
        const p = await getPosition()
        lat = p.coords.latitude; lng = p.coords.longitude; acc = p.coords.accuracy
      }
      if (acc > 200) throw new Error(`Your location is not accurate enough right now (±${Math.round(acc)} m). Turn on GPS and try again.`)
      setRes(await api.staffCheck(company.id, lat, lng, action))
    } catch (e) {
      setErr(errMsg(e))
      if (api.mode === 'demo' && company.geo_lat != null) setCanSimulate(true)
    }
    setBusy(null)
  }

  return (
    <>
      <PageHead title="Check in" sub={`${company.name} · ${now.toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' })}`} />
      <section className="card checkin">
        <div className="checkin-clock">{now.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })}</div>
        {company.geo_lat == null ? (
          <Alert kind="info">Your admin needs to set the workplace location first (Company profile → Workplace location).</Alert>
        ) : (
          <>
            <p className="muted">Your phone’s location is checked when you tap. It only works within <strong>{company.geo_radius_m ?? 150} m</strong> of the {/school/i.test(company.industry ?? '') ? 'school' : 'workplace'}.</p>
            <div className="checkin-btns">
              <button className="btn btn-primary btn-xl" onClick={() => go('in')} disabled={!!busy}>{busy === 'in' ? 'Finding you…' : 'Check in'}</button>
              <button className="btn btn-ghost btn-xl" onClick={() => go('out')} disabled={!!busy}>{busy === 'out' ? 'Finding you…' : 'Check out'}</button>
            </div>
          </>
        )}
        {err && <Alert>{err}</Alert>}
        {canSimulate && (
          <Alert kind="info">
            Demo only: this preview page can’t read your location. <button className="link-btn" onClick={() => go(busy ?? (res?.check_in ? 'out' : 'in'), true)}>Pretend I’m at the school</button>
          </Alert>
        )}
        {res && (
          <div className="checkin-ok">
            <strong>{res.check_out ? 'Checked out' : 'Checked in'}, {res.name}</strong>
            <span>In {time(res.check_in)} · Out {time(res.check_out)} · {res.distance} m from the {/school/i.test(company.industry ?? '') ? 'school' : 'workplace'}</span>
          </div>
        )}
      </section>
    </>
  )
}
