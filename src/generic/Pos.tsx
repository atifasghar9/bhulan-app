import { useMemo, useRef, useState } from 'react'
import { api } from '../lib/api'
import { errMsg, pkr } from '../lib/format'
import { useCompany } from '../lib/session'
import { useLoad } from '../lib/useLoad'
import { Alert, Badge, PageHead, Spinner } from '../components/ui'
import Scanner from '../components/Scanner'
import { todayIso } from '../school/data'
import { tr } from '../i18n'
import type { Rec } from './types'

export interface PosConfig {
  title: string
  items: string; nameKey: string; priceKey: string; stockKey?: string; codeKey?: string; groupKey?: string
  sales: string; lines: string; customers?: string
  types?: string[]           // e.g. Dine-in, Takeaway, Delivery
  prefix: string             // bill number prefix
}

type Line = { item: Rec; qty: number; rate: number }

export default function Pos({ cfg }: { cfg: PosConfig }) {
  const { company } = useCompany()
  const cid = company.id
  const { data, error, loading, reload } = useLoad(async () => {
    const [items, sales, customers] = await Promise.all([
      api.t.list<Rec>(cfg.items, cid, { order: cfg.nameKey }), api.t.list<Rec>(cfg.sales, cid),
      cfg.customers ? api.t.list<Rec>(cfg.customers, cid, { order: 'name' }) : Promise.resolve([] as Rec[]),
    ])
    return { items, sales, customers }
  }, [cid])
  const [cart, setCart] = useState<Line[]>([])
  const [q, setQ] = useState('')
  const [group, setGroup] = useState('')
  const [scan, setScan] = useState(false)
  const [customer, setCustomer] = useState('')
  const [type, setType] = useState(cfg.types?.[0] ?? '')
  const [discount, setDiscount] = useState(0)
  const [paid, setPaid] = useState<number | ''>('')
  const [method, setMethod] = useState('cash')
  const [msg, setMsg] = useState<{ kind: 'ok' | 'error'; text: string } | null>(null)
  const [last, setLast] = useState<{ no: string; total: number; lines: Line[]; change: number } | null>(null)
  const box = useRef<HTMLInputElement>(null)

  const items = data?.items ?? []
  const groups = useMemo(() => (cfg.groupKey ? [...new Set(items.map((i) => String(i[cfg.groupKey!] ?? '')).filter(Boolean))] : []), [items, cfg.groupKey])
  if (loading && !data) return <Spinner />
  if (error) return <Alert>{error}</Alert>

  const add = (item: Rec) => {
    setMsg(null)
    setCart((c) => {
      const i = c.findIndex((l) => l.item.id === item.id)
      if (i >= 0) return c.map((l, j) => (j === i ? { ...l, qty: l.qty + 1 } : l))
      return [...c, { item, qty: 1, rate: Number(item[cfg.priceKey] ?? 0) }]
    })
  }
  const byCode = (code: string) => {
    const c = code.trim().toLowerCase()
    const hit = items.find((i) => cfg.codeKey && String(i[cfg.codeKey] ?? '').toLowerCase() === c)
    if (hit) { add(hit); setQ(''); return true }
    setMsg({ kind: 'error', text: `${tr('No item with code')} ${code}` })
    return false
  }
  const shown = items.filter((i) => (!group || i[cfg.groupKey!] === group) && (!q || String(i[cfg.nameKey]).toLowerCase().includes(q.toLowerCase()) || String(i[cfg.codeKey ?? ''] ?? '').includes(q)))
  const subtotal = cart.reduce((s, l) => s + l.qty * l.rate, 0)
  const total = Math.max(0, subtotal - discount)
  const paidNum = paid === '' ? total : Number(paid)

  async function checkout() {
    if (!cart.length) return
    if (paidNum < total && !customer) { setMsg({ kind: 'error', text: tr('Pick a customer for a credit (udhaar) sale.') }); return }
    try {
      const no = `${cfg.prefix}-${String((data!.sales.length + 1001)).padStart(5, '0')}`
      const [sale] = await api.t.insert<Rec>(cfg.sales, cid, [{
        bill_no: no, date: todayIso(), customer_id: customer || null, type: type || null, subtotal, discount, total,
        paid: Math.min(paidNum, total), method, items_count: cart.reduce((s, l) => s + l.qty, 0),
      }])
      await api.t.insert(cfg.lines, cid, cart.map((l) => ({ sale_id: sale.id, item_id: l.item.id, name: l.item[cfg.nameKey], qty: l.qty, rate: l.rate, amount: l.qty * l.rate })))
      if (cfg.stockKey) for (const l of cart) await api.t.update(cfg.items, l.item.id, { [cfg.stockKey]: Number(l.item[cfg.stockKey] ?? 0) - l.qty })
      setLast({ no, total, lines: cart, change: Math.max(0, paidNum - total) })
      setCart([]); setDiscount(0); setPaid(''); setCustomer(''); reload()
      box.current?.focus()
    } catch (er) { setMsg({ kind: 'error', text: errMsg(er) }) }
  }

  return (
    <>
      <PageHead title={tr(cfg.title)} actions={cfg.codeKey ? <button className="btn btn-primary" onClick={() => setScan(true)}>📷 {tr('Scan')}</button> : undefined} />
      <div className="pos-screen">
        <section className="card pos-items">
          <form className="inline-form two" style={cfg.codeKey ? undefined : { gridTemplateColumns: "1fr" }} onSubmit={(e) => { e.preventDefault(); if (q && cfg.codeKey && /^[0-9A-Za-z-]{4,}$/.test(q) && byCode(q)) return }}>
            <input ref={box} autoFocus placeholder={tr(cfg.codeKey ? 'Search or type / scan barcode' : 'Search')} value={q} onChange={(e) => setQ(e.target.value)} />
            {cfg.codeKey && <button className="btn btn-ghost" type="button" onClick={() => setScan(true)}>{tr('Camera')}</button>}
          </form>
          {groups.length > 0 && <div className="chips pos-groups">
            <button className={'chip-btn' + (!group ? ' on' : '')} onClick={() => setGroup('')}>{tr('All')}</button>
            {groups.map((g) => <button key={g} className={'chip-btn' + (group === g ? ' on' : '')} onClick={() => setGroup(g)}>{g}</button>)}
          </div>}
          <div className="pos-grid">
            {shown.slice(0, 60).map((i) => {
              const st = cfg.stockKey ? Number(i[cfg.stockKey] ?? 0) : null
              return (
                <button key={i.id} className="pos-item" onClick={() => add(i)} disabled={st != null && st <= 0}>
                  <strong>{String(i[cfg.nameKey])}</strong>
                  <span>{pkr(Number(i[cfg.priceKey] ?? 0))}</span>
                  {st != null && <small className={st <= 5 ? 'neg' : 'muted'}>{st} {tr('in stock')}</small>}
                </button>
              )
            })}
          </div>
        </section>
        <section className="card pos-cart" id="pos-cart">
          <h2>{tr('Bill')}</h2>
          {msg && <Alert kind={msg.kind}>{msg.text}</Alert>}
          {last && !cart.length && (
            <div className="pos-done">
              <Badge tone="green">{tr('Saved')} {last.no}</Badge>
              <strong>{pkr(last.total)}</strong>
              {last.change > 0 && <span>{tr('Change to return')}: <strong>{pkr(last.change)}</strong></span>}
            </div>
          )}
          {cart.length === 0 ? <p className="muted">{tr('Tap items or scan a barcode to add them.')}</p> : (
            <ul className="pos-lines">
              {cart.map((l, i) => (
                <li key={l.item.id}>
                  <span>{String(l.item[cfg.nameKey])}<small className="muted block">{pkr(l.rate)}</small></span>
                  <span className="qty">
                    <button onClick={() => setCart(cart.map((x, j) => (j === i ? { ...x, qty: x.qty - 1 } : x)).filter((x) => x.qty > 0))}>−</button>
                    <b>{l.qty}</b>
                    <button onClick={() => setCart(cart.map((x, j) => (j === i ? { ...x, qty: x.qty + 1 } : x)))}>+</button>
                  </span>
                  <strong>{pkr(l.qty * l.rate)}</strong>
                </li>
              ))}
            </ul>
          )}
          {cfg.types && <div className="seg wrap">{cfg.types.map((x) => <button key={x} type="button" className={type === x ? 'on' : ''} onClick={() => setType(x)}>{tr(x)}</button>)}</div>}
          {cfg.customers && (
            <select value={customer} onChange={(e) => setCustomer(e.target.value)}>
              <option value="">{tr('Walk-in customer')}</option>
              {data!.customers.map((c) => <option key={c.id} value={c.id}>{String(c.name)}</option>)}
            </select>
          )}
          <div className="form-grid tight">
            <label className="field"><span className="field-label">{tr('Discount')}</span><input type="number" min={0} value={discount || ''} onChange={(e) => setDiscount(Number(e.target.value) || 0)} /></label>
            <label className="field"><span className="field-label">{tr('Received')}</span><input type="number" min={0} placeholder={String(total)} value={paid} onChange={(e) => setPaid(e.target.value === '' ? '' : Number(e.target.value))} /></label>
            <label className="field"><span className="field-label">{tr('Paid by')}</span><select value={method} onChange={(e) => setMethod(e.target.value)}><option value="cash">{tr('Cash')}</option><option value="card">{tr('Card')}</option><option value="easypaisa">Easypaisa</option><option value="jazzcash">JazzCash</option><option value="bank">{tr('Bank')}</option></select></label>
          </div>
          <div className="money-row"><span>{tr('Subtotal')}</span><strong>{pkr(subtotal)}</strong></div>
          <div className="money-row total"><span>{tr('Total')}</span><strong>{pkr(total)}</strong></div>
          {paidNum < total && cart.length > 0 && <div className="money-row"><span>{tr('On credit (udhaar)')}</span><strong className="neg">{pkr(total - paidNum)}</strong></div>}
          <button className="btn btn-primary btn-block btn-xl" disabled={!cart.length} onClick={checkout}>{tr('Save bill')} {cart.length ? pkr(total) : ''}</button>
        </section>
      </div>
      {cart.length > 0 && <a href="#pos-cart" className="pos-float" onClick={(e) => { e.preventDefault(); document.getElementById('pos-cart')?.scrollIntoView({ behavior: 'smooth' }) }}>{tr('Bill')}: {cart.reduce((s, l) => s + l.qty, 0)} · <strong>{pkr(total)}</strong></a>}
      {scan && <Scanner onCode={(c) => { if (byCode(c)) setScan(false) }} onClose={() => setScan(false)} />}
    </>
  )
}
