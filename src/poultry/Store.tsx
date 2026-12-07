import { useState, type FormEvent } from 'react'
import { errMsg, fmtDate, pkr } from '../lib/format'
import { useCompany } from '../lib/session'
import { useLoad } from '../lib/useLoad'
import { can } from '../lib/types'
import { Alert, Badge, ConfirmButton, Empty, Field, PageHead, Spinner } from '../components/ui'
import { loadFarm, n0, stock, t, todayIso, type FarmData } from './data'

type Tab = 'stock' | 'in' | 'out' | 'moves' | 'items'
const CATS = [['feed', 'Feed'], ['medicine', 'Medicine'], ['vaccine', 'Vaccine'], ['bedding', 'Bedding'], ['other', 'Other']] as const

export default function Store() {
  const { company } = useCompany()
  const [tab, setTab] = useState<Tab>('stock')
  const { data, error, loading, reload } = useLoad(() => loadFarm(company.id), [company.id])
  if (loading && !data) return <Spinner />
  if (error) return <Alert>{error}</Alert>
  const d = data!
  const st = stock(d)
  const value = st.reduce((s, x) => s + Math.max(0, x.value), 0)
  const low = st.filter((x) => x.low)
  return (
    <>
      <PageHead title="Feed & medicine store" sub={<>Stock value <strong>{pkr(value)}</strong>{low.length ? <> · <span className="neg">{low.length} items low</span></> : null}</>}
        actions={<button className="btn btn-primary" onClick={() => setTab('in')}>+ Purchase</button>} />
      <div className="tabs">
        {([['stock', 'Stock'], ['in', 'Purchase (in)'], ['out', 'Issue to flock'], ['moves', 'History'], ['items', 'Items']] as [Tab, string][]).map(([k, l]) => (
          <button key={k} className={tab === k ? 'on' : ''} onClick={() => setTab(k)}>{l}</button>
        ))}
      </div>
      {tab === 'stock' && (
        <section className="card table-card">
          {st.length === 0 ? <Empty title="No store items yet">Add feed and medicine under Items.</Empty> : (
            <table className="table">
              <thead><tr><th>Item</th><th>Type</th><th className="num">In stock</th><th className="num">Avg rate</th><th className="num">Value</th></tr></thead>
              <tbody>
                {st.map((x) => (
                  <tr key={x.item.id} className="no-click">
                    <td><strong>{x.item.name}</strong>{x.item.kg_per_unit ? <span className="muted block small">{x.item.kg_per_unit} kg per {x.item.unit}</span> : null}</td>
                    <td data-label="Type">{CATS.find((c) => c[0] === x.item.category)?.[1]}</td>
                    <td data-label="In stock" className="num"><strong className={x.low ? 'neg' : ''}>{n0(x.qty)} {x.item.unit}</strong>{x.low && <span className="block"><Badge tone="red">Reorder</Badge></span>}</td>
                    <td data-label="Avg rate" className="num">{pkr(x.avgRate)}</td>
                    <td data-label="Value" className="num">{pkr(x.value)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </section>
      )}
      {(tab === 'in' || tab === 'out') && <MoveForm key={tab} d={d} dir={tab} onDone={() => { reload(); setTab('moves') }} />}
      {tab === 'moves' && <Moves d={d} onDone={reload} />}
      {tab === 'items' && <Items d={d} onDone={reload} />}
    </>
  )
}

function MoveForm({ d, dir, onDone }: { d: FarmData; dir: 'in' | 'out'; onDone: () => void }) {
  const { company } = useCompany()
  const st = stock(d)
  const active = d.flocks.filter((f) => f.status === 'active')
  const [f, setF] = useState({ item_id: d.items[0]?.id ?? '', date: todayIso(), qty: '' as number | '', rate: '' as number | '', party: '', flock_id: active[0]?.id ?? '', note: '' })
  const [msg, setMsg] = useState('')
  const cur = st.find((x) => x.item.id === f.item_id)
  async function save(e: FormEvent) {
    e.preventDefault(); setMsg('')
    const qty = Number(f.qty)
    if (dir === 'out' && qty > (cur?.qty ?? 0)) { setMsg(`Only ${n0(cur?.qty ?? 0)} ${cur?.item.unit} in stock.`); return }
    try {
      await t.insert('store_moves', company.id, [{
        item_id: f.item_id, date: f.date, qty: dir === 'in' ? qty : -qty, rate: dir === 'in' ? Number(f.rate) || 0 : cur?.avgRate ?? 0,
        party: dir === 'in' ? f.party || null : null, flock_id: dir === 'out' ? f.flock_id || null : null, note: f.note || null,
      }])
      onDone()
    } catch (er) { setMsg(errMsg(er)) }
  }
  return (
    <section className="card narrow">
      <h2>{dir === 'in' ? 'Purchase / stock in' : 'Issue to a flock'}</h2>
      <p className="muted small">{dir === 'in' ? 'Feed bags, medicine or vaccines bought for the farm.' : 'Feed used in daily entry is taken out automatically. Use this for anything else, like medicine or bedding.'}</p>
      {msg && <Alert>{msg}</Alert>}
      <form onSubmit={save} className="stack">
        <Field label="Item" hint={cur ? `${n0(cur.qty)} ${cur.item.unit} in stock` : undefined}>
          <select required value={f.item_id} onChange={(e) => setF({ ...f, item_id: e.target.value })}>
            {d.items.map((i) => <option key={i.id} value={i.id}>{i.name}</option>)}
          </select>
        </Field>
        <div className="form-grid tight">
          <Field label="Date"><input type="date" required value={f.date} onChange={(e) => setF({ ...f, date: e.target.value })} /></Field>
          <Field label={`Quantity (${cur?.item.unit ?? 'units'})`}><input type="number" min={0.01} step="0.01" required value={f.qty} onChange={(e) => setF({ ...f, qty: e.target.value === '' ? '' : Number(e.target.value) })} /></Field>
          {dir === 'in' && <Field label={`Rate per ${cur?.item.unit ?? 'unit'} (PKR)`}><input type="number" min={0} step="0.01" required value={f.rate} onChange={(e) => setF({ ...f, rate: e.target.value === '' ? '' : Number(e.target.value) })} /></Field>}
          {dir === 'in'
            ? <Field label="Supplier"><input value={f.party} onChange={(e) => setF({ ...f, party: e.target.value })} placeholder="e.g. Hi-Tech Feeds" /></Field>
            : <Field label="Flock"><select required value={f.flock_id} onChange={(e) => setF({ ...f, flock_id: e.target.value })}>{active.map((x) => <option key={x.id} value={x.id}>{x.code}</option>)}</select></Field>}
        </div>
        <Field label="Note"><input value={f.note} onChange={(e) => setF({ ...f, note: e.target.value })} placeholder={dir === 'in' ? 'Bill no.' : 'e.g. Antibiotic course'} /></Field>
        {dir === 'in' && f.qty && f.rate ? <p className="muted">Total <strong>{pkr(Number(f.qty) * Number(f.rate))}</strong></p> : null}
        <button className="btn btn-primary btn-block">{dir === 'in' ? 'Add to stock' : 'Issue'}</button>
      </form>
    </section>
  )
}

function Moves({ d, onDone }: { d: FarmData; onDone: () => void }) {
  const [item, setItem] = useState('')
  const list = d.moves.filter((m) => !item || m.item_id === item).slice().reverse().slice(0, 200)
  return (
    <>
      <div className="filters">
        <select value={item} onChange={(e) => setItem(e.target.value)}><option value="">All items</option>{d.items.map((i) => <option key={i.id} value={i.id}>{i.name}</option>)}</select>
      </div>
      <section className="card table-card">
        {list.length === 0 ? <Empty title="No stock movements" /> : (
          <table className="table">
            <thead><tr><th>Date</th><th>Item</th><th className="num">Qty</th><th>Details</th><th className="num">Value</th><th /></tr></thead>
            <tbody>
              {list.map((m) => {
                const it = d.items.find((i) => i.id === m.item_id)
                const fl = d.flocks.find((x) => x.id === m.flock_id)
                return (
                  <tr key={m.id} className="no-click">
                    <td data-label="Date">{fmtDate(m.date)}</td>
                    <td data-label="Item"><strong>{it?.name}</strong></td>
                    <td data-label="Qty" className="num"><span className={m.qty > 0 ? 'pos' : 'neg'}>{m.qty > 0 ? '+' : ''}{n0(Number(m.qty))} {it?.unit}</span></td>
                    <td data-label="Details">{m.qty > 0 ? m.party || 'Purchase' : fl ? `To ${fl.code}` : 'Issued'}{m.note && <span className="muted block small">{m.note}</span>}</td>
                    <td data-label="Value" className="num">{pkr(Math.abs(Number(m.qty)) * Number(m.rate))}</td>
                    <td className="num">{!m.daily_id && <ConfirmButton className="btn btn-sm btn-danger-ghost" label="×" confirmLabel="Delete?" onConfirm={async () => { await t.remove('store_moves', m.id); onDone() }} />}</td>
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

function Items({ d, onDone }: { d: FarmData; onDone: () => void }) {
  const { company, role } = useCompany()
  const [f, setF] = useState({ name: '', category: 'feed', unit: 'bag', kg_per_unit: 50 as number | '', reorder_level: 10 as number | '' })
  const [msg, setMsg] = useState('')
  async function add(e: FormEvent) {
    e.preventDefault(); setMsg('')
    try { await t.insert('store_items', company.id, [{ ...f, kg_per_unit: f.kg_per_unit === '' ? null : Number(f.kg_per_unit), reorder_level: Number(f.reorder_level) || 0 }]); setF({ ...f, name: '' }); onDone() }
    catch (er) { setMsg(errMsg(er)) }
  }
  return (
    <div className="grid-2 wide-left">
      <section className="card table-card">
        <table className="table">
          <thead><tr><th>Item</th><th>Type</th><th>Unit</th><th className="num">Reorder at</th><th /></tr></thead>
          <tbody>
            {d.items.map((i) => (
              <tr key={i.id} className="no-click">
                <td><strong>{i.name}</strong></td>
                <td data-label="Type">{CATS.find((c) => c[0] === i.category)?.[1]}</td>
                <td data-label="Unit">{i.unit}{i.kg_per_unit ? ` (${i.kg_per_unit} kg)` : ''}</td>
                <td data-label="Reorder at" className="num">{n0(Number(i.reorder_level))}</td>
                <td className="num">{can.deleteEmployees(role) && <ConfirmButton className="btn btn-sm btn-danger-ghost" label="×" confirmLabel="Delete?" onConfirm={async () => { try { await t.remove('store_items', i.id); onDone() } catch (er) { setMsg(errMsg(er)) } }} />}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>
      <section className="card">
        <h2>Add item</h2>
        {msg && <Alert>{msg}</Alert>}
        <form onSubmit={add} className="stack">
          <Field label="Name"><input required value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} placeholder="e.g. Broiler Starter Crumble" /></Field>
          <div className="form-grid tight">
            <Field label="Type"><select value={f.category} onChange={(e) => { const c = e.target.value; setF({ ...f, category: c, unit: c === 'feed' ? 'bag' : c === 'vaccine' ? 'vial' : c === 'bedding' ? 'trolley' : 'bottle', kg_per_unit: c === 'feed' ? 50 : '' }) }}>{CATS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select></Field>
            <Field label="Unit"><input required value={f.unit} onChange={(e) => setF({ ...f, unit: e.target.value })} /></Field>
            {f.category === 'feed' && <Field label="Kg per unit"><input type="number" min={0} step="0.1" value={f.kg_per_unit} onChange={(e) => setF({ ...f, kg_per_unit: e.target.value === '' ? '' : Number(e.target.value) })} /></Field>}
            <Field label="Reorder at"><input type="number" min={0} value={f.reorder_level} onChange={(e) => setF({ ...f, reorder_level: e.target.value === '' ? '' : Number(e.target.value) })} /></Field>
          </div>
          <button className="btn btn-primary btn-block">Add item</button>
        </form>
      </section>
    </div>
  )
}
