import { useCallback, useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import jsQR from 'jsqr'
import { errMsg } from '../lib/format'
import { parseStudentQr } from '../lib/qr'
import { useCompany } from '../lib/session'
import { useLoad } from '../lib/useLoad'
import { Alert, PageHead, Spinner } from '../components/ui'
import { Photo } from '../components/PhotoInput'
import { className, loadCore, t, todayIso, type Attendance, type Student } from './data'

type Hit = { s: Student; at: string; again: boolean }

export default function ScanAttendance() {
  const { company } = useCompany()
  const cid = company.id
  const today = todayIso()
  const { data, error, loading } = useLoad(async () => {
    const [core, att] = await Promise.all([loadCore(cid), t.list<Attendance>('student_attendance', cid, { eq: { date: today } })])
    return { ...core, att }
  }, [cid, today])
  const [hits, setHits] = useState<Hit[]>([])
  const [msg, setMsg] = useState<{ kind: 'ok' | 'error' | 'info'; text: string } | null>(null)
  const [camOn, setCamOn] = useState(false)
  const [camErr, setCamErr] = useState('')
  const [code, setCode] = useState('')
  const video = useRef<HTMLVideoElement>(null)
  const canvas = useRef<HTMLCanvasElement>(null)
  const stream = useRef<MediaStream | null>(null)
  const last = useRef<{ text: string; at: number }>({ text: '', at: 0 })
  const marked = useRef(new Set<string>())

  useEffect(() => {
    if (data) data.att.filter((a) => a.status !== 'absent').forEach((a) => marked.current.add(a.student_id))
  }, [data])

  const handle = useCallback(async (text: string) => {
    if (!data) return
    const now = Date.now()
    if (text === last.current.text && now - last.current.at < 3000) return
    last.current = { text, at: now }
    const key = parseStudentQr(text)
    const s = data.students.find((x) => x.id === key || x.admission_no?.toLowerCase() === key.toLowerCase())
    if (!s) { setMsg({ kind: 'error', text: `No student found for “${key}”.` }); return }
    const again = marked.current.has(s.id)
    try {
      if (!again) {
        await t.upsert('student_attendance', cid, [{ student_id: s.id, date: today, status: 'present' }], ['student_id', 'date'])
        marked.current.add(s.id)
      }
      setHits((h) => [{ s, at: new Date().toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' }), again }, ...h].slice(0, 50))
      setMsg({ kind: again ? 'info' : 'ok', text: again ? `${s.full_name} was already marked present today.` : `${s.full_name} marked present.` })
      try { navigator.vibrate?.(80) } catch { /* not supported */ }
    } catch (e) { setMsg({ kind: 'error', text: errMsg(e) }) }
  }, [data, cid, today])

  // Live camera scanning
  useEffect(() => {
    if (!camOn) return
    let raf = 0, alive = true
    ;(async () => {
      try {
        const st = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' } })
        stream.current = st
        if (!video.current) return
        video.current.srcObject = st
        await video.current.play()
        const tick = () => {
          if (!alive) return
          const v = video.current, c = canvas.current
          if (v && c && v.readyState === v.HAVE_ENOUGH_DATA) {
            c.width = v.videoWidth; c.height = v.videoHeight
            const ctx = c.getContext('2d', { willReadFrequently: true })!
            ctx.drawImage(v, 0, 0)
            const img = ctx.getImageData(0, 0, c.width, c.height)
            const r = jsQR(img.data, img.width, img.height, { inversionAttempts: 'dontInvert' })
            if (r?.data) handle(r.data)
          }
          raf = requestAnimationFrame(tick)
        }
        tick()
      } catch {
        setCamErr('The camera could not be opened here. Use “Scan from a photo” below, or allow camera access in your browser.')
        setCamOn(false)
      }
    })()
    return () => { alive = false; cancelAnimationFrame(raf); stream.current?.getTracks().forEach((tr) => tr.stop()) }
  }, [camOn, handle])

  async function fromPhoto(f?: File) {
    if (!f) return
    const url = URL.createObjectURL(f)
    const img = new Image()
    img.onload = () => {
      const c = document.createElement('canvas')
      const k = Math.min(1, 1200 / Math.max(img.width, img.height))
      c.width = img.width * k; c.height = img.height * k
      const ctx = c.getContext('2d')!
      ctx.drawImage(img, 0, 0, c.width, c.height)
      const d = ctx.getImageData(0, 0, c.width, c.height)
      const r = jsQR(d.data, d.width, d.height)
      URL.revokeObjectURL(url)
      if (r?.data) { last.current = { text: '', at: 0 }; handle(r.data) } else setMsg({ kind: 'error', text: 'No QR code found in that photo. Hold the card flat and closer.' })
    }
    img.src = url
  }

  if (loading) return <Spinner />
  if (error) return <Alert>{error}</Alert>
  const active = data!.students.filter((s) => s.status === 'active')
  const present = active.filter((s) => marked.current.has(s.id)).length

  return (
    <>
      <div className="crumbs"><Link to="/attendance">Attendance</Link> / Scan cards</div>
      <PageHead title="Scan student cards" sub={<>Today · <strong>{present}</strong> of {active.length} present so far</>} />
      {msg && <Alert kind={msg.kind}>{msg.text}</Alert>}
      <div className="grid-2">
        <section className="card stack">
          <div className={'scanner' + (camOn ? ' on' : '')}>
            <video ref={video} playsInline muted />
            <canvas ref={canvas} hidden />
            {!camOn && <div className="scanner-idle">Point the camera at the QR code on the student card</div>}
            {camOn && <div className="scanner-frame" />}
          </div>
          {camErr && <Alert kind="info">{camErr}</Alert>}
          <div className="row-actions">
            <label className="btn btn-ghost">
              Scan from a photo
              <input type="file" accept="image/*" capture="environment" hidden onChange={(e) => { fromPhoto(e.target.files?.[0]); e.target.value = '' }} />
            </label>
            <button className="btn btn-primary" onClick={() => { setCamErr(''); setCamOn((x) => !x) }}>{camOn ? 'Stop camera' : 'Start camera'}</button>
          </div>
          <form className="inline-form two" onSubmit={(e) => { e.preventDefault(); last.current = { text: '', at: 0 }; handle(code); setCode('') }}>
            <input placeholder="Or type admission no, e.g. BFS-1004" value={code} onChange={(e) => setCode(e.target.value)} />
            <button className="btn btn-sm btn-ghost">Mark present</button>
          </form>
          <p className="muted small">Anyone not scanned stays unmarked. Mark them absent from the class register.</p>
        </section>
        <section className="card">
          <h2>Scanned now</h2>
          {hits.length === 0 ? <p className="muted">Scanned students appear here.</p> : (
            <ul className="scan-list">
              {hits.map((h, i) => (
                <li key={i} className={h.again ? 'again' : ''}>
                  <Photo src={h.s.photo} name={h.s.full_name} />
                  <div><strong>{h.s.full_name}</strong><span className="muted small">{className(data!.classes.find((c) => c.id === h.s.class_id))} · {h.s.admission_no}</span></div>
                  <span className={'badge ' + (h.again ? 'badge-grey' : 'badge-green')}>{h.again ? 'Already in' : 'Present'} {h.at}</span>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </>
  )
}
