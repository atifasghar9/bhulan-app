// "From SMS" panel on the Easypaisa & JazzCash page. On the Android app it reads
// JazzCash / Easypaisa messages from the phone (after the user allows it); on any
// device the user can paste a message. Every message becomes a draft that the user
// confirms before it is saved. A TID that is already saved is never saved again.
import { useCallback, useEffect, useState } from 'react'
import { errMsg, pkr } from '../lib/format'
import { useCompany } from '../lib/session'
import { Alert, Badge } from '../components/ui'
import { tr } from '../i18n'
import { AGENT_KINDS, agentDeltas, cashWallet, localIso, t, todayIso, type ShopData, type TxnKind } from './data'
import { SMS_CHOICES, SMS_LABEL, SMS_SENDERS, parseSms, type SmsDraft } from './sms'

interface Msg { id: string; body: string; date: string; draft: SmsDraft | null }

type Cap = { isNativePlatform?: () => boolean; nativePromise?: (p: string, m: string, o?: unknown) => Promise<unknown> }
const cap = () => (window as unknown as { Capacitor?: Cap }).Capacitor
const isApp = () => !!cap()?.isNativePlatform?.() && !!cap()?.nativePromise

/** Date written in the SMS (16/12/2026 or 16-12-2026), else today. */
function smsDate(body: string) {
  const m = body.match(/(\d{2})[/-](\d{2})[/-](\d{4})/)
  return m ? `${m[3]}-${m[2]}-${m[1]}` : todayIso()
}
/** Pasted text can hold several messages: split where a new one starts. */
function splitPasted(text: string) {
  return text.split(/(?=Rs\.?\s*[\d,]+(?:\.\d+)?\s+(?:sent|received))|(?=Dear Merchant)|(?=Mobile (?:Load|Bundle))/i).map((s) => s.trim()).filter(Boolean)
}

export default function SmsInbox({ d, onDone }: { d: ShopData; onDone: () => void }) {
  const { company } = useCompany()
  const KEY = `bhulan-sms-done:${company.id}`
  const [done, setDone] = useState<string[]>(() => { try { return JSON.parse(localStorage.getItem(KEY) ?? '[]') } catch { return [] } })
  const [msgs, setMsgs] = useState<Msg[]>([])
  const [paste, setPaste] = useState('')
  const [msg, setMsg] = useState('')
  const [busy, setBusy] = useState(false)
  const app = isApp()
  // 'auto' = this phone's app can read SMS itself; 'share' = SMS are shared into the app or pasted.
  const [mode, setMode] = useState<'auto' | 'share'>(app ? 'auto' : 'share')
  const markDone = (id: string) => setDone((x) => { const n = [...x.slice(-500), id]; try { localStorage.setItem(KEY, JSON.stringify(n)) } catch { /* full */ } return n })

  const readPhone = useCallback(async () => {
    if (!isApp()) return
    setBusy(true); setMsg('')
    try {
      const r = await cap()!.nativePromise!('SmsReader', 'inbox', { since: Date.now() - 3 * 86400_000, senders: SMS_SENDERS, limit: 150 }) as { messages: { id: string; body: string; date: number }[] }
      setMsgs((r.messages ?? []).map((m) => ({ id: 'sms-' + m.id, body: m.body, date: localIso(new Date(m.date)), draft: parseSms(m.body) })))
    } catch (e) {
      const t = errMsg(e)
      if (/not implemented|not available|unimplemented/i.test(t)) { setMode('share'); setBusy(false); return }
      setMsg(/denied|permission/i.test(t) ? tr('SMS permission was not given. Allow it in phone Settings > Apps > Bhulan ERP > Permissions > SMS.') : t)
    }
    setBusy(false)
  }, [])
  useEffect(() => { void readPhone() }, [readPhone])

  // An SMS shared into the app (long-press > Share > Bhulan ERP) arrives here.
  const addTexts = useCallback((text: string) => {
    const parts = splitPasted(text)
    if (parts.length) setMsgs((m) => [...parts.map((body, i) => ({ id: `share-${Date.now()}-${i}`, body, date: smsDate(body), draft: parseSms(body) })), ...m])
  }, [])
  useEffect(() => {
    if (!isApp()) return
    const take = async () => {
      try { const r = await cap()!.nativePromise!('ShareIn', 'take') as { text?: string | null }; if (r?.text) addTexts(r.text) } catch { /* older app */ }
    }
    void take()
    window.addEventListener('bhulanShare', take)
    return () => window.removeEventListener('bhulanShare', take)
  }, [addTexts])

  const addPasted = () => { addTexts(paste); setPaste('') }

  const saved = (tid: string) => d.txns.some((x) => x.tid === tid)
  const open = msgs.filter((m) => !done.includes(m.id) && !(m.draft && saved(m.draft.tid)))
  const already = msgs.filter((m) => m.draft && saved(m.draft.tid)).length

  return (
    <section className="card sms-card">
      <div className="card-head">
        <h2>{tr('From SMS')}</h2>
        {mode === 'auto' ? <button type="button" className="btn btn-sm btn-ghost" disabled={busy} onClick={readPhone}>{busy ? tr('Reading…') : tr('Check SMS now')}</button> : <Badge>{tr('Paste')}</Badge>}
      </div>
      {msg && <Alert>{msg}</Alert>}
      <p className="muted small">{mode === 'auto'
        ? tr('JazzCash messages from the last 3 days. Check each one and press Save. A TID that is already saved is skipped.')
        : app ? tr('In Messages, long-press a JazzCash SMS, tap Share, then Bhulan ERP. It shows up here to confirm. Or paste it below.')
          : tr('Copy a JazzCash SMS on the phone and paste it here. In the Android app you can share it straight from Messages.')}</p>
      {mode === 'share' && (
        <div className="stack-sm">
          <textarea rows={3} value={paste} onChange={(e) => setPaste(e.target.value)} placeholder={tr('Paste one or more SMS here')} />
          <button type="button" className="btn btn-sm btn-ghost" disabled={!paste.trim()} onClick={addPasted}>{tr('Read SMS')}</button>
        </div>
      )}
      {open.length > 0 && <div className="sms-list">{open.map((m) => <Draft key={m.id} m={m} d={d} onSaved={() => { markDone(m.id); onDone() }} onSkip={() => markDone(m.id)} />)}</div>}
      {msgs.length > 0 && open.length === 0 && <p className="muted small">{tr('All caught up.')}{already ? ` ${already} ${tr('already saved.')}` : ''}</p>}
    </section>
  )
}

function Draft({ m, d, onSaved, onSkip }: { m: Msg; d: ShopData; onSaved: () => void; onSkip: () => void }) {
  const { company } = useCompany()
  const x = m.draft
  const choices = x ? SMS_CHOICES[x.type] : []
  const [choice, setChoice] = useState<TxnKind | 'other'>(choices[0]?.kind ?? 'other')
  const [fee, setFee] = useState<number | ''>('')
  const [commission, setCommission] = useState<number | ''>('')
  const [customer, setCustomer] = useState(x?.party ?? '')
  const [err, setErr] = useState('')
  const [busy, setBusy] = useState(false)
  if (!x) {
    return (
      <div className="sms-item unknown">
        <div className="sms-top"><Badge tone="amber">{tr('Not recognised')}</Badge><button type="button" className="btn btn-xs btn-ghost" onClick={onSkip}>{tr('Skip')}</button></div>
        <p className="sms-body">{m.body}</p>
        <p className="muted small">{tr('Enter it with the form instead. Send this kind of SMS to Bhulan so it can be read next time.')}</p>
      </div>
    )
  }
  const wallet = d.wallets.find((w) => w.active && w.type === x.provider)
  const cash = cashWallet(d)
  const agent = AGENT_KINDS.find((k) => k.value === choice)
  const incoming = x.type === 'raast_in' || x.type === 'till_in' || x.type === 'mdr_cashback'
  async function save() {
    setErr('')
    if (!wallet) { setErr(`${tr('Add a wallet of type')} ${x!.provider === 'jazzcash' ? 'JazzCash' : 'Easypaisa'} ${tr('on the Wallets page first.')}`); return }
    if (agent && agent.dir !== 'none' && !cash) { setErr(tr('Add a cash drawer wallet first (Wallets page).')); return }
    if (d.txns.some((t) => t.tid === x!.tid)) { setErr(`TID ${x!.tid} ${tr('is already recorded. It was not saved again.')}`); onSkip(); return }
    setBusy(true)
    try {
      const f = Number(fee) || 0
      // The provider's own fee (e.g. MDR on a Till payment) comes out of the wallet.
      const note = [SMS_LABEL[x!.type], x!.providerFee ? `${tr('provider fee')} ${pkr(x!.providerFee)}` : ''].filter(Boolean).join(' · ')
      let row: Record<string, unknown>
      if (choice === 'other') {
        const delta = (incoming ? x!.amount : -x!.amount) - x!.providerFee
        row = { kind: 'adjust', wallet_id: wallet.id, wallet_delta: delta, other_wallet_id: null, other_delta: 0, fee: 0, commission: 0 }
      } else if (agent && agent.dir !== 'none') {
        const eff = agentDeltas(choice, x!.amount, f)
        row = { kind: choice, wallet_id: wallet.id, wallet_delta: eff.wallet - x!.providerFee, other_wallet_id: cash!.id, other_delta: eff.cash, fee: f, commission: Number(commission) || 0 }
      } else {
        row = { kind: 'commission_payout', wallet_id: wallet.id, wallet_delta: x!.amount, other_wallet_id: null, other_delta: 0, fee: 0, commission: 0 }
      }
      await t.insert('shop_txns', company.id, [{ ...row, date: m.date, amount: x!.amount, tid: x!.tid, customer: customer.trim() || null, note, source: 'sms' }])
      onSaved()
    } catch (e) { setErr(/duplicate|unique/i.test(errMsg(e)) ? `TID ${x!.tid} ${tr('is already recorded. It was not saved again.')}` : errMsg(e)) }
    setBusy(false)
  }
  return (
    <div className="sms-item">
      <div className="sms-top">
        <span><Badge tone={incoming ? 'green' : 'amber'}>{tr(SMS_LABEL[x.type])}</Badge> <strong className="sms-amt">{pkr(x.amount)}</strong></span>
        <span className="muted small">{m.date.split('-').reverse().join('/')} · TID {x.tid}</span>
      </div>
      {x.providerFee > 0 && <p className="muted small">{tr('JazzCash fee')} {pkr(x.providerFee)} {tr('(refunded later as MDR cashback)')}</p>}
      <div className="form-grid tight">
        <label className="field span"><span className="field-label">{tr('What happened')}</span>
          <select value={choice} onChange={(e) => setChoice(e.target.value as TxnKind | 'other')}>{choices.map((c) => <option key={c.kind} value={c.kind}>{tr(c.label)}</option>)}</select>
        </label>
        {agent && agent.dir !== 'none' && <>
          <label className="field"><span className="field-label">{tr('Fee from customer')}</span><input type="number" min={0} step="0.01" value={fee} onChange={(e) => setFee(e.target.value === '' ? '' : Number(e.target.value))} placeholder="0" /></label>
          <label className="field"><span className="field-label">{tr('Commission')}</span><input type="number" min={0} step="0.01" value={commission} onChange={(e) => setCommission(e.target.value === '' ? '' : Number(e.target.value))} placeholder="0" /></label>
        </>}
        <label className="field span"><span className="field-label">{tr('Customer')}</span><input value={customer} onChange={(e) => setCustomer(e.target.value)} /></label>
      </div>
      {err && <Alert>{err}</Alert>}
      <div className="row-actions">
        <button type="button" className="btn btn-sm btn-ghost" onClick={onSkip}>{tr('Skip')}</button>
        <button type="button" className="btn btn-sm btn-primary" disabled={busy} onClick={save}>{busy ? tr('Saving…') : tr('Save')}</button>
      </div>
    </div>
  )
}
