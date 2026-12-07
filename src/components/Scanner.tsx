import { useEffect, useRef, useState } from 'react'
import jsQR from 'jsqr'
import { tr } from '../i18n'

type Detector = { detect: (s: CanvasImageSource) => Promise<{ rawValue: string }[]> }
function makeDetector(): Detector | null {
  const BD = (window as unknown as { BarcodeDetector?: new (o: { formats: string[] }) => Detector }).BarcodeDetector
  try { return BD ? new BD({ formats: ['ean_13', 'ean_8', 'upc_a', 'upc_e', 'code_128', 'code_39', 'qr_code'] }) : null } catch { return null }
}

/** Camera scanner for barcodes and QR codes. Uses the phone's built-in barcode reader where
 *  available (Chrome on Android), otherwise reads QR codes. A USB/Bluetooth scanner can type into any box instead. */
export default function Scanner({ onCode, onClose }: { onCode: (code: string) => void; onClose: () => void }) {
  const video = useRef<HTMLVideoElement>(null)
  const canvas = useRef<HTMLCanvasElement>(null)
  const [err, setErr] = useState('')
  const last = useRef({ code: '', at: 0 })
  useEffect(() => {
    let alive = true, raf = 0, stream: MediaStream | null = null
    const det = makeDetector()
    const hit = (code: string) => {
      const now = Date.now()
      if (code === last.current.code && now - last.current.at < 2500) return
      last.current = { code, at: now }
      navigator.vibrate?.(60)
      onCode(code.trim())
    }
    ;(async () => {
      try {
        stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' } })
        if (!video.current) return
        video.current.srcObject = stream
        await video.current.play()
        const tick = async () => {
          if (!alive) return
          const v = video.current, c = canvas.current
          if (v && c && v.readyState === v.HAVE_ENOUGH_DATA) {
            if (det) {
              try { const r = await det.detect(v); if (r[0]?.rawValue) hit(r[0].rawValue) } catch { /* keep trying */ }
            } else {
              c.width = v.videoWidth; c.height = v.videoHeight
              const ctx = c.getContext('2d', { willReadFrequently: true })!
              ctx.drawImage(v, 0, 0)
              const img = ctx.getImageData(0, 0, c.width, c.height)
              const r = jsQR(img.data, img.width, img.height, { inversionAttempts: 'dontInvert' })
              if (r?.data) hit(r.data)
            }
          }
          raf = requestAnimationFrame(tick)
        }
        tick()
      } catch {
        setErr(tr('The camera could not be opened here. Type the code instead, or allow camera access.'))
      }
    })()
    return () => { alive = false; cancelAnimationFrame(raf); stream?.getTracks().forEach((t) => t.stop()) }
  }, [onCode])
  return (
    <div className="scan-sheet" onClick={onClose}>
      <div className="scan-panel" onClick={(e) => e.stopPropagation()}>
        {err ? <p className="alert alert-error">{err}</p> : <div className="scan-view"><video ref={video} playsInline muted /><span className="scan-line" /></div>}
        <canvas ref={canvas} hidden />
        <button className="btn btn-ghost btn-block" onClick={onClose}>{tr('Close')}</button>
      </div>
    </div>
  )
}
