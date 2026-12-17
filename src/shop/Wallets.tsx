import { useState, type FormEvent } from 'react'
import { errMsg, fmtDate, pkr } from '../lib/format'
import { useCompany } from '../lib/session'
import { useLoad } from '../lib/useLoad'
import { can } from '../lib/types'
import { Alert, Badge, ConfirmButton, Empty, Field, PageHead, Spinner } from '../components/ui'
import { tr } from '../i18n'
import { DEFAULT_WALLETS, WALLET_TYPES, balance, loadShop, movements, signed, t, todayIso, type ShopData, type Wallet, type WalletType } from './data'

/** Shown the first time: create the usual wallets with today's balances. */
export function WalletSetup({ onDone }: { onDone: () => void }) {
  const { company } = useCompany()
  const [open, setOpen] = useState(DEFAULT_WALLETS.map((w) => ({ ...w, opening_balance: '' as number | '' })))
  const [msg, setMsg] = useState('')
  async function save(e: FormEvent) {
    e.preventDefault(); setMsg('')
    try { await t.insert('shop_wallets', company.id, open.map((w) => ({ ...w, opening_balance: Number(w.opening_balance) || 0 }))); onDone() }
    catch (er) { setMsg(errMsg(er)) }
  }
  return (
    <section className="card narrow">
      <h2>Set up your wallets</h2>
      <p className="muted">{tr('Enter how much money is in each place right now. From here on, Bhulan keeps every balance up to date from your entries. You can rename, add or switch off wallets later.')}</p>
      {msg && <Alert>{msg}</Alert>}
      <form onSubmit={save} className="stack">
        <div className="form-grid tight">
          {open.map((w, i) => (
            <Field key={w.name} label={`${w.name} (PKR)`}>
              <input type="number" step="0.01" value={w.opening_balance} placeholder="0" onChange={(e) => setOpen(open.map((x, j) => (j === i ? { ...x, opening_balance: e.target.value === '' ? '' : Number(e.target.value) } : x)))} />
            </Field>
          ))}
        </div>
        <button className="btn btn-primary btn-block">Create wallets</button>
      </form>
    </section>
  )
}

export default function Wallets() {
  const { company, role } = useCompany()
  const { data, error, loading, reload } = useLoad(() => loadShop(company.id), [company.id])
  const [sel, setSel] = useState('')
  const [panel, setPanel] = useState<'' | 'transfer' | 'adjust' | 'new' | 'edit'>('')
  if (loading && !data) return <Spinner />
  if (error) return <Alert>{error}</Alert>
  const d = data!
  if (!d.wallets.length) return <><PageHead title="Wallets" /><WalletSetup onDone={reload} /></>
  const list = d.wallets.map((w) => ({ w, bal: balance(d, w) }))
  const cur = list.find((x) => x.w.id === sel) ?? list.find((x) => x.w.active) ?? list[0]
  const done = () => { setPanel(''); reload() }
  const admin = can.manageTeam(role)
  return (
    <>
      <PageHead title="Wallets" sub={<>{tr('Total in all wallets')} <strong>{pkr(list.filter((x) => x.w.active).reduce((s, x) => s + x.bal, 0))}</strong></>}
        actions={<>
          <button className="btn btn-ghost" onClick={() => setPanel(panel === 'transfer' ? '' : 'transfer')}>Transfer</button>
          <button className="btn btn-ghost" onClick={() => setPanel(panel === 'adjust' ? '' : 'adjust')}>Correct a balance</button>
          {admin && <button className="btn btn-primary" onClick={() => setPanel(panel === 'new' ? '' : 'new')}>+ Wallet</button>}
        </>} />
      {panel === 'transfer' && <Transfer d={d} onDone={done} />}
      {panel === 'adjust' && <Adjust d={d} walletId={cur.w.id} onDone={done} />}
      {(panel === 'new' || panel === 'edit') && <WalletForm w={panel === 'edit' ? cur.w : undefined} onDone={done} />}
      <div className="wallet-grid">
        {list.filter((x) => x.w.active || x.w.id === cur.w.id).map(({ w, bal }) => {
          const pct = w.target_float ? Math.min(100, Math.max(0, (bal / w.target_float) * 100)) : null
          const low = w.low_alert > 0 && bal < w.low_alert
          return (
            <button key={w.id} className={'card wallet-card' + (w.id === cur.w.id ? ' on' : '')} onClick={() => setSel(w.id)}>
              <span className="wallet-type">{WALLET_TYPES.find((x) => x.value === w.type)?.label}{!w.active && ` · ${tr('switched off')}`}</span>
              <strong className="wallet-name">{w.name}</strong>
              <span className={'wallet-bal' + (bal < 0 || low ? ' neg' : '')}>{pkr(bal)}</span>
              {pct != null && <span className="wallet-ring" title={tr('Balance against target float')}><span style={{ width: `${pct}%` }} /></span>}
              <span className="muted small">{low ? <Badge tone="red">{tr('Low')}</Badge> : null} {w.target_float ? `${tr('Target')} ${pkr(w.target_float)}` : ''}</span>
            </button>
          )
        })}
      </div>
      <History d={d} w={cur.w} onEdit={admin ? () => setPanel('edit') : undefined} onDone={reload} />
    </>
  )
}

function History({ d, w, onEdit, onDone }: { d: ShopData; w: Wallet; onEdit?: () => void; onDone: () => void }) {
  const [from, setFrom] = useState('')
  const all = movements(d, w.id)
  const rows = all.filter((m) => !from || m.date >= from).slice(0, 300)
  return (
    <section className="card table-card">
      <div className="card-head pad">
        <h2>{w.name}: {tr('history')}</h2>
        <div className="row-gap">
          <input type="date" value={from} onChange={(e) => setFrom(e.target.value)} className="w-auto" aria-label="From date" />
          {onEdit && <button className="btn btn-sm btn-ghost" onClick={onEdit}>Edit wallet</button>}
        </div>
      </div>
      {rows.length === 0 ? <Empty title="No entries yet">{tr('Opening balance')} {pkr(w.opening_balance)}</Empty> : (
        <table className="table">
          <thead><tr><th>Date</th><th>Entry</th><th className="num">In / out</th><th /></tr></thead>
          <tbody>
            {rows.map((m, i) => (
              <tr key={m.ref.id + i} className="no-click">
                <td data-label="Date">{fmtDate(m.date)}</td>
                <td data-label="Entry"><strong>{m.label}</strong>{m.detail && <span className="muted block small">{m.detail}</span>}</td>
                <td data-label="In / out" className={'num ' + (m.delta >= 0 ? 'pos' : 'neg')}>{signed(m.delta)}</td>
                <td className="num">{(m.ref.table === 'shop_txns' && d.txns.find((x) => x.id === m.ref.id && (x.kind === 'transfer' || x.kind === 'adjust'))) &&
                  <ConfirmButton className="btn btn-sm btn-danger-ghost" label="×" confirmLabel="Delete?" onConfirm={async () => { await t.remove('shop_txns', m.ref.id); onDone() }} />}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      <p className="muted small pad">{tr('Opening balance')}: {pkr(w.opening_balance)}. {tr('Delete sales, expenses and Easypaisa/JazzCash entries from their own pages.')}</p>
    </section>
  )
}

function WalletForm({ w, onDone }: { w?: Wallet; onDone: () => void }) {
  const { company } = useCompany()
  const [f, setF] = useState({ name: w?.name ?? '', type: w?.type ?? 'other' as WalletType, opening_balance: w?.opening_balance ?? 0, low_alert: w?.low_alert ?? 0, target_float: w?.target_float ?? '' as number | '', active: w?.active ?? true })
  const [msg, setMsg] = useState('')
  async function save(e: FormEvent) {
    e.preventDefault(); setMsg('')
    const row = { ...f, name: f.name.trim(), opening_balance: Number(f.opening_balance) || 0, low_alert: Number(f.low_alert) || 0, target_float: f.target_float === '' ? null : Number(f.target_float) }
    try { if (w) await t.update('shop_wallets', w.id, row); else await t.insert('shop_wallets', company.id, [{ ...row, sort_order: 10 }]); onDone() }
    catch (er) { setMsg(errMsg(er)) }
  }
  return (
    <section className="card narrow">
      <h2>{w ? `${tr('Edit')} ${w.name}` : tr('New wallet')}</h2>
      {msg && <Alert>{msg}</Alert>}
      <form onSubmit={save} className="stack">
        <div className="form-grid tight">
          <Field label="Name"><input required value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} placeholder="e.g. Meezan Bank" /></Field>
          <Field label="Type"><select value={f.type} onChange={(e) => setF({ ...f, type: e.target.value as WalletType })}>{WALLET_TYPES.map((x) => <option key={x.value} value={x.value}>{x.label}</option>)}</select></Field>
          <Field label="Opening balance (PKR)" hint="Balance before your first entry"><input type="number" step="0.01" value={f.opening_balance} onChange={(e) => setF({ ...f, opening_balance: Number(e.target.value) })} /></Field>
          <Field label="Warn me below (PKR)"><input type="number" min={0} value={f.low_alert} onChange={(e) => setF({ ...f, low_alert: Number(e.target.value) })} /></Field>
          <Field label="Target float (PKR)" hint="Optional"><input type="number" min={0} value={f.target_float} onChange={(e) => setF({ ...f, target_float: e.target.value === '' ? '' : Number(e.target.value) })} /></Field>
          {w && <Field label="In use"><select value={f.active ? '1' : '0'} onChange={(e) => setF({ ...f, active: e.target.value === '1' })}><option value="1">Yes</option><option value="0">No, switch off</option></select></Field>}
        </div>
        <button className="btn btn-primary btn-block">Save wallet</button>
      </form>
    </section>
  )
}

function Transfer({ d, onDone }: { d: ShopData; onDone: () => void }) {
  const { company } = useCompany()
  const act = d.wallets.filter((w) => w.active)
  const [f, setF] = useState({ from: act[0]?.id ?? '', to: act[1]?.id ?? '', amount: '' as number | '', date: todayIso(), note: '' })
  const [msg, setMsg] = useState('')
  async function save(e: FormEvent) {
    e.preventDefault(); setMsg('')
    if (f.from === f.to) { setMsg(tr('Choose two different wallets.')); return }
    const amt = Number(f.amount)
    try {
      await t.insert('shop_txns', company.id, [{ date: f.date, kind: 'transfer', wallet_id: f.from, wallet_delta: -amt, other_wallet_id: f.to, other_delta: amt, amount: amt, fee: 0, commission: 0, note: f.note || null, source: 'manual' }])
      onDone()
    } catch (er) { setMsg(errMsg(er)) }
  }
  return (
    <section className="card narrow">
      <h2>Move money between wallets</h2>
      <p className="muted small">{tr('For example: cash taken to the bank, or bank money used to top up the Easypaisa float.')}</p>
      {msg && <Alert>{msg}</Alert>}
      <form onSubmit={save} className="stack">
        <div className="form-grid tight">
          <Field label="From"><select value={f.from} onChange={(e) => setF({ ...f, from: e.target.value })}>{act.map((w) => <option key={w.id} value={w.id}>{w.name} ({pkr(balance(d, w))})</option>)}</select></Field>
          <Field label="To"><select value={f.to} onChange={(e) => setF({ ...f, to: e.target.value })}>{act.map((w) => <option key={w.id} value={w.id}>{w.name}</option>)}</select></Field>
          <Field label="Amount (PKR)"><input type="number" min={1} step="0.01" required value={f.amount} onChange={(e) => setF({ ...f, amount: e.target.value === '' ? '' : Number(e.target.value) })} /></Field>
          <Field label="Date"><input type="date" required value={f.date} onChange={(e) => setF({ ...f, date: e.target.value })} /></Field>
          <Field label="Note" span><input value={f.note} onChange={(e) => setF({ ...f, note: e.target.value })} /></Field>
        </div>
        <button className="btn btn-primary btn-block">Save transfer</button>
      </form>
    </section>
  )
}

/** Set a wallet to its real balance (e.g. after checking the Easypaisa app). The difference is saved as a correction. */
export function Adjust({ d, walletId, onDone, date = todayIso(), note = '' }: { d: ShopData; walletId: string; onDone: () => void; date?: string; note?: string }) {
  const { company } = useCompany()
  const [w, setW] = useState(walletId)
  const [real, setReal] = useState<number | ''>('')
  const [msg, setMsg] = useState('')
  const wallet = d.wallets.find((x) => x.id === w)!
  const now = balance(d, wallet)
  const diff = real === '' ? 0 : Number(real) - now
  async function save(e: FormEvent) {
    e.preventDefault(); setMsg('')
    if (!diff) { setMsg(tr('The balance already matches.')); return }
    try {
      await t.insert('shop_txns', company.id, [{ date, kind: 'adjust', wallet_id: w, wallet_delta: diff, other_delta: 0, amount: Math.abs(diff), fee: 0, commission: 0, note: note || tr('Balance corrected'), source: 'manual' }])
      onDone()
    } catch (er) { setMsg(errMsg(er)) }
  }
  return (
    <section className="card narrow">
      <h2>Correct a balance</h2>
      <p className="muted small">{tr('Enter the real balance (from the Easypaisa/JazzCash app, bank or a cash count). Bhulan records the difference as a correction.')}</p>
      {msg && <Alert>{msg}</Alert>}
      <form onSubmit={save} className="stack">
        <div className="form-grid tight">
          <Field label="Wallet"><select value={w} onChange={(e) => setW(e.target.value)}>{d.wallets.filter((x) => x.active).map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}</select></Field>
          <Field label="Real balance (PKR)" hint={`${tr('Bhulan shows')} ${pkr(now)}`}><input type="number" step="0.01" required value={real} onChange={(e) => setReal(e.target.value === '' ? '' : Number(e.target.value))} /></Field>
        </div>
        {real !== '' && <div className="money-row total"><span>{tr('Correction')}</span><strong className={diff >= 0 ? 'pos' : 'neg'}>{signed(diff)}</strong></div>}
        <button className="btn btn-primary btn-block">Save correction</button>
      </form>
    </section>
  )
}
