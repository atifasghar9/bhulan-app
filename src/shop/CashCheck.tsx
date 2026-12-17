import { useState, type FormEvent } from 'react'
import { errMsg, fmtDate, pkr } from '../lib/format'
import { useCompany } from '../lib/session'
import { useLoad } from '../lib/useLoad'
import { Alert, Badge, Empty, Field, PageHead, Spinner } from '../components/ui'
import { tr } from '../i18n'
import { WalletSetup } from './Wallets'
import { addDays, balance, cashWallet, loadShop, movements, signed, t, todayIso } from './data'

/** End-of-day cash check: what should be in the drawer, what is, and the difference. */
export default function CashCheck() {
  const { company } = useCompany()
  const { data, error, loading, reload } = useLoad(() => loadShop(company.id), [company.id])
  const [day, setDay] = useState(todayIso())
  const [wid, setWid] = useState('')
  const [counted, setCounted] = useState<number | ''>('')
  const [note, setNote] = useState('')
  const [fix, setFix] = useState(true)
  const [msg, setMsg] = useState('')
  const [ok, setOk] = useState('')
  if (loading && !data) return <Spinner />
  if (error) return <Alert>{error}</Alert>
  const d = data!
  if (!d.wallets.length) return <><PageHead title="Cash check" /><WalletSetup onDone={reload} /></>
  const w = d.wallets.find((x) => x.id === wid) ?? cashWallet(d) ?? d.wallets[0]
  const opening = balance(d, w, addDays(day, -1))
  const expected = balance(d, w, day)
  const todays = movements(d, w.id, day).filter((m) => m.date === day)
  // Group the day's movements so the owner can see where the cash came from and went.
  const groups = new Map<string, number>()
  for (const m of todays) {
    const key = m.label.startsWith('Sale:') ? 'Sales' : m.label.includes('expense:') ? (m.label.startsWith('Home') ? 'Home expenses' : 'Shop expenses') : m.delta >= 0 ? `${m.label} (in)` : `${m.label} (out)`
    groups.set(key, (groups.get(key) ?? 0) + m.delta)
  }
  const diff = counted === '' ? 0 : Number(counted) - expected
  const prev = d.closes.find((c) => c.wallet_id === w.id && c.date === day)

  async function save(e: FormEvent) {
    e.preventDefault(); setMsg(''); setOk('')
    try {
      await t.upsert('shop_day_close', company.id, [{ wallet_id: w.id, date: day, expected, counted: Number(counted), note: note.trim() || null }], ['company_id', 'wallet_id', 'date'])
      if (fix && diff) await t.insert('shop_txns', company.id, [{ date: day, kind: 'adjust', wallet_id: w.id, wallet_delta: diff, other_delta: 0, amount: Math.abs(diff), fee: 0, commission: 0, note: `${tr('Cash check')}: ${diff > 0 ? tr('extra') : tr('short')}${note.trim() ? ' · ' + note.trim() : ''}`, source: 'manual' }])
      setOk(diff === 0 ? tr('Saved. The cash matches.') : `${tr('Saved.')} ${diff > 0 ? tr('Extra') : tr('Short')} ${pkr(Math.abs(diff))}${fix ? ' ' + tr('and the balance was corrected.') : '.'}`)
      setCounted(''); setNote(''); reload()
    } catch (er) { setMsg(errMsg(er)) }
  }
  const history = d.closes.filter((c) => c.wallet_id === w.id).slice(0, 30)
  return (
    <>
      <PageHead title="Cash check" sub={tr('Count the cash at closing time and compare it with what Bhulan expects.')} actions={<>
        <select value={w.id} onChange={(e) => setWid(e.target.value)} className="w-auto">{d.wallets.filter((x) => x.active).map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}</select>
        <input type="date" value={day} max={todayIso()} onChange={(e) => setDay(e.target.value || todayIso())} className="w-auto" aria-label="Date" />
      </>} />
      <div className="grid-2">
        <section className="card">
          <h2>{tr('Expected')} {w.name}: {fmtDate(day)}</h2>
          <div className="money-row"><span>{tr('Opening (end of previous day)')}</span><strong>{pkr(opening)}</strong></div>
          {[...groups.entries()].map(([k, v]) => <div key={k} className="money-row"><span>{tr(k)}</span><strong className={v >= 0 ? 'pos' : 'neg'}>{signed(v)}</strong></div>)}
          {groups.size === 0 && <p className="muted small">{tr('No entries on this day.')}</p>}
          <div className="money-row total"><span>{tr('Should be in hand')}</span><strong>{pkr(expected)}</strong></div>
        </section>
        <section className="card">
          <h2>Counted</h2>
          {prev && <Alert kind="info">{tr('Already checked')}: {tr('counted')} {pkr(prev.counted)}, {tr('expected')} {pkr(prev.expected)}. {tr('Saving again replaces it.')}</Alert>}
          {msg && <Alert>{msg}</Alert>}
          {ok && <Alert kind="ok">{ok}</Alert>}
          <form onSubmit={save} className="stack">
            <Field label="Cash counted (PKR)"><input type="number" min={0} step="0.01" required value={counted} onChange={(e) => setCounted(e.target.value === '' ? '' : Number(e.target.value))} /></Field>
            {counted !== '' && (
              <div className={'cash-result ' + (diff === 0 ? 'ok' : diff > 0 ? 'extra' : 'short')}>
                {diff === 0 ? tr('Matches exactly') : `${diff > 0 ? tr('Extra') : tr('Short')} ${pkr(Math.abs(diff))}`}
              </div>
            )}
            <Field label="Note" hint="Optional, e.g. why it is short"><input value={note} onChange={(e) => setNote(e.target.value)} /></Field>
            <label className="check"><input type="checkbox" checked={fix} onChange={(e) => setFix(e.target.checked)} /> {tr('Correct the balance to the counted amount')}</label>
            <button className="btn btn-primary btn-block">Save cash check</button>
          </form>
        </section>
      </div>
      <section className="card table-card">
        <div className="card-head pad"><h2>Past checks</h2></div>
        {history.length === 0 ? <Empty title="No cash checks yet" /> : (
          <table className="table">
            <thead><tr><th>Date</th><th className="num">Expected</th><th className="num">Counted</th><th className="num">Difference</th></tr></thead>
            <tbody>
              {history.map((c) => {
                const df = Number(c.counted) - Number(c.expected)
                return (
                  <tr key={c.id} className="no-click">
                    <td data-label="Date">{fmtDate(c.date)}{c.note && <span className="muted block small">{c.note}</span>}</td>
                    <td data-label="Expected" className="num">{pkr(c.expected)}</td>
                    <td data-label="Counted" className="num">{pkr(c.counted)}</td>
                    <td data-label="Difference" className="num">{df === 0 ? <Badge tone="green">{tr('OK')}</Badge> : <span className={df > 0 ? 'pos' : 'neg'}>{signed(df)}</span>}</td>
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
