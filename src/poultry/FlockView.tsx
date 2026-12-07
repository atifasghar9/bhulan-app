import { useState, type FormEvent } from 'react'
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { errMsg, fmtDate, pkr } from '../lib/format'
import { useCompany } from '../lib/session'
import { useLoad } from '../lib/useLoad'
import { can } from '../lib/types'
import { Alert, Badge, ConfirmButton, Empty, PageHead, Spinner } from '../components/ui'
import { ageDays, ageLabel, flockStats, loadFarm, n0, shedName, t, todayIso, SALE_KINDS, type FarmData, type Flock } from './data'
import { HealthList } from './Health'

type Tab = 'overview' | 'daily' | 'health' | 'sales'

export default function FlockView() {
  const { id } = useParams()
  const { company, role } = useCompany()
  const cid = company.id
  const nav = useNavigate()
  const [params, setParams] = useSearchParams()
  const tab = (params.get('tab') as Tab) || 'overview'
  const { data, error, loading, reload } = useLoad(() => loadFarm(cid), [cid])
  if (loading && !data) return <Spinner />
  if (error) return <Alert>{error}</Alert>
  const d = data!
  const f = d.flocks.find((x) => x.id === id)
  if (!f) return <Empty title="Flock not found"><Link to="/flocks">Back to flocks</Link></Empty>
  const s = flockStats(f, d)
  const layer = f.kind === 'layer'

  return (
    <>
      <div className="crumbs"><Link to="/flocks">Flocks</Link> / {f.code}</div>
      <PageHead title={`${f.code} · ${layer ? 'Layers' : 'Broilers'}`}
        sub={<>{shedName(d, f.shed_id)} · {f.breed || '-'} · placed {fmtDate(f.placed_on)} · {f.status === 'active' ? <Badge tone="green">Active, {ageLabel(s.age)}</Badge> : <Badge>Closed {fmtDate(f.closed_on)}</Badge>}</>}
        actions={f.status === 'active' ? <>
          <Link to={`/sales?flock=${f.id}`} className="btn btn-ghost">Record sale</Link>
          <Link to={`/daily?flock=${f.id}`} className="btn btn-primary">Daily entry</Link>
        </> : undefined} />
      <div className="kpis">
        <div className="kpi"><span className="kpi-label">Birds alive</span><span className="kpi-value">{n0(s.live)}</span><span className="kpi-foot">{n0(f.birds_placed)} placed · {n0(s.sold)} sold</span></div>
        <div className={'kpi' + (s.mortalityPct > 5 ? ' kpi-red' : '')}><span className="kpi-label">Mortality</span><span className="kpi-value">{s.mortalityPct.toFixed(1)}%</span><span className="kpi-foot">{n0(s.mortality)} died · {n0(s.deaths - s.mortality)} culled</span></div>
        {layer
          ? <div className="kpi"><span className="kpi-label">Production</span><span className="kpi-value">{s.layPct != null ? `${s.layPct.toFixed(0)}%` : '-'}</span><span className="kpi-foot">{n0(s.eggs)} eggs so far</span></div>
          : <div className="kpi"><span className="kpi-label">FCR</span><span className="kpi-value">{s.fcr ? s.fcr.toFixed(2) : '-'}</span><span className="kpi-foot">{n0(s.feedKg)} kg feed · {s.weightG ? `${n0(s.weightG)} g avg` : 'no weight yet'}</span></div>}
        <div className={'kpi' + (s.profit < 0 ? ' kpi-amber' : '')}><span className="kpi-label">{f.status === 'active' ? 'Profit so far' : 'Final profit'}</span><span className={'kpi-value kpi-money ' + (s.profit >= 0 ? 'pos' : 'neg')}>{pkr(s.profit)}</span><span className="kpi-foot">{pkr(s.revenue)} sales − {pkr(s.cost.total)} cost</span></div>
      </div>
      <div className="tabs">
        {([['overview', 'Costing'], ['daily', 'Daily log'], ['health', 'Vaccines & medicine'], ['sales', 'Sales']] as [Tab, string][]).map(([k, l]) => (
          <button key={k} className={tab === k ? 'on' : ''} onClick={() => setParams({ tab: k })}>{l}</button>
        ))}
      </div>
      {tab === 'overview' && <Overview d={d} f={f} onDone={reload} />}
      {tab === 'daily' && <DailyLog d={d} f={f} onDone={reload} />}
      {tab === 'health' && <HealthList d={d} flock={f} onDone={reload} />}
      {tab === 'sales' && <FlockSales d={d} f={f} />}
      {tab === 'overview' && can.deleteEmployees(role) && (
        <div className="row-actions" style={{ marginTop: 14 }}>
          <ConfirmButton label="Delete flock and all its records" confirmLabel="Click again: this removes daily records too" onConfirm={async () => { await t.remove('poultry_flocks', f.id); nav('/flocks') }} />
        </div>
      )}
    </>
  )
}

function Overview({ d, f, onDone }: { d: FarmData; f: Flock; onDone: () => void }) {
  const s = flockStats(f, d)
  const c = s.cost
  const [closeOn, setCloseOn] = useState(todayIso())
  const [msg, setMsg] = useState('')
  const rows: [string, number, string][] = [
    [f.kind === 'layer' ? 'Birds purchased' : 'Chicks', c.chicks, `${n0(f.birds_placed)} × ${pkr(f.chick_rate)}`],
    ['Feed', c.feed, `${n0(s.feedKg)} kg used`],
    ['Medicine & vaccines', c.medicine, 'Issued from store'],
    ['Direct expenses', c.direct, 'Bedding, transport etc. charged to this flock'],
    ['Worker salaries', c.salaries, 'Salaries charged to this flock'],
    ['Share of farm costs', c.shared, 'Electricity, diesel, staff etc. split by birds'],
  ]
  async function close(e: FormEvent) {
    e.preventDefault(); setMsg('')
    try { await t.update('poultry_flocks', f.id, { status: 'closed', closed_on: closeOn }); onDone() } catch (er) { setMsg(errMsg(er)) }
  }
  return (
    <div className="grid-2 wide-left">
      <section className="card">
        <div className="card-head"><h2>Flock cost and profit</h2><span className="muted">Cost per bird placed {pkr(s.costPerBird)}{s.costPerKg ? ` · per kg ${pkr(s.costPerKg)}` : ''}</span></div>
        {rows.map(([l, v, h]) => <div key={l} className="money-row"><span>{l}<span className="muted block small">{h}</span></span><strong>{pkr(v)}</strong></div>)}
        <div className="money-row total"><span>Total cost</span><strong>{pkr(c.total)}</strong></div>
        <div className="money-row"><span>Sales</span><strong className="pos">{pkr(s.revenue)}</strong></div>
        <div className="money-row total"><span>{s.profit >= 0 ? 'Profit' : 'Loss'}</span><strong className={s.profit >= 0 ? 'pos' : 'neg'}>{pkr(Math.abs(s.profit))}</strong></div>
        {f.status === 'active' && f.kind === 'broiler' && s.liveKg > 0 && <p className="muted small">Birds still in the shed: about {n0(s.liveKg)} kg live weight, not yet sold.</p>}
      </section>
      <div className="stack">
        <section className="card">
          <h2>Flock details</h2>
          <dl className="dl">
            <div><dt>Supplier</dt><dd>{f.supplier || '-'}</dd></div>
            <div><dt>Age at placement</dt><dd>{f.age_at_placement_days} days</dd></div>
            <div><dt>Age now</dt><dd>{ageLabel(ageDays(f, f.closed_on ?? todayIso()))}</dd></div>
            <div><dt>Last daily entry</dt><dd>{s.lastEntry ? fmtDate(s.lastEntry) : 'None yet'}</dd></div>
            {f.kind === 'broiler' && <div><dt>Sold weight</dt><dd>{n0(s.soldKg)} kg</dd></div>}
          </dl>
        </section>
        {f.status === 'active' && (
          <section className="card">
            <h2>Close this flock</h2>
            <p className="muted small">Close it when the shed is empty (all birds sold). Costs and profit are then final.</p>
            {msg && <Alert>{msg}</Alert>}
            <form onSubmit={close} className="inline-form two">
              <input type="date" value={closeOn} onChange={(e) => setCloseOn(e.target.value)} />
              <button className="btn btn-ghost">Close flock</button>
            </form>
          </section>
        )}
      </div>
    </div>
  )
}

function DailyLog({ d, f, onDone }: { d: FarmData; f: Flock; onDone: () => void }) {
  const rows = d.daily.filter((r) => r.flock_id === f.id).slice().reverse()
  const layer = f.kind === 'layer'
  let alive = f.birds_placed
  const aliveOn = new Map<string, number>()
  for (const r of d.daily.filter((x) => x.flock_id === f.id)) { alive -= r.mortality + r.culls; aliveOn.set(r.id, alive) }
  return (
    <section className="card table-card">
      {rows.length === 0 ? <Empty title="No daily records yet"><Link to={`/daily?flock=${f.id}`}>Add today’s entry</Link></Empty> : (
        <div className="scroll">
          <table className="table">
            <thead><tr><th>Date</th><th className="num">Age</th><th className="num">Deaths</th><th className="num">Feed kg</th><th className="num">Water L</th>{layer ? <><th className="num">Eggs A</th><th className="num">B</th><th className="num">Broken</th></> : <th className="num">Weight g</th>}<th>Notes</th><th /></tr></thead>
            <tbody>
              {rows.slice(0, 120).map((r) => (
                <tr key={r.id} className="no-click">
                  <td data-label="Date"><strong>{fmtDate(r.date)}</strong></td>
                  <td data-label="Age" className="num">{ageDays(f, r.date)}</td>
                  <td data-label="Deaths" className="num"><span className={r.mortality + r.culls > f.birds_placed * 0.003 ? 'neg' : ''}>{r.mortality}{r.culls ? ` + ${r.culls}` : ''}</span></td>
                  <td data-label="Feed kg" className="num">{n0(Number(r.feed_kg))}</td>
                  <td data-label="Water L" className="num">{r.water_l ?? '-'}</td>
                  {layer ? <>
                    <td data-label="Eggs A" className="num">{n0(r.eggs_a)}</td>
                    <td data-label="Grade B" className="num">{n0(r.eggs_b)}</td>
                    <td data-label="Broken" className="num">{n0(r.eggs_broken)}</td>
                  </> : <td data-label="Weight g" className="num">{r.avg_weight_g ? n0(Number(r.avg_weight_g)) : '-'}</td>}
                  <td data-label="Notes" className="small">{r.notes || ''}<span className="muted block small">{n0(aliveOn.get(r.id) ?? 0)} alive</span></td>
                  <td className="num"><Link className="btn btn-sm btn-ghost" to={`/daily?flock=${f.id}&date=${r.date}`}>Edit</Link>{' '}
                    <ConfirmButton className="btn btn-sm btn-danger-ghost" label="×" confirmLabel="Delete?" onConfirm={async () => { await t.remove('flock_daily', r.id); onDone() }} /></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  )
}

function FlockSales({ d, f }: { d: FarmData; f: Flock }) {
  const sales = d.sales.filter((s) => s.flock_id === f.id)
  return (
    <section className="card table-card">
      {sales.length === 0 ? <Empty title="No sales yet"><Link to={`/sales?flock=${f.id}`}>Record a sale</Link></Empty> : (
        <table className="table">
          <thead><tr><th>Date</th><th>Customer</th><th>What</th><th className="num">Rate</th><th className="num">Amount</th><th className="num">Received</th></tr></thead>
          <tbody>
            {sales.map((s) => (
              <tr key={s.id} className="no-click">
                <td data-label="Date">{fmtDate(s.date)}</td>
                <td data-label="Customer"><strong>{s.customer}</strong>{s.vehicle && <span className="muted block small">{s.vehicle}</span>}</td>
                <td data-label="What">{SALE_KINDS.find((k) => k.value === s.kind)?.label}<span className="muted block small">{s.birds ? `${n0(s.birds)} birds ` : ''}{s.weight_kg ? `${n0(Number(s.weight_kg))} kg` : ''}{s.trays ? `${n0(Number(s.trays))} trays` : ''}</span></td>
                <td data-label="Rate" className="num">{pkr(s.rate)}</td>
                <td data-label="Amount" className="num"><strong>{pkr(s.amount)}</strong></td>
                <td data-label="Received" className="num">{Number(s.received) >= Number(s.amount) ? <Badge tone="green">Paid</Badge> : pkr(s.received)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </section>
  )
}
