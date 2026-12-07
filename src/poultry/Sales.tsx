import { useState, type FormEvent } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { errMsg, fmtDate, pkr } from '../lib/format'
import { useCompany } from '../lib/session'
import { useLoad } from '../lib/useLoad'
import { can } from '../lib/types'
import { Alert, Badge, ConfirmButton, Empty, Field, PageHead, Spinner } from '../components/ui'
import { eggStock, flockStats, loadFarm, n0, receivables, t, todayIso, SALE_KINDS, type FarmData, type Sale } from './data'

type Tab = 'new' | 'list' | 'dues'
const METHODS = [['cash', 'Cash'], ['bank', 'Bank'], ['easypaisa', 'Easypaisa'], ['jazzcash', 'JazzCash'], ['cheque', 'Cheque']]

export default function Sales() {
  const { company } = useCompany()
  const [params, setParams] = useSearchParams()
  const tab = (params.get('tab') as Tab) || (params.get('flock') ? 'new' : 'list')
  const { data, error, loading, reload } = useLoad(() => loadFarm(company.id), [company.id])
  if (loading && !data) return <Spinner />
  if (error) return <Alert>{error}</Alert>
  const d = data!
  const dues = receivables(d).filter((r) => r.due > 0)
  const month = todayIso().slice(0, 8) + '01'
  const monthSales = d.sales.filter((s) => s.date >= month).reduce((s, x) => s + Number(x.amount), 0)
  return (
    <>
      <PageHead title="Sales" sub={<>This month <strong className="pos">{pkr(monthSales)}</strong> · to receive <strong className="neg">{pkr(dues.reduce((s, r) => s + r.due, 0))}</strong> · egg stock <strong>{n0(eggStock(d))} trays</strong></>}
        actions={<button className="btn btn-primary" onClick={() => setParams({ tab: 'new' })}>+ New sale</button>} />
      <div className="tabs">
        {([['list', 'All sales'], ['new', 'New sale'], ['dues', `To receive (${dues.length})`]] as [Tab, string][]).map(([k, l]) => (
          <button key={k} className={tab === k ? 'on' : ''} onClick={() => setParams({ tab: k })}>{l}</button>
        ))}
      </div>
      {tab === 'new' && <NewSale d={d} initialFlock={params.get('flock') ?? ''} onDone={() => { reload(); setParams({ tab: 'list' }) }} />}
      {tab === 'list' && <SaleList d={d} onDone={reload} />}
      {tab === 'dues' && <Dues d={d} onDone={reload} initial={params.get('customer') ?? ''} />}
    </>
  )
}

function NewSale({ d, initialFlock, onDone }: { d: FarmData; initialFlock: string; onDone: () => void }) {
  const { company } = useCompany()
  const active = d.flocks.filter((f) => f.status === 'active')
  const first = active.find((f) => f.id === initialFlock) ?? active[0]
  const [f, setF] = useState({
    flock_id: first?.id ?? '', date: todayIso(), kind: (first?.kind === 'layer' ? 'eggs' : 'live_birds') as Sale['kind'], customer: '',
    birds: '' as number | '', weight_kg: '' as number | '', trays: '' as number | '', rate: '' as number | '', amount: '' as number | '', received: '' as number | '', vehicle: '', note: '',
  })
  const [msg, setMsg] = useState('')
  const flock = d.flocks.find((x) => x.id === f.flock_id)
  const s = flock ? flockStats(flock, d) : null
  const qty = f.kind === 'eggs' ? Number(f.trays) : f.kind === 'live_birds' ? Number(f.weight_kg) : f.kind === 'culls' ? Number(f.birds) : 0
  const amount = f.kind === 'manure' || f.kind === 'other' ? Number(f.amount) || 0 : qty * (Number(f.rate) || 0)
  const unit = f.kind === 'eggs' ? 'tray' : f.kind === 'live_birds' ? 'kg' : f.kind === 'culls' ? 'bird' : ''
  const customers = [...new Set(d.sales.map((x) => x.customer))]
  const num = (k: keyof typeof f) => (e: { target: { value: string } }) => setF({ ...f, [k]: e.target.value === '' ? '' : Number(e.target.value) })

  async function save(e: FormEvent) {
    e.preventDefault(); setMsg('')
    if ((f.kind === 'live_birds' || f.kind === 'culls') && s && Number(f.birds) > s.live) { setMsg(`Only ${n0(s.live)} birds alive in ${flock?.code}.`); return }
    if (f.kind === 'eggs' && Number(f.trays) > eggStock(d) + 0.01) { setMsg(`Only ${n0(eggStock(d))} trays in egg stock.`); return }
    try {
      await t.insert('poultry_sales', company.id, [{
        flock_id: f.flock_id || null, date: f.date, kind: f.kind, customer: f.customer.trim(),
        birds: f.birds === '' ? null : Number(f.birds), weight_kg: f.weight_kg === '' ? null : Number(f.weight_kg), trays: f.trays === '' ? null : Number(f.trays),
        rate: f.kind === 'manure' || f.kind === 'other' ? 0 : Number(f.rate) || 0, amount, received: Math.min(amount, Number(f.received) || 0), vehicle: f.vehicle || null, note: f.note || null,
      }])
      onDone()
    } catch (er) { setMsg(errMsg(er)) }
  }
  return (
    <section className="card narrow">
      <h2>New sale</h2>
      {msg && <Alert>{msg}</Alert>}
      <form onSubmit={save} className="stack">
        <div className="seg wrap">
          {SALE_KINDS.map((k) => <button type="button" key={k.value} className={f.kind === k.value ? 'on' : ''} onClick={() => setF({ ...f, kind: k.value })}>{k.label}</button>)}
        </div>
        <div className="form-grid tight">
          <Field label="Flock"><select value={f.flock_id} onChange={(e) => setF({ ...f, flock_id: e.target.value })}><option value="">Farm (no flock)</option>{d.flocks.filter((x) => x.status === 'active' || x.id === f.flock_id).map((x) => <option key={x.id} value={x.id}>{x.code}</option>)}</select></Field>
          <Field label="Date"><input type="date" required value={f.date} onChange={(e) => setF({ ...f, date: e.target.value })} /></Field>
          <Field label="Customer / trader" span>
            <input required list="customers" value={f.customer} onChange={(e) => setF({ ...f, customer: e.target.value })} placeholder="e.g. Haji Aslam Traders, Kasur" />
            <datalist id="customers">{customers.map((c) => <option key={c} value={c} />)}</datalist>
          </Field>
          {(f.kind === 'live_birds' || f.kind === 'culls') && <Field label="Birds" hint={s ? `${n0(s.live)} alive` : undefined}><input type="number" min={1} required value={f.birds} onChange={num('birds')} /></Field>}
          {f.kind === 'live_birds' && <Field label="Total weight (kg)" hint={f.birds && f.weight_kg ? `${(Number(f.weight_kg) / Number(f.birds)).toFixed(2)} kg per bird` : 'From the kanda (scale)'}><input type="number" min={0.1} step="0.1" required value={f.weight_kg} onChange={num('weight_kg')} /></Field>}
          {f.kind === 'eggs' && <Field label="Trays (30 eggs)" hint={`${n0(eggStock(d))} trays in stock`}><input type="number" min={1} required value={f.trays} onChange={num('trays')} /></Field>}
          {unit ? <Field label={`Rate per ${unit} (PKR)`}><input type="number" min={0} step="0.01" required value={f.rate} onChange={num('rate')} /></Field>
            : <Field label="Amount (PKR)"><input type="number" min={1} required value={f.amount} onChange={num('amount')} /></Field>}
          <Field label="Received now (PKR)" hint="Leave empty if on credit"><input type="number" min={0} value={f.received} onChange={num('received')} /></Field>
          <Field label="Vehicle no."><input value={f.vehicle} onChange={(e) => setF({ ...f, vehicle: e.target.value })} placeholder="e.g. LES-4521" /></Field>
        </div>
        <div className="money-row total"><span>Sale amount</span><strong>{pkr(amount)}</strong></div>
        {amount > 0 && <div className="money-row"><span>On credit</span><strong className="neg">{pkr(Math.max(0, amount - (Number(f.received) || 0)))}</strong></div>}
        <button className="btn btn-primary btn-block">Save sale</button>
      </form>
    </section>
  )
}

function SaleList({ d, onDone }: { d: FarmData; onDone: () => void }) {
  const { role } = useCompany()
  const [kind, setKind] = useState('')
  const list = d.sales.filter((s) => !kind || s.kind === kind)
  return (
    <>
      <div className="filters">
        <select value={kind} onChange={(e) => setKind(e.target.value)}><option value="">All kinds</option>{SALE_KINDS.map((k) => <option key={k.value} value={k.value}>{k.label}</option>)}</select>
        <div className="filter-note">{list.length} sales · <strong>{pkr(list.reduce((s, x) => s + Number(x.amount), 0))}</strong></div>
      </div>
      <section className="card table-card">
        {list.length === 0 ? <Empty title="No sales yet" /> : (
          <table className="table">
            <thead><tr><th>Date</th><th>Customer</th><th>What</th><th className="num">Rate</th><th className="num">Amount</th><th className="num">Status</th><th /></tr></thead>
            <tbody>
              {list.map((s) => {
                const fl = d.flocks.find((x) => x.id === s.flock_id)
                return (
                  <tr key={s.id} className="no-click">
                    <td data-label="Date">{fmtDate(s.date)}</td>
                    <td data-label="Customer"><strong>{s.customer}</strong>{s.vehicle && <span className="muted block small">{s.vehicle}</span>}</td>
                    <td data-label="What">{SALE_KINDS.find((k) => k.value === s.kind)?.label}{fl && <> · <Link to={`/flocks/${fl.id}?tab=sales`}>{fl.code}</Link></>}
                      <span className="muted block small">{s.birds ? `${n0(s.birds)} birds ` : ''}{s.weight_kg ? `${n0(Number(s.weight_kg))} kg` : ''}{s.trays ? `${n0(Number(s.trays))} trays` : ''}</span></td>
                    <td data-label="Rate" className="num">{Number(s.rate) ? pkr(s.rate) : '-'}</td>
                    <td data-label="Amount" className="num"><strong>{pkr(s.amount)}</strong></td>
                    <td data-label="Status" className="num">{Number(s.received) >= Number(s.amount) ? <Badge tone="green">Paid</Badge> : Number(s.received) > 0 ? <Badge tone="amber">Part paid</Badge> : <Badge tone="red">Credit</Badge>}</td>
                    <td className="num">{can.deleteEmployees(role) && <ConfirmButton className="btn btn-sm btn-danger-ghost" label="×" confirmLabel="Delete?" onConfirm={async () => { await t.remove('poultry_sales', s.id); onDone() }} />}</td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        )}
      </section>
    </>
  )
}

function Dues({ d, onDone, initial }: { d: FarmData; onDone: () => void; initial: string }) {
  const { company } = useCompany()
  const all = receivables(d)
  const dues = all.filter((r) => r.due > 0)
  const [f, setF] = useState({ customer: initial || dues[0]?.customer || '', date: todayIso(), amount: '' as number | '', method: 'cash', note: '' })
  const [msg, setMsg] = useState<{ kind: 'ok' | 'error'; text: string } | null>(null)
  const cur = all.find((r) => r.customer === f.customer)
  async function save(e: FormEvent) {
    e.preventDefault(); setMsg(null)
    try {
      await t.insert('customer_payments', company.id, [{ ...f, amount: Number(f.amount), note: f.note || null }])
      setMsg({ kind: 'ok', text: `${pkr(Number(f.amount))} received from ${f.customer}.` }); setF({ ...f, amount: '', note: '' }); onDone()
    } catch (er) { setMsg({ kind: 'error', text: errMsg(er) }) }
  }
  const recent = d.pays.slice(0, 8)
  return (
    <div className="grid-2 wide-left">
      <section className="card table-card">
        {dues.length === 0 ? <Empty title="Nothing to receive">All customers have paid.</Empty> : (
          <table className="table">
            <thead><tr><th>Customer</th><th className="num">Total sales</th><th className="num">Paid</th><th className="num">Balance</th></tr></thead>
            <tbody>
              {dues.map((r) => (
                <tr key={r.customer} onClick={() => setF({ ...f, customer: r.customer })} className={r.customer === f.customer ? 'row-on' : ''}>
                  <td><strong>{r.customer}</strong><span className="muted block small">Last activity {fmtDate(r.last)}</span></td>
                  <td data-label="Sales" className="num">{pkr(r.billed)}</td>
                  <td data-label="Paid" className="num">{pkr(r.paid)}</td>
                  <td data-label="Balance" className="num"><strong className="neg">{pkr(r.due)}</strong></td>
                </tr>
              ))}
              <tr className="total-row"><td>Total</td><td className="num" /><td className="num" /><td className="num">{pkr(dues.reduce((s, r) => s + r.due, 0))}</td></tr>
            </tbody>
          </table>
        )}
      </section>
      <div className="stack">
        <section className="card">
          <h2>Receive payment</h2>
          {msg && <Alert kind={msg.kind}>{msg.text}</Alert>}
          <form onSubmit={save} className="stack">
            <Field label="Customer" hint={cur ? `Balance ${pkr(cur.due)}` : undefined}>
              <select required value={f.customer} onChange={(e) => setF({ ...f, customer: e.target.value })}>{all.map((r) => <option key={r.customer} value={r.customer}>{r.customer}</option>)}</select>
            </Field>
            <div className="form-grid tight">
              <Field label="Amount (PKR)"><input type="number" min={1} required value={f.amount} onChange={(e) => setF({ ...f, amount: e.target.value === '' ? '' : Number(e.target.value) })} /></Field>
              <Field label="Date"><input type="date" required value={f.date} onChange={(e) => setF({ ...f, date: e.target.value })} /></Field>
              <Field label="Method"><select value={f.method} onChange={(e) => setF({ ...f, method: e.target.value })}>{METHODS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select></Field>
            </div>
            <Field label="Note"><input value={f.note} onChange={(e) => setF({ ...f, note: e.target.value })} /></Field>
            <button className="btn btn-primary btn-block">Save payment</button>
          </form>
        </section>
        {recent.length > 0 && (
          <section className="card">
            <h2>Recent payments</h2>
            {recent.map((p) => <div key={p.id} className="money-row"><span>{p.customer}<span className="muted block small">{fmtDate(p.date)} · {p.method}</span></span><strong className="pos">{pkr(p.amount)}</strong></div>)}
          </section>
        )}
      </div>
    </div>
  )
}
