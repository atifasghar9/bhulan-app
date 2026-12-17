// Receipt photos: take one with the camera or pick a file; view it later from the list.
import { useRef, useState } from 'react'
import { api } from '../lib/api'
import { shrinkReceipt } from '../lib/image'
import { errMsg } from '../lib/format'
import { tr } from '../i18n'
import { Svg, Icon } from './icons'

/** Saves a receipt photo and returns its id, to store on the entry as receipt_id. */
export async function saveReceipt(companyId: string, data: string | null): Promise<string | null> {
  if (!data) return null
  const [r] = await api.t.insert<{ id: string }>('shop_receipts', companyId, [{ data }])
  return r.id
}

export function ReceiptInput({ value, onChange }: { value: string | null; onChange: (v: string | null) => void }) {
  const cam = useRef<HTMLInputElement>(null)
  const file = useRef<HTMLInputElement>(null)
  const [err, setErr] = useState('')
  const [busy, setBusy] = useState(false)
  const pick = async (f?: File) => {
    if (!f) return
    setErr(''); setBusy(true)
    try { onChange(await shrinkReceipt(f)) } catch (e) { setErr(errMsg(e)) }
    setBusy(false)
  }
  return (
    <div className="receipt-input">
      {value ? (
        <div className="receipt-thumb">
          <img src={value} alt={tr('Receipt')} />
          <button type="button" className="btn btn-sm btn-danger-ghost" onClick={() => onChange(null)}>{tr('Remove')}</button>
        </div>
      ) : (
        <div className="receipt-btns">
          <button type="button" className="btn btn-sm btn-ghost" disabled={busy} onClick={() => cam.current?.click()}><Svg d={Icon.camera} /> {tr('Camera')}</button>
          <button type="button" className="btn btn-sm btn-ghost" disabled={busy} onClick={() => file.current?.click()}><Svg d={Icon.clip} /> {tr('From file')}</button>
          <span className="field-hint">{busy ? tr('Reading photo…') : tr('Receipt or bill photo (optional)')}</span>
        </div>
      )}
      {err && <span className="field-error">{err}</span>}
      <input ref={cam} type="file" accept="image/*" capture="environment" hidden onChange={(e) => { void pick(e.target.files?.[0]); e.target.value = '' }} />
      <input ref={file} type="file" accept="image/*" hidden onChange={(e) => { void pick(e.target.files?.[0]); e.target.value = '' }} />
    </div>
  )
}

/** Small paper-clip button in a list; opens the photo full screen. */
export function ReceiptLink({ companyId, id }: { companyId: string; id?: string | null }) {
  const [src, setSrc] = useState<string | null>(null)
  const [open, setOpen] = useState(false)
  const [err, setErr] = useState('')
  if (!id) return null
  const show = async () => {
    setOpen(true); setErr('')
    if (src) return
    try {
      const [r] = await api.t.list<{ data: string }>('shop_receipts', companyId, { eq: { id } })
      if (r) setSrc(r.data); else setErr(tr('Receipt not found.'))
    } catch (e) { setErr(errMsg(e)) }
  }
  return (
    <>
      <button type="button" className="receipt-chip" onClick={show} title={tr('Receipt')}><Svg d={Icon.clip} /> {tr('Receipt')}</button>
      {open && (
        <div className="lightbox" onClick={() => setOpen(false)}>
          <div className="lightbox-box" onClick={(e) => e.stopPropagation()}>
            <div className="lightbox-head"><strong>{tr('Receipt')}</strong><button className="btn btn-sm btn-ghost" onClick={() => setOpen(false)}>{tr('Close')}</button></div>
            {err ? <p className="field-error">{err}</p> : src ? <img src={src} alt={tr('Receipt')} /> : <div className="spinner" />}
            {src && <a className="btn btn-sm btn-ghost" href={src} download="receipt.jpg">{tr('Download')}</a>}
          </div>
        </div>
      )}
    </>
  )
}
