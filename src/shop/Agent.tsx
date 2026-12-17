import { useState, type FormEvent } from 'react'
import { errMsg, fmtDate, pkr } from '../lib/format'
import { useCompany } from '../lib/session'
import { useLoad } from '../lib/useLoad'
import { Alert, ConfirmButton, Empty, Field, PageHead, Spinner } from '../components/ui'
import { tr } from '../i18n'
import { ReceiptInput, ReceiptLink, saveReceipt } from '../components/Receipt'
import { WalletSetup } from './Wallets'
import SmsInbox from './SmsInbox'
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
          <SmsInbox d={d} onDone={reload} />
          <NewTxn d={d} onDone={reload} />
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

function NewTxn({ d, onDone }: { d: ShopData; onDone: () => void }) {
  const { company } = useCompany()
  const ewallets = d.wallets.filter((w) => w.active && isEWallet(w))
  const cash = cashWallet(d)
  const blank = { kind: 'cash_out' as TxnKind, wallet_id: ewallets[0]?.id ?? '', amount: '' as number | '', fee: '' as number | '', commission: '' as number | '', tid: '', customer: '', note: '', date: todayIso() }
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
    <section className="card">
      <h2>New entry</h2>
      {msg && <Alert>{msg}</Alert>}
      {ok && <Alert kind="ok">{ok}</Alert>}
      <form onSubmit={save} className="stack">
        <div className="seg wrap">{ewallets.map((x) => <button type="button" key={x.id} className={f.wallet_id === x.id ? 'on' : ''} onClick={() => setF({ ...f, wallet_id: x.id })}>{x.name}</button>)}</div>
        <div className="seg wrap">{AGENT_KINDS.map((k) => <button type="button" key={k.value} className={f.kind === k.value ? 'on' : ''} onClick={() => setF({ ...f, kind: k.value })}>{k.label}</button>)}</div>
        <p className="muted small">{tr(kind.hint)}</p>
        <div className="form-grid tight">
          <Field label="Amount (PKR)"><input type="number" min={1} step="0.01" required autoFocus value={f.amount} onChange={num('amount')} /></Field>
          {kind.dir !== 'none' && <>
            <Field label="Fee from customer" hint="Cash you charged"><input type="number" min={0} step="0.01" value={f.fee} onChange={num('fee')} /></Field>
            <Field label="Commission" hint="From Easypaisa/JazzCash"><input type="number" min={0} step="0.01" value={f.commission} onChange={num('commission')} /></Field>
          </>}
          <Field label="TID (transaction ID)" hint="Stops double entry"><input value={f.tid} onChange={(e) => setF({ ...f, tid: e.target.value })} inputMode="numeric" /></Field>
          {kind.dir !== 'none' && <Field label="Customer" hint="Optional"><input value={f.customer} onChange={(e) => setF({ ...f, customer: e.target.value })} placeholder="Name or mobile" /></Field>}
          <Field label="Date"><input type="date" required value={f.date} onChange={(e) => setF({ ...f, date: e.target.value })} /></Field>
        </div>
        {amt > 0 && (
          <div className="effect">
            <div className="money-row"><span>{w?.name}</span><strong className={eff.wallet >= 0 ? 'pos' : 'neg'}>{signed(eff.wallet)} <span className="muted small">→ {pkr(balance(d, w!) + eff.wallet)}</span></strong></div>
            {kind.dir !== 'none' && cash && <div className="money-row"><span>{cash.name}</span><strong className={eff.cash >= 0 ? 'pos' : 'neg'}>{signed(eff.cash)} <span className="muted small">→ {pkr(balance(d, cash) + eff.cash)}</span></strong></div>}
          </div>
        )}
        <ReceiptInput value={receipt} onChange={setReceipt} />
        <button className="btn btn-primary btn-block">Save</button>
      </form>
    </section>
  )
}
