import { useState, type FormEvent } from 'react'
import { useSearchParams } from 'react-router-dom'
import { errMsg, fmtDate, pkr } from '../lib/format'
import { useCompany } from '../lib/session'
import { useLoad } from '../lib/useLoad'
import { Alert, ConfirmButton, Empty, PageHead, Spinner } from '../components/ui'
import { tr } from '../i18n'
import { ReceiptInput, ReceiptLink, saveReceipt } from '../components/Receipt'
import { WalletSetup } from './Wallets'
import SmsInbox from './SmsInbox'
import { GIcon, type Tone } from './ui'
import { AGENT_KINDS, KIND_LABEL, agentDeltas, balance, cashWallet, isEWallet, loadShop, n0, signed, t, todayIso, totals, type ShopData, type TxnKind } from './data'

/** Easypaisa / JazzCash agent work: cash in, cash out, send, receive, load, bills. */
export default function Agent() {
  const { company } = useCompany()
  const { data, error, loading, reload } = useLoad(() => loadShop(company.id), [company.id])
  const [day, setDay] = useState(todayIso())
  const [wallet, setWallet] = useState('')
  if (loading && !data) return <Spinner />
  if (error) return <Alert>{error}</Alert>
  const d = data!
  if (!d.wallets.length) return <><PageHead title="Easypaisa & JazzCash" /><WalletSetup onDone={reload} /></>
  const list = d.txns.filter((x) => x.kind !== 'transfer' && x.kind !== 'adjust' && (!day || x.date === day) && (!wallet || x.wallet_id === wallet))
  const tt = totals(d, day || '0000-01-01', day || '9999-12-31')
  return (
    <>
      <PageHead title="Easypaisa & JazzCash" sub={<>{day ? fmtDate(day) : tr('All dates')}: <strong>{n0(tt.agentCount)}</strong> {tr('transactions')} · {tr('fees')} <strong className="pos">{pkr(tt.fees)}</strong> · {tr('commission')} <strong className="pos">{pkr(tt.commission)}</strong></>} />
      <div className="grid-2 wide-right">
        <div className="stack">
          <NewTxn d={d} onDone={reload} />
          <SmsInbox d={d} onDone={reload} />
        </div>
        <section className="card table-card">
          <div className="card-head pad">
            <h2>Transactions</h2>
            <div className="row-gap">
              <input type="date" value={day} onChange={(e) => setDay(e.target.value)} className="w-auto" aria-label="Date" />
              <select value={wallet} onChange={(e) => setWallet(e.target.value)} className="w-auto"><option value="">All wallets</option>{d.wallets.filter(isEWallet).map((w) => <option key={w.id} value={w.id}>{w.name}</option>)}</select>
            </div>
          </div>
          {list.length === 0 ? <Empty title="No transactions" /> : (
            <table className="table">
              <thead><tr><th>Entry</th><th className="num">Amount</th><th className="num">Earned</th><th /></tr></thead>
              <tbody>
                {list.slice(0, 300).map((x) => (
                  <tr key={x.id} className="no-click">
                    <td data-label="Entry"><strong>{KIND_LABEL[x.kind]}</strong> <span className="muted">· {d.wallets.find((w) => w.id === x.wallet_id)?.name}</span>
                      <span className="muted block small">{[!day && fmtDate(x.date), x.customer, x.tid && `TID ${x.tid}`, x.source === 'sms' && 'SMS', x.note].filter(Boolean).join(' · ')}</span><ReceiptLink companyId={company.id} id={x.receipt_id} /></td>
                    <td data-label="Amount" className="num">{pkr(x.amount)}</td>
                    <td data-label="Earned" className="num pos">{Number(x.fee) + Number(x.commission) ? pkr(Number(x.fee) + Number(x.commission)) : '-'}</td>
                    <td className="num"><ConfirmButton className="btn btn-sm btn-danger-ghost" label="×" confirmLabel="Delete?" onConfirm={async () => { await t.remove('shop_txns', x.id); reload() }} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </section>
      </div>
    </>
  )
}

const TILES: { kind: TxnKind; label: string; icon: string; tone: Tone }[] = [
  { kind: 'cash_in', label: 'Cash in', icon: 'in', tone: 'ep' },
  { kind: 'cash_out', label: 'Cash out', icon: 'out', tone: 'acc' },
  { kind: 'send', label: 'Send', icon: 'send', tone: 'pc' },
  { kind: 'receive', label: 'Receive', icon: 'receive', tone: 'loan' },
  { kind: 'load', label: 'Load', icon: 'phone', tone: 'jc' },
  { kind: 'bill', label: 'Bill', icon: 'bill', tone: 'exp' },
]
const QUICK = [1000, 2000, 5000, 10000]

function NewTxn({ d, onDone }: { d: ShopData; onDone: () => void }) {
  const { company } = useCompany()
  const [params] = useSearchParams()
  const ewallets = d.wallets.filter((w) => w.active && isEWallet(w))
  const cash = cashWallet(d)
  const first = ewallets.find((w) => w.id === params.get('w'))?.id ?? ewallets[0]?.id ?? ''
  const blank = { kind: 'cash_in' as TxnKind, wallet_id: first, amount: '' as number | '', fee: '' as number | '', commission: '' as number | '', tid: '', customer: '', note: '', date: todayIso() }
  const [f, setF] = useState(blank)
  const [msg, setMsg] = useState('')
  const [ok, setOk] = useState('')
  const [receipt, setReceipt] = useState<string | null>(null)
  const kind = AGENT_KINDS.find((k) => k.value === f.kind)!
  const amt = Number(f.amount) || 0, fee = Number(f.fee) || 0
  const eff = agentDeltas(f.kind, amt, kind.dir === 'none' ? 0 : fee)
  const w = d.wallets.find((x) => x.id === f.wallet_id)
  const num = (k: 'amount' | 'fee' | 'commission') => (e: { target: { value: string } }) => setF({ ...f, [k]: e.target.value === '' ? '' : Number(e.target.value) })

  async function save(e: FormEvent) {
    e.preventDefault(); setMsg(''); setOk('')
    const tid = f.tid.trim()
    if (tid && d.txns.some((x) => x.tid === tid)) { setMsg(`${tr('Transaction ID')} ${tid} ${tr('is already recorded. It was not saved again.')}`); return }
    if (kind.dir !== 'none' && !cash) { setMsg(tr('Add a cash drawer wallet first (Wallets page).')); return }
    try {
      const receipt_id = await saveReceipt(company.id, receipt)
      await t.insert('shop_txns', company.id, [{ receipt_id,
        date: f.date, kind: f.kind, wallet_id: f.wallet_id, wallet_delta: eff.wallet,
        other_wallet_id: kind.dir === 'none' ? null : cash!.id, other_delta: eff.cash,
        amount: amt, fee: kind.dir === 'none' ? 0 : fee, commission: kind.dir === 'none' ? 0 : Number(f.commission) || 0,
        tid: tid || null, customer: f.customer.trim() || null, note: f.note.trim() || null, source: 'manual',
      }])
      setOk(`${kind.label} ${pkr(amt)} ${tr('saved')}.`)
      setF({ ...blank, kind: f.kind, wallet_id: f.wallet_id, date: f.date }); setReceipt(null)
      onDone()
    } catch (er) { setMsg(errMsg(er)) }
  }
  if (!ewallets.length) return <section className="card"><Empty title="No Easypaisa or JazzCash wallet">{tr('Add one on the Wallets page.')}</Empty></section>
  return (
    <section className="card sh-entry">
      <div className="sh-entry-head">
        <h2>New entry</h2>
        <div className="sh-seg" role="group" aria-label={tr('Wallet')}>{ewallets.map((x) => <button type="button" key={x.id} className={f.wallet_id === x.id ? 'on' : ''} onClick={() => setF({ ...f, wallet_id: x.id })}>{x.name}</button>)}</div>
      </div>
      {msg && <Alert>{msg}</Alert>}
      {ok && <Alert kind="ok">{ok}</Alert>}
      <form onSubmit={save} className="stack">
        <div className="sh-types">
          {TILES.map((k) => <button type="button" key={k.kind} className={'sh-type' + (f.kind === k.kind ? ' on' : '')} aria-pressed={f.kind === k.kind} onClick={() => setF({ ...f, kind: k.kind })}><GIcon name={k.icon} tone={k.tone} size={36} />{tr(k.label)}</button>)}
        </div>
        <div className="sh-hint">
          <span className="muted small">{tr(kind.hint)}</span>
          <button type="button" className={'link-btn small' + (f.kind === 'commission_payout' ? ' on' : '')} onClick={() => setF({ ...f, kind: 'commission_payout' })}>{tr('Commission credited')}</button>
        </div>
        <div className="sh-amount">
          <div className="sh-amount-top"><label htmlFor="sh-amt">{tr('Amount')}</label>{w && <span>{w.name} {tr('balance')} {pkr(balance(d, w))}</span>}</div>
          <div className="sh-amount-input"><span>Rs</span><input id="sh-amt" type="number" min={1} step="0.01" required inputMode="decimal" placeholder="0" value={f.amount} onChange={num('amount')} /></div>
          <div className="sh-quick">{QUICK.map((q) => <button type="button" key={q} onClick={() => setF({ ...f, amount: q })}>{q.toLocaleString('en-US')}</button>)}</div>
        </div>
        <div className="sh-rows">
          {kind.dir !== 'none' && <>
            <label className="sh-row"><GIcon name="plus" tone="ep" size={34} /><span>{tr('Fee from customer')}</span><input type="number" min={0} step="0.01" inputMode="decimal" placeholder="Rs 0" value={f.fee} onChange={num('fee')} /></label>
            <label className="sh-row"><GIcon name="chart" tone="acc" size={34} /><span>{tr('Commission')}</span><input type="number" min={0} step="0.01" inputMode="decimal" placeholder="Rs 0" value={f.commission} onChange={num('commission')} /></label>
            <label className="sh-row"><GIcon name="user" tone="pc" size={34} /><span>{tr('Customer')}</span><input value={f.customer} onChange={(e) => setF({ ...f, customer: e.target.value })} placeholder={tr('Optional')} /></label>
          </>}
          <label className="sh-row"><GIcon name="hash" tone="exp" size={34} /><span>{tr('TID (transaction ID)')}</span><input value={f.tid} onChange={(e) => setF({ ...f, tid: e.target.value })} inputMode="numeric" placeholder={tr('From SMS')} /></label>
          <label className="sh-row"><GIcon name="cal" tone="loan" size={34} /><span>{tr('Date')}</span><input type="date" required value={f.date} onChange={(e) => setF({ ...f, date: e.target.value })} /></label>
        </div>
        <ReceiptInput value={receipt} onChange={setReceipt} />
        <div className="sh-savebar">
          <div className="sh-effect">
            {amt > 0 ? <>
              <span>{w?.name} <b className={eff.wallet >= 0 ? 'pos' : 'neg'}>{signed(eff.wallet)}</b></span>
              {kind.dir !== 'none' && cash && <span>{cash.name} <b className={eff.cash >= 0 ? 'pos' : 'neg'}>{signed(eff.cash)}</b></span>}
            </> : <span className="muted">{tr('Type the amount')}</span>}
          </div>
          <button className="btn btn-primary sh-save">Save</button>
        </div>
      </form>
    </section>
  )
}
