import { useState, type FormEvent } from 'react'
import { useSearchParams } from 'react-router-dom'
import { errMsg, fmtDate, pkr } from '../lib/format'
import { useCompany } from '../lib/session'
import { useLoad } from '../lib/useLoad'
import { Alert, ConfirmButton, Empty, Field, PageHead, Spinner } from '../components/ui'
import { tr } from '../i18n'
import { ReceiptInput, ReceiptLink, saveReceipt } from '../components/Receipt'
import { WalletSetup } from './Wallets'
import { SALE_CATS, cashWallet, loadShop, monthStart, t, todayIso, totals, type ShopData } from './data'

/** Daily sales: photocopy, printing, accessories and other counter sales. */
export default function ShopSales() {
  const { company } = useCompany()
  const { data, error, loading, reload } = useLoad(() => loadShop(company.id), [company.id])
  const [day, setDay] = useState(todayIso())
  if (loading && !data) return <Spinner />
  if (error) return <Alert>{error}</Alert>
  const d = data!
  if (!d.wallets.length) return <><PageHead title="Daily sales" /><WalletSetup onDone={reload} /></>
  const list = d.sales.filter((s) => !day || s.date === day)
  const td = totals(d, day || '0000-01-01', day || '9999-12-31')
  const today = todayIso(), mo = totals(d, monthStart(today), today)
  return (
    <>
      <PageHead title="Daily sales" sub={<>{day ? fmtDate(day) : tr('All dates')}: {tr('sales')} <strong>{pkr(td.salesAmount)}</strong> · {tr('profit')} <strong className="pos">{pkr(td.salesProfit)}</strong></>} />
      <div className="kpis kpis-3">
        <div className="kpi"><span className="kpi-label">Photocopy & printing profit</span><span className="kpi-value kpi-money pos">{pkr(td.photocopyProfit)}</span><span className="kpi-foot">{day ? fmtDate(day) : tr('All dates')}</span></div>
        <div className="kpi"><span className="kpi-label">Photocopy & printing this month</span><span className="kpi-value kpi-money">{pkr(mo.photocopyProfit)}</span><span className="kpi-foot">{tr('profit')}</span></div>
        <div className="kpi"><span className="kpi-label">All sales this month</span><span className="kpi-value kpi-money">{pkr(mo.salesAmount)}</span><span className="kpi-foot">{tr('profit')} {pkr(mo.salesProfit)}</span></div>
      </div>
      <div className="grid-2 wide-right">
        <NewSale d={d} onDone={reload} />
        <section className="card table-card">
          <div className="card-head pad"><h2>Sales</h2><input type="date" value={day} onChange={(e) => setDay(e.target.value)} className="w-auto" aria-label="Date" /></div>
          {list.length === 0 ? <Empty title="No sales on this day" /> : (
            <table className="table">
              <thead><tr><th>Sale</th><th className="num">Amount</th><th className="num">Profit</th><th /></tr></thead>
              <tbody>
                {list.slice(0, 300).map((s) => (
                  <tr key={s.id} className="no-click">
                    <td data-label="Sale"><strong>{s.category}</strong>{s.item && <> · {s.item}</>}{Number(s.qty) !== 1 && <span className="muted"> × {Number(s.qty)}</span>}
                      <span className="muted block small">{[!day && fmtDate(s.date), d.wallets.find((w) => w.id === s.wallet_id)?.name, s.note].filter(Boolean).join(' · ')}</span><ReceiptLink companyId={company.id} id={s.receipt_id} /></td>
                    <td data-label="Amount" className="num">{pkr(s.amount)}</td>
                    <td data-label="Profit" className="num pos">{pkr(Number(s.amount) - Number(s.cost))}</td>
                    <td className="num"><ConfirmButton className="btn btn-sm btn-danger-ghost" label="×" confirmLabel="Delete?" onConfirm={async () => { await t.remove('shop_sales', s.id); reload() }} /></td>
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

function NewSale({ d, onDone }: { d: ShopData; onDone: () => void }) {
  const { company } = useCompany()
  const act = d.wallets.filter((w) => w.active)
  const [params] = useSearchParams()
  const cat0 = SALE_CATS.find((c) => c === params.get('cat')) ?? SALE_CATS[0]
  const blank = { category: cat0, item: '', qty: 1 as number | '', amount: '' as number | '', cost: '' as number | '', wallet_id: cashWallet(d)?.id ?? act[0]?.id ?? '', date: todayIso(), note: '' }
  const [f, setF] = useState(blank)
  const [msg, setMsg] = useState('')
  const [ok, setOk] = useState('')
  const [receipt, setReceipt] = useState<string | null>(null)
  const items = [...new Set(d.sales.filter((s) => s.category === f.category && s.item).map((s) => s.item!))]
  const num = (k: 'qty' | 'amount' | 'cost') => (e: { target: { value: string } }) => setF({ ...f, [k]: e.target.value === '' ? '' : Number(e.target.value) })
  const pages = /photo|print/i.test(f.category)

  async function save(e: FormEvent) {
    e.preventDefault(); setMsg(''); setOk('')
    try {
      const receipt_id = await saveReceipt(company.id, receipt)
      await t.insert('shop_sales', company.id, [{ receipt_id, date: f.date, category: f.category, item: f.item.trim() || null, qty: Number(f.qty) || 1, amount: Number(f.amount) || 0, cost: Number(f.cost) || 0, wallet_id: f.wallet_id, note: f.note.trim() || null }])
      setOk(`${f.category} ${pkr(Number(f.amount))} ${tr('saved')}.`)
      setF({ ...blank, category: f.category, wallet_id: f.wallet_id, date: f.date }); setReceipt(null)
      onDone()
    } catch (er) { setMsg(errMsg(er)) }
  }
  return (
    <section className="card">
      <h2>Add a sale</h2>
      {msg && <Alert>{msg}</Alert>}
      {ok && <Alert kind="ok">{ok}</Alert>}
      <form onSubmit={save} className="stack">
        <div className="quick-grid">{SALE_CATS.map((c) => <button type="button" key={c} className={'btn ' + (f.category === c ? 'btn-primary' : 'btn-ghost')} onClick={() => setF({ ...f, category: c })}>{c}</button>)}</div>
        <div className="form-grid tight">
          <Field label={pages ? 'Pages / copies' : 'Quantity'}><input type="number" min={0.01} step="any" required value={f.qty} onChange={num('qty')} /></Field>
          <Field label="Customer paid (PKR)" hint="Total for this sale"><input type="number" min={0} step="0.01" required autoFocus value={f.amount} onChange={num('amount')} /></Field>
          <Field label="Cost to the shop (PKR)" hint={pages ? 'Paper and toner, if you know it' : 'What you paid for it'}><input type="number" min={0} step="0.01" value={f.cost} onChange={num('cost')} /></Field>
          <Field label="Item" hint="Optional">
            <input list="sale-items" value={f.item} onChange={(e) => setF({ ...f, item: e.target.value })} placeholder={pages ? 'e.g. A4 B/W' : 'e.g. Charger cable'} />
            <datalist id="sale-items">{items.map((x) => <option key={x} value={x} />)}</datalist>
          </Field>
          <Field label="Paid into"><select value={f.wallet_id} onChange={(e) => setF({ ...f, wallet_id: e.target.value })}>{act.map((w) => <option key={w.id} value={w.id}>{w.name}</option>)}</select></Field>
          <Field label="Date"><input type="date" required value={f.date} onChange={(e) => setF({ ...f, date: e.target.value })} /></Field>
        </div>
        {f.amount !== '' && <div className="money-row total"><span>{tr('Profit')}</span><strong className="pos">{pkr((Number(f.amount) || 0) - (Number(f.cost) || 0))}</strong></div>}
        <ReceiptInput value={receipt} onChange={setReceipt} />
        <button className="btn btn-primary btn-block">Save sale</button>
      </form>
    </section>
  )
}
