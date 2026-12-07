import { useRef, useState } from 'react'
import { resizeImage } from '../lib/image'
import { initials } from '../lib/format'

/** Photo picker: take one with the phone camera or choose a file. */
export function PhotoInput({ value, name, onChange }: { value?: string | null; name?: string; onChange: (v: string | null) => void }) {
  const cam = useRef<HTMLInputElement>(null)
  const file = useRef<HTMLInputElement>(null)
  const [err, setErr] = useState('')
  const pick = async (f?: File) => {
    if (!f) return
    setErr('')
    try { onChange(await resizeImage(f)) } catch (e) { setErr(String((e as Error).message)) }
  }
  return (
    <div className="photo-input">
      {value ? <img src={value} alt="" className="photo lg" /> : <span className="photo lg empty">{initials(name)}</span>}
      <div className="stack-sm">
        <button type="button" className="btn btn-sm btn-ghost" onClick={() => cam.current?.click()}>Take photo</button>
        <button type="button" className="btn btn-sm btn-ghost" onClick={() => file.current?.click()}>Choose file</button>
        {value && <button type="button" className="btn btn-sm btn-danger-ghost" onClick={() => onChange(null)}>Remove</button>}
        {err && <span className="field-error">{err}</span>}
      </div>
      <input ref={cam} type="file" accept="image/*" capture="user" hidden onChange={(e) => pick(e.target.files?.[0])} />
      <input ref={file} type="file" accept="image/*" hidden onChange={(e) => pick(e.target.files?.[0])} />
    </div>
  )
}

export function Photo({ src, name, size = 'sm', className = '' }: { src?: string | null; name?: string | null; size?: 'sm' | 'md' | 'lg'; className?: string }) {
  return src ? <img src={src} alt="" className={`photo ${size} ${className}`} /> : <span className={`photo ${size} empty ${className}`}>{initials(name)}</span>
}
