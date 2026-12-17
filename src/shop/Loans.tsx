import { useState, type FormEvent } from 'react'
import { errMsg, fmtDate, pkr } from '../lib/format'
import { useCompany } from '../lib/session'
import { useLoad } from '../lib/useLoad'
import { can } from '../lib/types'
import { Alert, Badge, ConfirmButton, Empty, Field, PageHead, Spinner } from '../components/ui'
import { ChartCard, ColumnChart, rsShort } from '../components/charts'
import { ReceiptInput, ReceiptLink, saveReceipt } from '../components/Receipt'
import { tr } from '../i18n'
import { WalletSetup } from './Wallets'
import { cashWallet, loadShop, partyBalance, periodLabel, periodRange, shiftPeriod, t, todayIso, type Loan, type Period, type ShopData } from './data'

const PERIODS: { value: Period; label: string }[] = [{ value: 'day', label: 'Daily' }, { value: 'week', label: 'Weekly' }, { value: 'month', label: 'Monthly' }]
const sumOf = (list: Loan[], dir: Loan['direction']) => list.filter((l) => l.direction === dir).reduce((s, l) => s + Number(l.amount), 0)

/** Loans given and taken (lena / dena), per person, with a daily, weekly and monthly hisab. */
export default function Loans() {
  const { company, role } = useCompany()
  const { data, error, loading, reload } = useLoad(() => loadShop(company.id), [company.id])
  const [period, setPeriod] = useState<Period>('month')
  const [at, setAt] = useState(todayIso())
  const [person, setPerson] = useState<string | null>(null)
  if (loading && !data) return <Spinner />
  if (error) return <Alert>{error}</Alert>
  const d = data!
  if (!d.wallets.length) return <><PageHead title="Loans (lena / dena)" /><WalletSetup onDone={reload} /></>

  const people = d.parties.map((p) => ({ p, bal: partyBalance(d, p.id), n: d.loans.filter((l) => l.party_id === p.id).length }))
    .sort((a, b) => Math.abs(b.bal) - Math.abs(a.bal) || a.p.name.localeCompare(b.p.name))
  const toGet = people.filter((x) => x.bal > 0).reduce((s, x) => s + x.bal, 0)
  const toGive = people.filter((x) => x.bal < 0).reduce((s, x) => s - x.bal, 0)
  const [from, to] = periodRange(period, at)
  const inPeriod = d.loans.filter((l) => l.date >= from && l.date <= to)
  const gave = sumOf(inPeriod, 'gave'), got = sumOf(inPeriod, 'got')
  const nCols = period === 'day' ? 14 : period === 'week' ? 8 : 6
  const cols = Array.from({ length: nCols }, (_, i) => {
    const p = shiftPeriod(period, at, i - nCols + 1)
    const [a, b] = periodRange(period, p)
    const list = d.loans.filter((l) => l.date >= a && l.date <= b)
    const g = sumOf(list, 'gave'), r = sumOf(list, 'got')
    const lab = period === 'month' ? new Date(a + 'T00:00:00').toLocaleDateString('en-GB', { month: 'short' }) : new Date(a + 'T00:00:00').toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })
    return { key: a, label: lab, value: g + r, tip: `${periodLabel(period, p)}: ${tr('given')} ${pkr(g)}, ${tr('received')} ${pkr(r)}` }
  })
  const sel = person ? d.parties.find((p) => p.id === person) : null

  return (
    <>
      <PageHead title="Loans (lena / dena)" sub={tr('Money you lend or borrow, person by person. Wallet balances update by themselves.')} />
      <div className="kpis kpis-3">
        <div className="kpi kpi-green"><span className="kpi-label">You will get (lena)</span><span className="kpi-value kpi-money pos">{pkr(toGet)}</span><span className="kpi-foot">{people.filter((x) => x.bal > 0).length} {tr('people owe you')}</span></div>
        <div className="kpi kpi-red"><span className="kpi-label">You will give (dena)</span><span className="kpi-value kpi-money neg">{pkr(toGive)}</span><span className="kpi-foot">{people.filter((x) => x.bal < 0).length} {tr('people you owe')}</span></div>
        <div className="kpi"><span className="kpi-label">Net</span><span className="kpi-value kpi-money">{pkr(toGet - toGive)}</span><span className="kpi-foot">{d.parties.length} {tr('people in your khata')}</span></div>
      </div>
      <div className="grid-2 wide-right">
        <div className="stack">
          <NewLoan d={d} onDone={reload} defaultParty={person} />
          <section className="card">
            <div className="card-head"><h2>Hisab</h2><div className="seg">{PERIODS.map((p) => <button key={p.value} type="button" className={period === p.value ? 'on' : ''} onClick={() => setPeriod(p.value)}>{tr(p.label)}</button>)}</div></div>
            <div className="period-nav">
              <button type="button" className="btn btn-sm btn-ghost" onClick={() => setAt(shiftPeriod(period, at, -1))} aria-label="Previous">‹</button>
              <strong>{periodLabel(period, at)}</strong>
              <button type="button" className="btn btn-sm btn-ghost" onClick={() => setAt(shiftPeriod(period, at, 1))} disabled={to >= todayIso()} aria-label="Next">›</button>
            </div>
            <div className="money-row"><span>{tr('Given (diye)')}</span><strong className="neg">{pkr(gave)}</strong></div>
            <div className="money-row"><span>{tr('Received (liye)')}</span><strong className="pos">{pkr(got)}</strong></div>
            <div className="money-row total"><span>{tr('Entries')}</span><strong>{inPeriod.length}</strong></div>
          </section>
        </div>
        <div className="stack">
          <ChartCard title="Loan activity" sub={tr('Given plus received in each period. Tap a bar for the split.')}><ColumnChart rows={cols} fmt={rsShort} label="Loan activity" /></ChartCard>
          {sel ? <Statement d={d} partyId={sel.id} period={period} at={at} onBack={() => setPerson(null)} onChange={reload} canDelete={can.deleteEmployees(role)} />
            : (
              <section className="card table-card">
                <div className="card-head pad"><h2>People</h2></div>
                {people.length === 0 ? <Empty title="No loans yet">{tr('Add the first entry on the left.')}</Empty> : (
                  <table className="table">
                    <thead><tr><th>Person</th><th className="num">Balance</th><th /></tr></thead>
                    <tbody>
                      {people.map(({ p, bal, n }) => (
                        <tr key={p.id} onClick={() => setPerson(p.id)}>
                          <td data-label="Person"><strong>{p.name}</strong><span className="muted block small">{[p.phone, `${n} ${tr('entries')}`].filter(Boolean).join(' · ')}</span></td>
                          <td data-label="Balance" className="num">{bal > 0 ? <Badge tone="green">{tr('Will get')} {pkr(bal)}</Badge> : bal < 0 ? <Badge tone="red">{tr('Will give')} {pkr(-bal)}</Badge> : <Badge>{tr('Settled')}</Badge>}</td>
                          <td className="num"><span className="btn btn-sm btn-ghost">{tr('Hisab')} ›</span></td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )}
              </section>
            )}
        </div>
      </div>
    </>
  )
}

/** One person's account statement for the chosen period: opening, entries with running balance, closing. */
function Statement({ d, partyId, period, at, onBack, onChange, canDelete }: { d: ShopData; partyId: string; period: Period; at: string; onBack: () => void; onChange: () => void; canDelete: boolean }) {
  const { company } = useCompany()
  const [scope, setScope] = useState<'period' | 'all'>('all')
  const p = d.parties.find((x) => x.id === partyId)!
  const [from, to] = scope === 'all' ? ['0000-01-01', '9999-12-31'] : periodRange(period, at)
  const opening = partyBalance(d, partyId, from)
  const list = d.loans.filter((l) => l.party_id === partyId && l.date >= from && l.date <= to)
    .sort((a, b) => a.date.localeCompare(b.date) || (a.created_at ?? '').localeCompare(b.created_at ?? ''))
  let run = opening
  const rows = list.map((l) => { run += (l.direction === 'gave' ? 1 : -1) * Number(l.amount); return { l, run } })
  const closing = run
  const word = (n: number) => (n > 0 ? `${tr('will get')} ${pkr(n)}` : n < 0 ? `${tr('will give')} ${pkr(-n)}` : tr('settled'))
  const text = [`${company.name}: ${tr('Hisab')} ${p.name}`, scope === 'all' ? tr('All entries') : periodLabel(period, at),
    ...(scope === 'all' ? [] : [`${tr('Opening')}: ${pkr(opening)}`]),
    ...rows.map(({ l }) => `${fmtDate(l.date)}  ${l.direction === 'gave' ? tr('Given') : tr('Received')}  ${pkr(l.amount)}${l.note ? ` (${l.note})` : ''}`),
    `${tr('Balance')}: ${closing > 0 ? `${p.name} ${tr('owes')} ${pkr(closing)}` : closing < 0 ? `${tr('We owe')} ${pkr(-closing)}` : tr('settled')}`].join('\n')
  const wa = `https://wa.me/${(p.phone ?? '').replace(/\D/g, '').replace(/^0/, '92')}?text=${encodeURIComponent(text)}`
  return (
    <section className="card table-card statement">
      <div className="card-head pad">
        <div><button type="button" className="link-btn" onClick={onBack}>‹ {tr('All people')}</button><h2>{p.name}</h2>{p.phone && <span className="muted small">{p.phone}</span>}</div>
        <div className="row-gap">
          <div className="seg"><button type="button" className={scope === 'all' ? 'on' : ''} onClick={() => setScope('all')}>{tr('All')}</button><button type="button" className={scope === 'period' ? 'on' : ''} onClick={() => setScope('period')}>{periodLabel(period, at)}</button></div>
          <a className="btn btn-sm btn-ghost" href={wa} target="_blank" rel="noreferrer">WhatsApp</a>
          <button type="button" className="btn btn-sm btn-ghost" onClick={() => window.print()}>{tr('Print')}</button>
        </div>
      </div>
      <div className="statement-sum">
        {scope === 'period' && <div><span>{tr('Opening')}</span><strong>{word(opening)}</strong></div>}
        <div><span>{tr('Given')}</span><strong className="neg">{pkr(sumOf(list, 'gave'))}</strong></div>
        <div><span>{tr('Received')}</span><strong className="pos">{pkr(sumOf(list, 'got'))}</strong></div>
        <div><span>{tr('Balance')}</span><strong className={closing > 0 ? 'pos' : closing < 0 ? 'neg' : ''}>{word(closing)}</strong></div>
      </div>
      {rows.length === 0 ? <Empty title="No entries in this period" /> : (
        <table className="table">
          <thead><tr><th>Date</th><th>Entry</th><th className="num">Amount</th><th className="num">Balance</th><th /></tr></thead>
          <tbody>
            {rows.map(({ l, run }) => (
              <tr key={l.id} className="no-click">
                <td data-label="Date" className="nowrap">{fmtDate(l.date)}</td>
                <td data-label="Entry">{l.direction === 'gave' ? <Badge tone="amber">{tr('Given')}</Badge> : <Badge tone="green">{tr('Received')}</Badge>}
                  <span className="muted block small">{[d.wallets.find((w) => w.id === l.wallet_id)?.name ?? tr('No cash moved'), l.due_date && `${tr('due')} ${fmtDate(l.due_date)}`, l.note].filter(Boolean).join(' · ')}</span>
                  <ReceiptLink companyId={company.id} id={l.receipt_id} /></td>
                <td data-label="Amount" className={'num ' + (l.direction === 'gave' ? 'neg' : 'pos')}>{l.direction === 'gave' ? '-' : '+'} {pkr(l.amount)}</td>
                <td data-label="Balance" className={'num ' + (run > 0 ? 'pos' : run < 0 ? 'neg' : '')}><strong>{run < 0 ? '- ' : ''}{pkr(Math.abs(run))}</strong></td>
                <td className="num">{canDelete && <ConfirmButton className="btn btn-sm btn-danger-ghost" label="×" confirmLabel="Delete?" onConfirm={async () => { await t.remove('shop_loans', l.id); onChange() }} />}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </section>
  )
}

function NewLoan({ d, onDone, defaultParty }: { d: ShopData; onDone: () => void; defaultParty: string | null }) {
  const { company } = useCompany()
  const act = d.wallets.filter((w) => w.active)
  const blank = { party: defaultParty ?? '', newName: '', newPhone: '', direction: 'gave' as Loan['direction'], amount: '' as number | '', wallet_id: cashWallet(d)?.id ?? '', date: todayIso(), due_date: '', note: '' }
  const [f, setF] = useState(blank)
  const [receipt, setReceipt] = useState<string | null>(null)
  const [msg, setMsg] = useState('')
  const [ok, setOk] = useState('')
  const party = f.party || defaultParty || ''
  const isNew = party === '' || party === 'new'
  async function save(e: FormEvent) {
    e.preventDefault(); setMsg(''); setOk('')
    try {
      let pid = party
      if (isNew) {
        const name = f.newName.trim()
        if (!name) { setMsg(tr('Enter the person’s name.')); return }
        const found = d.parties.find((p) => p.name.toLowerCase() === name.toLowerCase())
        pid = found ? found.id : (await t.insert<{ id: string }>('shop_parties', company.id, [{ name, phone: f.newPhone.trim() || null, active: true }]))[0].id
      }
      const receipt_id = await saveReceipt(company.id, receipt)
      await t.insert('shop_loans', company.id, [{ party_id: pid, direction: f.direction, amount: Number(f.amount), wallet_id: f.wallet_id || null, date: f.date, due_date: f.due_date || null, note: f.note.trim() || null, receipt_id }])
      setOk(`${f.direction === 'gave' ? tr('Given') : tr('Received')} ${pkr(Number(f.amount))} ${tr('saved')}.`)
      setF({ ...blank, party: pid, direction: f.direction, wallet_id: f.wallet_id, date: f.date }); setReceipt(null)
      onDone()
    } catch (er) { setMsg(/shop_parties|shop_loans|relation|schema cache/i.test(errMsg(er)) ? tr('Loans are not switched on yet. Bhulan needs to run database step 0013.') : errMsg(er)) }
  }
  return (
    <section className="card">
      <h2>New entry</h2>
      {msg && <Alert>{msg}</Alert>}
      {ok && <Alert kind="ok">{ok}</Alert>}
      <form onSubmit={save} className="stack">
        <div className="seg seg-2">
          <button type="button" className={f.direction === 'gave' ? 'on' : ''} onClick={() => setF({ ...f, direction: 'gave' })}>{tr('I gave (diye)')}</button>
          <button type="button" className={f.direction === 'got' ? 'on' : ''} onClick={() => setF({ ...f, direction: 'got' })}>{tr('I got (liye)')}</button>
        </div>
        <p className="muted small">{f.direction === 'gave' ? tr('Money left the shop: you lent it, or paid back money you borrowed.') : tr('Money came in: they paid you back, or you borrowed it.')}</p>
        <div className="form-grid tight">
          <Field label="Person" span>
            <select value={party || 'new'} onChange={(e) => setF({ ...f, party: e.target.value })}>
              <option value="new">+ {tr('New person')}</option>
              {d.parties.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
            </select>
          </Field>
          {isNew && <>
            <Field label="Name"><input value={f.newName} onChange={(e) => setF({ ...f, newName: e.target.value })} placeholder="e.g. Bilal (mobile shop)" /></Field>
            <Field label="Mobile" hint="Optional"><input value={f.newPhone} onChange={(e) => setF({ ...f, newPhone: e.target.value })} inputMode="tel" placeholder="03xx xxxxxxx" /></Field>
          </>}
          <Field label="Amount (PKR)"><input type="number" min={1} step="0.01" required value={f.amount} onChange={(e) => setF({ ...f, amount: e.target.value === '' ? '' : Number(e.target.value) })} /></Field>
          <Field label="Wallet"><select value={f.wallet_id} onChange={(e) => setF({ ...f, wallet_id: e.target.value })}><option value="">{tr('No cash moved')}</option>{act.map((w) => <option key={w.id} value={w.id}>{w.name}</option>)}</select></Field>
          <Field label="Date"><input type="date" required value={f.date} onChange={(e) => setF({ ...f, date: e.target.value })} /></Field>
          <Field label="Due date" hint="Optional"><input type="date" value={f.due_date} onChange={(e) => setF({ ...f, due_date: e.target.value })} /></Field>
          <Field label="Note" span><input value={f.note} onChange={(e) => setF({ ...f, note: e.target.value })} placeholder="e.g. for shop rent" /></Field>
        </div>
        <ReceiptInput value={receipt} onChange={setReceipt} />
        <button className="btn btn-primary btn-block">Save</button>
      </form>
    </section>
  )
}
