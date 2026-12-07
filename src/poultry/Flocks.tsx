import { useState, type FormEvent } from 'react'
import { useNavigate } from 'react-router-dom'
import { errMsg, fmtDate, pkr } from '../lib/format'
import { useCompany } from '../lib/session'
import { useLoad } from '../lib/useLoad'
import { can } from '../lib/types'
import { Alert, Badge, ConfirmButton, Empty, Field, PageHead, Spinner } from '../components/ui'
import { ageLabel, flockStats, loadFarm, n0, scheduleFor, shedName, t, todayIso, type FarmData, type Flock } from './data'

export default function Flocks() {
  const { company } = useCompany()
  const cid = company.id
  const nav = useNavigate()
  const [tab, setTab] = useState<'active' | 'closed' | 'new' | 'sheds'>('active')
  const { data, error, loading, reload } = useLoad(() => loadFarm(cid), [cid])
  if (loading && !data) return <Spinner />
  if (error) return <Alert>{error}</Alert>
  const d = data!
  const list = d.flocks.filter((f) => f.status === (tab === 'closed' ? 'closed' : 'active'))

  return (
    <>
      <PageHead title="Flocks" sub="Every batch of birds from placement to sale"
        actions={<button className="btn btn-primary" onClick={() => setTab('new')}>+ New flock</button>} />
      <div className="tabs">
        {([['active', `Active (${d.flocks.filter((f) => f.status === 'active').length})`], ['closed', 'Closed'], ['new', 'New flock'], ['sheds', 'Farms & sheds']] as const).map(([k, l]) => (
          <button key={k} className={tab === k ? 'on' : ''} onClick={() => setTab(k)}>{l}</button>
        ))}
      </div>
      {(tab === 'active' || tab === 'closed') && (
        <section className="card table-card">
          {list.length === 0 ? <Empty title={tab === 'active' ? 'No active flocks' : 'No closed flocks yet'}>Add a flock when chicks arrive.</Empty> : (
            <table className="table">
              <thead><tr><th>Flock</th><th>Shed</th><th className="num">Age</th><th className="num">Birds</th><th className="num">Mortality</th><th className="num">{tab === 'active' ? 'FCR / lay' : 'Profit'}</th></tr></thead>
              <tbody>
                {list.map((f) => {
                  const s = flockStats(f, d)
                  return (
                    <tr key={f.id} onClick={() => nav(`/flocks/${f.id}`)}>
                      <td><strong>{f.code}</strong> <Badge tone={f.kind === 'broiler' ? 'navy' : 'green'}>{f.kind === 'broiler' ? 'Broiler' : 'Layer'}</Badge><span className="muted block small">{f.breed || '-'} · placed {fmtDate(f.placed_on)}</span></td>
                      <td data-label="Shed">{shedName(d, f.shed_id)}</td>
                      <td data-label="Age" className="num">{ageLabel(s.age)}</td>
                      <td data-label="Birds" className="num">{n0(tab === 'active' ? s.live : f.birds_placed)}<span className="muted block small">of {n0(f.birds_placed)}</span></td>
                      <td data-label="Mortality" className="num"><span className={s.mortalityPct > 5 ? 'neg' : ''}>{s.mortalityPct.toFixed(1)}%</span></td>
                      <td data-label={tab === 'active' ? 'FCR / lay' : 'Profit'} className="num">
                        {tab === 'closed' ? <strong className={s.profit >= 0 ? 'pos' : 'neg'}>{pkr(s.profit)}</strong>
                          : f.kind === 'broiler' ? (s.fcr ? s.fcr.toFixed(2) : '-') : (s.layPct != null ? `${s.layPct.toFixed(0)}% lay` : '-')}
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          )}
        </section>
      )}
      {tab === 'new' && <NewFlock d={d} onDone={(id) => { reload(); nav(`/flocks/${id}`) }} />}
      {tab === 'sheds' && <Sheds d={d} onDone={reload} />}
    </>
  )
}

function NewFlock({ d, onDone }: { d: FarmData; onDone: (id: string) => void }) {
  const { company } = useCompany()
  const cid = company.id
  const yr = new Date().getFullYear() % 100
  const [f, setF] = useState({
    kind: 'broiler' as Flock['kind'], code: '', shed_id: d.sheds[0]?.id ?? '', breed: 'Ross 308', placed_on: todayIso(),
    birds_placed: '' as number | '', age_at_placement_days: 1, chick_rate: '' as number | '', supplier: '', notes: '',
  })
  const [schedule, setSchedule] = useState(true)
  const [msg, setMsg] = useState('')
  const [busy, setBusy] = useState(false)
  const nextCode = (kind: Flock['kind']) => {
    const p = kind === 'broiler' ? 'BR' : 'LY'
    const nums = d.flocks.filter((x) => x.code.startsWith(p)).map((x) => Number(x.code.replace(/\D/g, '')) || 0)
    return `${p}-${Math.max(yr * 100, ...nums) + 1}`
  }
  const code = f.code || nextCode(f.kind)
  const busyShed = d.flocks.find((x) => x.status === 'active' && x.shed_id && x.shed_id === f.shed_id)
  const preview = scheduleFor({ kind: f.kind, placed_on: f.placed_on, age_at_placement_days: Number(f.age_at_placement_days) || 1 })

  async function save(e: FormEvent) {
    e.preventDefault(); setMsg(''); setBusy(true)
    try {
      const [row] = await t.insert<Flock>('poultry_flocks', cid, [{
        ...f, code, shed_id: f.shed_id || null, birds_placed: Number(f.birds_placed), chick_rate: Number(f.chick_rate) || 0,
        age_at_placement_days: Number(f.age_at_placement_days) || 1, status: 'active',
      }])
      if (schedule && preview.length) await t.insert('flock_health', cid, preview.map((p) => ({ ...p, flock_id: row.id })))
      onDone(row.id)
    } catch (er) { setMsg(errMsg(er)); setBusy(false) }
  }

  return (
    <div className="grid-2 wide-left">
      <section className="card">
        <h2>Place a new flock</h2>
        {msg && <Alert>{msg}</Alert>}
        <form onSubmit={save} className="stack">
          <div className="seg">
            <button type="button" className={f.kind === 'broiler' ? 'on' : ''} onClick={() => setF({ ...f, kind: 'broiler', breed: 'Ross 308', age_at_placement_days: 1 })}>Broilers (meat)</button>
            <button type="button" className={f.kind === 'layer' ? 'on' : ''} onClick={() => setF({ ...f, kind: 'layer', breed: 'Hy-Line Brown', age_at_placement_days: 1 })}>Layers (eggs)</button>
          </div>
          <div className="form-grid tight">
            <Field label="Flock code"><input value={code} onChange={(e) => setF({ ...f, code: e.target.value })} /></Field>
            <Field label="Shed">
              <select value={f.shed_id} onChange={(e) => setF({ ...f, shed_id: e.target.value })}>
                <option value="">No shed</option>
                {d.sheds.map((s) => <option key={s.id} value={s.id}>{s.farm_name} · {s.name}</option>)}
              </select>
            </Field>
            <Field label="Breed"><input value={f.breed} onChange={(e) => setF({ ...f, breed: e.target.value })} /></Field>
            <Field label="Date placed"><input type="date" required value={f.placed_on} onChange={(e) => setF({ ...f, placed_on: e.target.value })} /></Field>
            <Field label="Birds placed"><input type="number" min={1} required value={f.birds_placed} onChange={(e) => setF({ ...f, birds_placed: e.target.value === '' ? '' : Number(e.target.value) })} /></Field>
            <Field label="Age at placement (days)" hint={f.kind === 'layer' ? 'e.g. 120 for ready-to-lay pullets' : 'Day-old chicks = 1'}>
              <input type="number" min={1} value={f.age_at_placement_days} onChange={(e) => setF({ ...f, age_at_placement_days: Number(e.target.value) })} />
            </Field>
            <Field label={f.kind === 'layer' ? 'Rate per bird (PKR)' : 'Chick rate (PKR)'}><input type="number" min={0} step="0.01" required value={f.chick_rate} onChange={(e) => setF({ ...f, chick_rate: e.target.value === '' ? '' : Number(e.target.value) })} /></Field>
            <Field label="Supplier / hatchery"><input value={f.supplier} onChange={(e) => setF({ ...f, supplier: e.target.value })} placeholder="e.g. Big Bird Hatchery" /></Field>
          </div>
          {busyShed && <Alert kind="info">{busyShed.code} is still active in this shed. Close it first if the shed is now empty.</Alert>}
          {f.birds_placed && f.chick_rate ? <p className="muted">Chick cost: <strong>{pkr(Number(f.birds_placed) * Number(f.chick_rate))}</strong></p> : null}
          <label className="check"><input type="checkbox" checked={schedule} onChange={(e) => setSchedule(e.target.checked)} /> Add the standard vaccination and medicine schedule ({preview.length} tasks)</label>
          <button className="btn btn-primary btn-block" disabled={busy}>{busy ? 'Saving…' : 'Save flock'}</button>
        </form>
      </section>
      <section className="card">
        <h2>Health schedule that will be added</h2>
        <p className="muted small">A common starting schedule for Pakistan. Ask your vet to confirm; you can change or add tasks on the flock page.</p>
        <ul className="alert-list">
          {preview.slice(0, 14).map((p, i) => (
            <li key={i}><div><div><strong>{p.name}</strong><span className="muted">{p.method}</span></div><Badge tone={p.kind === 'vaccine' ? 'navy' : 'grey'}>{fmtDate(p.due_on)}</Badge></div></li>
          ))}
        </ul>
      </section>
    </div>
  )
}

function Sheds({ d, onDone }: { d: FarmData; onDone: () => void }) {
  const { company, role } = useCompany()
  const cid = company.id
  const [f, setF] = useState({ farm_name: d.sheds[0]?.farm_name ?? '', name: '', capacity: '' as number | '' })
  const [msg, setMsg] = useState('')
  async function add(e: FormEvent) {
    e.preventDefault(); setMsg('')
    try { await t.insert('poultry_sheds', cid, [{ ...f, capacity: f.capacity === '' ? null : Number(f.capacity) }]); setF({ ...f, name: '', capacity: '' }); onDone() }
    catch (er) { setMsg(errMsg(er)) }
  }
  return (
    <div className="grid-2 wide-left">
      <section className="card table-card">
        {d.sheds.length === 0 ? <Empty title="No sheds yet" /> : (
          <table className="table">
            <thead><tr><th>Farm</th><th>Shed</th><th className="num">Capacity</th><th>Now</th><th /></tr></thead>
            <tbody>
              {d.sheds.map((s) => {
                const now = d.flocks.find((x) => x.status === 'active' && x.shed_id === s.id)
                return (
                  <tr key={s.id} className="no-click">
                    <td data-label="Farm">{s.farm_name}</td>
                    <td data-label="Shed"><strong>{s.name}</strong></td>
                    <td data-label="Capacity" className="num">{s.capacity ? n0(s.capacity) : '-'}</td>
                    <td data-label="Now">{now ? <Badge tone="green">{now.code}</Badge> : <Badge>Empty</Badge>}</td>
                    <td className="num">{can.deleteEmployees(role) && !now && <ConfirmButton className="btn btn-sm btn-danger-ghost" label="×" confirmLabel="Delete?" onConfirm={async () => { try { await t.remove('poultry_sheds', s.id); onDone() } catch (er) { setMsg(errMsg(er)) } }} />}</td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        )}
      </section>
      <section className="card">
        <h2>Add a shed</h2>
        {msg && <Alert>{msg}</Alert>}
        <form onSubmit={add} className="stack">
          <Field label="Farm name"><input required list="farms" value={f.farm_name} onChange={(e) => setF({ ...f, farm_name: e.target.value })} placeholder="e.g. Raiwind Farm" />
            <datalist id="farms">{[...new Set(d.sheds.map((s) => s.farm_name))].map((n) => <option key={n} value={n} />)}</datalist></Field>
          <div className="form-grid tight">
            <Field label="Shed name"><input required value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} placeholder="e.g. Shed 4" /></Field>
            <Field label="Capacity (birds)"><input type="number" min={1} value={f.capacity} onChange={(e) => setF({ ...f, capacity: e.target.value === '' ? '' : Number(e.target.value) })} /></Field>
          </div>
          <button className="btn btn-primary btn-block">Add shed</button>
        </form>
      </section>
    </div>
  )
}
