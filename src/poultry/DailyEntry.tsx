import { useEffect, useState, type FormEvent } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { errMsg, fmtDate } from '../lib/format'
import { useCompany } from '../lib/session'
import { useLoad } from '../lib/useLoad'
import { Alert, Badge, Empty, Field, PageHead, Spinner } from '../components/ui'
import { ageDays, ageLabel, flockStats, loadFarm, n0, shedName, stock, t, todayIso, type Daily, type FarmData, type Flock } from './data'

type Form = {
  mortality: number | ''; culls: number | ''; feed_item_id: string; feed_units: number | ''; water_l: number | ''
  avg_weight_g: number | ''; eggs_a: number | ''; eggs_b: number | ''; eggs_broken: number | ''; temp_c: number | ''; notes: string
}
const num = (v: number | '') => (v === '' ? 0 : Number(v))
const opt = (v: number | '') => (v === '' ? null : Number(v))

export default function DailyEntry() {
  const { company } = useCompany()
  const cid = company.id
  const [params, setParams] = useSearchParams()
  const { data, error, loading, reload } = useLoad(() => loadFarm(cid), [cid])
  const [date, setDate] = useState(params.get('date') || todayIso())
  if (loading && !data) return <Spinner />
  if (error) return <Alert>{error}</Alert>
  const d = data!
  const active = d.flocks.filter((f) => f.status === 'active')
  const fid = params.get('flock') || ''
  const flock = active.find((f) => f.id === fid) ?? d.flocks.find((f) => f.id === fid)

  return (
    <>
      <PageHead title="Daily entry" sub="Deaths, feed, water, weight and eggs for each shed" />
      <div className="filters">
        <input type="date" className="w-auto" value={date} max={todayIso()} onChange={(e) => setDate(e.target.value)} />
        <div className="filter-note">{active.filter((f) => d.daily.some((r) => r.flock_id === f.id && r.date === date)).length} of {active.length} flocks done for {fmtDate(date)}</div>
      </div>
      {active.length === 0 && <Empty title="No active flocks"><Link to="/flocks">Place a flock first</Link></Empty>}
      <div className="flock-picks">
        {active.map((f) => {
          const done = d.daily.some((r) => r.flock_id === f.id && r.date === date)
          return (
            <button key={f.id} className={'flock-pick' + (f.id === flock?.id ? ' on' : '')} onClick={() => setParams({ flock: f.id })}>
              <strong>{f.code}</strong>
              <span className="muted small">{shedName(d, f.shed_id)} · {ageLabel(ageDays(f, date))}</span>
              {done ? <Badge tone="green">Done</Badge> : <Badge tone="amber">Pending</Badge>}
            </button>
          )
        })}
      </div>
      {flock && <EntryForm key={flock.id + date} d={d} flock={flock} date={date} onSaved={reload} />}
    </>
  )
}

function EntryForm({ d, flock, date, onSaved }: { d: FarmData; flock: Flock; date: string; onSaved: () => void }) {
  const { company } = useCompany()
  const cid = company.id
  const existing = d.daily.find((r) => r.flock_id === flock.id && r.date === date)
  const prev = [...d.daily].reverse().find((r) => r.flock_id === flock.id && r.date < date)
  const feeds = stock(d).filter((s) => s.item.category === 'feed')
  const blank = (r?: Daily): Form => ({
    mortality: r?.mortality ?? '', culls: r?.culls ?? '', feed_item_id: r?.feed_item_id ?? prev?.feed_item_id ?? feeds[0]?.item.id ?? '',
    feed_units: r?.feed_units ?? '', water_l: r?.water_l ?? '', avg_weight_g: r?.avg_weight_g ?? '',
    eggs_a: r?.eggs_a ?? '', eggs_b: r?.eggs_b ?? '', eggs_broken: r?.eggs_broken ?? '', temp_c: r?.temp_c ?? '', notes: r?.notes ?? '',
  })
  const [f, setF] = useState<Form>(blank(existing))
  const [msg, setMsg] = useState<{ kind: 'ok' | 'error'; text: string } | null>(null)
  const [busy, setBusy] = useState(false)
  useEffect(() => { setMsg(null) }, [flock.id, date])
  const s = flockStats(flock, d, date)
  const age = ageDays(flock, date)
  const item = d.items.find((i) => i.id === f.feed_item_id)
  const kg = num(f.feed_units) * Number(item?.kg_per_unit ?? 1)
  const inStore = feeds.find((x) => x.item.id === f.feed_item_id)
  const oldMove = existing ? d.moves.find((m) => m.daily_id === existing.id) : undefined
  const available = (inStore?.qty ?? 0) + (oldMove ? -Number(oldMove.qty) : 0)
  const layer = flock.kind === 'layer'
  const dueToday = d.health.filter((h) => h.flock_id === flock.id && !h.done_on && h.due_on <= date)
  const set = (k: keyof Form) => (e: { target: { value: string } }) => setF({ ...f, [k]: k === 'feed_item_id' || k === 'notes' ? e.target.value : e.target.value === '' ? '' : Number(e.target.value) })

  async function save(e: FormEvent) {
    e.preventDefault(); setMsg(null)
    if (num(f.feed_units) > available + 1e-9) { setMsg({ kind: 'error', text: `Only ${n0(available)} ${item?.unit ?? 'units'} of ${item?.name} in the store. Add the purchase in Store first.` }); return }
    setBusy(true)
    try {
      const row = {
        flock_id: flock.id, date, mortality: num(f.mortality), culls: num(f.culls), feed_item_id: f.feed_item_id || null,
        feed_units: num(f.feed_units), feed_kg: kg, water_l: opt(f.water_l), avg_weight_g: opt(f.avg_weight_g),
        eggs_a: layer ? num(f.eggs_a) : 0, eggs_b: layer ? num(f.eggs_b) : 0, eggs_broken: layer ? num(f.eggs_broken) : 0,
        temp_c: opt(f.temp_c), notes: f.notes || null,
      }
      let id = existing?.id
      if (id) await t.update('flock_daily', id, row)
      else id = (await t.insert<Daily>('flock_daily', cid, [row]))[0].id
      // Feed used comes out of the store, linked to this daily record.
      if (num(f.feed_units) > 0 && f.feed_item_id) {
        await t.upsert('store_moves', cid, [{ item_id: f.feed_item_id, date, qty: -num(f.feed_units), rate: inStore?.avgRate ?? 0, flock_id: flock.id, daily_id: id, note: `Feed for ${flock.code}` }], ['daily_id'])
      } else if (oldMove) await t.remove('store_moves', oldMove.id)
      setMsg({ kind: 'ok', text: `Saved for ${flock.code}, ${fmtDate(date)}.` })
      onSaved()
    } catch (er) { setMsg({ kind: 'error', text: errMsg(er) }) }
    setBusy(false)
  }

  return (
    <form onSubmit={save} className="card stack entry-card">
      <div className="card-head">
        <h2>{flock.code} · {ageLabel(age)}</h2>
        <span className="muted">{n0(s.live)} birds alive · mortality {s.mortalityPct.toFixed(1)}%{prev ? ` · last entry ${fmtDate(prev.date)}` : ''}</span>
      </div>
      {existing && <Alert kind="info">Already entered for this day. Saving will update it.</Alert>}
      {dueToday.length > 0 && <Alert kind="info"><strong>Health task due:</strong> {dueToday.map((h) => h.name).join(', ')}. <Link to={`/flocks/${flock.id}?tab=health`}>Mark done</Link></Alert>}
      <div className="entry-grid">
        <Field label="Deaths"><input className="big-input" inputMode="numeric" type="number" min={0} value={f.mortality} onChange={set('mortality')} placeholder="0" /></Field>
        <Field label="Culled (removed)"><input className="big-input" inputMode="numeric" type="number" min={0} value={f.culls} onChange={set('culls')} placeholder="0" /></Field>
        <Field label={`Feed used (${item?.unit ?? 'bags'})`} hint={item ? `${n0(available)} ${item.unit} in store${kg ? ` · ${n0(kg)} kg` : ''}` : undefined}>
          <input className="big-input" inputMode="decimal" type="number" min={0} step="0.5" value={f.feed_units} onChange={set('feed_units')} placeholder="0" />
        </Field>
        <Field label="Feed type">
          <select value={f.feed_item_id} onChange={set('feed_item_id')}>
            {feeds.map((x) => <option key={x.item.id} value={x.item.id}>{x.item.name}</option>)}
          </select>
        </Field>
        <Field label="Water (litres)"><input inputMode="numeric" type="number" min={0} value={f.water_l} onChange={set('water_l')} /></Field>
        {!layer && <Field label="Avg weight (grams)" hint="Weigh a sample once a week"><input inputMode="numeric" type="number" min={0} value={f.avg_weight_g} onChange={set('avg_weight_g')} /></Field>}
        {layer && <>
          <Field label="Eggs grade A"><input className="big-input" inputMode="numeric" type="number" min={0} value={f.eggs_a} onChange={set('eggs_a')} placeholder="0" /></Field>
          <Field label="Eggs grade B / small"><input className="big-input" inputMode="numeric" type="number" min={0} value={f.eggs_b} onChange={set('eggs_b')} placeholder="0" /></Field>
          <Field label="Broken eggs"><input inputMode="numeric" type="number" min={0} value={f.eggs_broken} onChange={set('eggs_broken')} placeholder="0" /></Field>
        </>}
        <Field label="Shed temp (°C)"><input inputMode="decimal" type="number" step="0.1" value={f.temp_c} onChange={set('temp_c')} /></Field>
        <Field label="Notes" span><input value={f.notes} onChange={set('notes')} placeholder="e.g. birds sneezing, light failure at night" /></Field>
      </div>
      {layer && (num(f.eggs_a) + num(f.eggs_b) + num(f.eggs_broken)) > 0 && (
        <p className="muted">Total {n0(num(f.eggs_a) + num(f.eggs_b) + num(f.eggs_broken))} eggs · {((num(f.eggs_a) + num(f.eggs_b) + num(f.eggs_broken)) / Math.max(1, s.live) * 100).toFixed(1)}% lay · {(num(f.eggs_a) + num(f.eggs_b)) / 30 | 0} trays</p>
      )}
      {msg && <Alert kind={msg.kind}>{msg.text}</Alert>}
      <div className="sticky-actions"><button className="btn btn-primary btn-block btn-xl" disabled={busy}>{busy ? 'Saving…' : existing ? 'Update entry' : 'Save entry'}</button></div>
    </form>
  )
}
