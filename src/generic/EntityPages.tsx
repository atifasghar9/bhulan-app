import { useMemo, useState, type FormEvent, type ReactNode } from 'react'
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { api } from '../lib/api'
import { errMsg, fmtDate, pkr } from '../lib/format'
import { useCompany } from '../lib/session'
import { useLoad } from '../lib/useLoad'
import { can } from '../lib/types'
import { Alert, Badge, ConfirmButton, Empty, Field, PageHead, Spinner } from '../components/ui'
import { entity, refLabel, tableOf } from './registry'
import type { Ctx, EntityDef, FieldDef, Rec } from './types'
import { tr } from '../i18n'

async function loadCtx(cid: string, keys: string[]): Promise<Ctx> {
  const uniq = [...new Set(keys)].filter((k) => entity(k))
  const lists = await Promise.all(uniq.map((k) => {
    const d = entity(k)
    return api.t.list<Rec>(tableOf(d), cid, d.order ? { order: d.order, desc: d.desc } : undefined)
  }))
  return Object.fromEntries(uniq.map((k, i) => [k, lists[i]]))
}

export function labelOf(d: EntityDef, r: Rec): string {
  const f = d.fields.find((x) => x.key === d.label)
  const v = r[d.label]
  if (v == null || v === '') return '-'
  return f?.type === 'date' ? fmtDate(String(v)) : String(v)
}

const refsOf = (d: EntityDef) => d.fields.filter((f) => f.type === 'ref' && f.ref).map((f) => f.ref!)

export function showValue(f: FieldDef, v: unknown, c: Ctx): ReactNode {
  if (v == null || v === '') return '-'
  switch (f.type) {
    case 'money': return pkr(Number(v))
    case 'number': return Number(v).toLocaleString('en-PK')
    case 'date': return fmtDate(String(v))
    case 'bool': return v ? tr('Yes') : tr('No')
    case 'ref': return refLabel(c, f.ref!, v)
    case 'select': {
      const o = f.options?.find((x) => x.value === v)
      return o?.tone ? <Badge tone={o.tone}>{tr(o.label)}</Badge> : tr(o?.label ?? String(v))
    }
    default: return String(v)
  }
}

export function EntityList() {
  const { key = '' } = useParams()
  const d = entity(key)
  if (!d) return <Empty title="Page not found" />
  return <ListInner key={key} d={d} />
}

function ListInner({ d }: { d: EntityDef }) {
  const { company, role } = useCompany()
  const cid = company.id
  const nav = useNavigate()
  const [params, setParams] = useSearchParams()
  const { data, error, loading, reload } = useLoad(() => loadCtx(cid, [d.key, ...refsOf(d), ...(d.needs ?? [])]), [cid, d.key])
  const [q, setQ] = useState('')
  const [filters, setFilters] = useState<Record<string, string>>({})
  const adding = params.get('new') === '1'
  const rows = useMemo(() => {
    const all = data?.[d.key] ?? []
    const s = q.trim().toLowerCase()
    return all.filter((r) =>
      Object.entries(filters).every(([k, v]) => !v || r[k] === v) &&
      (!s || d.fields.some((f) => (f.type ?? 'text') !== 'ref' && String(r[f.key] ?? '').toLowerCase().includes(s)) || String(r[d.label] ?? '').toLowerCase().includes(s)))
  }, [data, q, filters, d])
  if (loading && !data) return <Spinner />
  if (error) return <Alert>{error}</Alert>
  const c = data!
  const listFields = d.fields.filter((f) => f.list && f.key !== d.label)
  const filterFields = d.fields.filter((f) => f.filter)
  const kpis = d.kpis?.(c[d.key] ?? [], c) ?? []

  return (
    <>
      <PageHead title={tr(d.title)} sub={d.intro ? tr(d.intro) : `${(c[d.key] ?? []).length} ${tr(d.title).toLowerCase()}`}
        actions={<>{d.actions?.map((a) => <Link key={a.to} to={a.to} className="btn btn-ghost">{tr(a.label)}</Link>)}
          <button className="btn btn-primary" onClick={() => setParams(adding ? {} : { new: '1' })}>{adding ? tr('Close') : `+ ${tr('Add')} ${tr(d.one)}`}</button></>} />
      {kpis.length > 0 && (
        <div className="kpis">
          {kpis.map((k) => {
            const body = <><span className="kpi-label">{tr(k.label)}</span><span className={'kpi-value' + (typeof k.value === 'string' && k.value.startsWith('Rs') ? ' kpi-money' : '')}>{k.value}</span>{k.foot && <span className="kpi-foot">{k.foot}</span>}</>
            const cls = 'kpi' + (k.tone ? ` kpi-${k.tone}` : '')
            return k.to ? <Link key={k.label} to={k.to} className={cls}>{body}</Link> : <div key={k.label} className={cls}>{body}</div>
          })}
        </div>
      )}
      {adding && <RecordForm d={d} c={c} initial={Object.fromEntries([...params.entries()].filter(([k]) => k !== 'new'))} onDone={(id) => { reload(); setParams({}); if (id && d.children?.length) nav(`/x/${d.key}/${id}`) }} />}
      <div className="filters">
        <input type="search" placeholder={tr('Search')} value={q} onChange={(e) => setQ(e.target.value)} />
        {filterFields.map((f) => (
          <select key={f.key} value={filters[f.key] ?? ''} onChange={(e) => setFilters({ ...filters, [f.key]: e.target.value })}>
            <option value="">{tr('All')}: {tr(f.label)}</option>
            {(f.type === 'ref' ? (c[f.ref!] ?? []).map((r) => ({ value: r.id, label: String(r[entity(f.ref!).label] ?? '') })) : f.options ?? []).map((o) => <option key={o.value} value={o.value}>{tr(o.label)}</option>)}
          </select>
        ))}
        <div className="filter-note">{rows.length} {tr('shown')}</div>
      </div>
      <section className="card table-card">
        {rows.length === 0 ? <Empty title={`${tr('No')} ${tr(d.title).toLowerCase()}`} /> : (
          <table className="table">
            <thead><tr><th>{tr(d.fields.find((f) => f.key === d.label)?.label ?? 'Name')}</th>{listFields.map((f) => <th key={f.key} className={f.type === 'money' || f.type === 'number' ? 'num' : ''}>{tr(f.label)}</th>)}{d.cols?.map((x) => <th key={x.label} className={x.num ? 'num' : ''}>{tr(x.label)}</th>)}</tr></thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.id} onClick={() => nav(`/x/${d.key}/${r.id}`)}>
                  <td><strong>{labelOf(d, r)}</strong>{d.sub && <span className="muted block small">{d.sub(r, c)}</span>}</td>
                  {listFields.map((f) => <td key={f.key} data-label={tr(f.label)} className={f.type === 'money' || f.type === 'number' ? 'num' : ''}>{showValue(f, r[f.key], c)}</td>)}
                  {d.cols?.map((x) => <td key={x.label} data-label={tr(x.label)} className={x.num ? 'num' : ''}>{x.render(r, c)}</td>)}
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>
      {!can.viewEmployees(role) && <p className="muted small">{tr('Read only')}</p>}
    </>
  )
}

function initialValue(f: FieldDef) {
  const v = typeof f.default === 'function' ? (f.default as () => unknown)() : f.default
  return v ?? (f.type === 'bool' ? false : '')
}

export function RecordForm({ d, c, initial, rec, onDone }: { d: EntityDef; c: Ctx; initial?: Record<string, string>; rec?: Rec; onDone: (id?: string) => void }) {
  const { company } = useCompany()
  const [f, setF] = useState<Record<string, unknown>>(() => Object.fromEntries(d.fields.map((x) => [x.key, rec ? rec[x.key] ?? '' : initial?.[x.key] ?? initialValue(x)])))
  const [msg, setMsg] = useState('')
  const [busy, setBusy] = useState(false)
  async function save(e: FormEvent) {
    e.preventDefault(); setMsg(''); setBusy(true)
    const row = Object.fromEntries(d.fields.map((x) => {
      const v = f[x.key]
      if (x.type === 'number' || x.type === 'money') return [x.key, v === '' || v == null ? null : Number(v)]
      return [x.key, v === '' ? null : v]
    }))
    try {
      if (rec) { await api.t.update(tableOf(d), rec.id, row); onDone(rec.id) }
      else { const [made] = await api.t.insert<Rec>(tableOf(d), company.id, [row]); await d.afterInsert?.(made, company.id); onDone(made.id) }
    } catch (er) { setMsg(errMsg(er)); setBusy(false) }
  }
  return (
    <section className="card">
      <h2>{rec ? `${tr('Edit')} ${tr(d.one)}` : `${tr('New')} ${tr(d.one)}`}</h2>
      {msg && <Alert>{msg}</Alert>}
      <form onSubmit={save} className="stack">
        <div className="form-grid">
          {d.fields.map((x) => (
            <Field key={x.key} label={tr(x.label)} hint={x.hint ? tr(x.hint) : undefined} span={x.wide || x.type === 'textarea'}>
              <Input f={x} c={c} value={f[x.key]} onChange={(v) => setF({ ...f, [x.key]: v })} />
            </Field>
          ))}
        </div>
        <div className="row-actions"><button className="btn btn-primary" disabled={busy}>{busy ? tr('Saving…') : tr('Save')}</button></div>
      </form>
    </section>
  )
}

function Input({ f, c, value, onChange }: { f: FieldDef; c: Ctx; value: unknown; onChange: (v: unknown) => void }) {
  const v = value == null ? '' : value
  switch (f.type) {
    case 'textarea': return <textarea rows={3} required={f.required} value={String(v)} onChange={(e) => onChange(e.target.value)} />
    case 'number': case 'money': return <input type="number" step="any" required={f.required} value={String(v)} onChange={(e) => onChange(e.target.value)} />
    case 'date': return <input type="date" required={f.required} value={String(v).slice(0, 10)} onChange={(e) => onChange(e.target.value)} />
    case 'bool': return <label className="check"><input type="checkbox" checked={!!v} onChange={(e) => onChange(e.target.checked)} /> {tr(f.label)}</label>
    case 'select': return <select required={f.required} value={String(v)} onChange={(e) => onChange(e.target.value)}><option value="">-</option>{f.options?.map((o) => <option key={o.value} value={o.value}>{tr(o.label)}</option>)}</select>
    case 'ref': {
      const d = entity(f.ref!)
      return <select required={f.required} value={String(v)} onChange={(e) => onChange(e.target.value)}><option value="">-</option>{(c[f.ref!] ?? []).map((r) => <option key={r.id} value={r.id}>{String(r[d.label] ?? '')}</option>)}</select>
    }
    case 'phone': return <input type="tel" required={f.required} value={String(v)} onChange={(e) => onChange(e.target.value)} />
    default: return <input required={f.required} value={String(v)} onChange={(e) => onChange(e.target.value)} />
  }
}

export function EntityView() {
  const { key = '', id = '' } = useParams()
  const d = entity(key)
  const { company, role } = useCompany()
  const nav = useNavigate()
  const keys = d ? [d.key, ...refsOf(d), ...(d.needs ?? []), ...(d.children ?? []).flatMap((ch) => { const cd = entity(ch.entity); return cd ? [cd.key, ...refsOf(cd)] : [] })] : []
  const { data, error, loading, reload } = useLoad(() => loadCtx(company.id, keys), [company.id, key])
  const [editing, setEditing] = useState(false)
  if (!d) return <Empty title="Page not found" />
  if (loading && !data) return <Spinner />
  if (error) return <Alert>{error}</Alert>
  const c = data!
  const r = (c[d.key] ?? []).find((x) => x.id === id)
  if (!r) return <Empty title={tr('Not found')}><Link to={`/x/${d.key}`}>{tr('Back')}</Link></Empty>
  return (
    <>
      <div className="crumbs"><Link to={`/x/${d.key}`}>{tr(d.title)}</Link> / {labelOf(d, r)}</div>
      <PageHead title={labelOf(d, r)} sub={d.sub?.(r, c)} actions={<button className="btn btn-ghost" onClick={() => setEditing(!editing)}>{editing ? tr('Close') : tr('Edit')}</button>} />
      {editing && <RecordForm d={d} c={c} rec={r} onDone={() => { setEditing(false); reload() }} />}
      <div className="grid-2 wide-left">
        <div className="stack">
          {(d.children ?? []).map((ch) => {
            const cd = entity(ch.entity)
            if (!cd) return null
            const kids = (c[cd.key] ?? []).filter((x) => x.id !== r.id && x[ch.fk] === r.id)
            const cols = cd.fields.filter((f) => f.list && f.key !== ch.fk && f.key !== cd.label).slice(0, 4)
            return (
              <section key={ch.entity} className="card table-card">
                <div className="card-head pad"><h2>{tr(ch.title ?? cd.title)} ({kids.length})</h2><Link className="small" to={`/x/${cd.key}?new=1&${ch.fk}=${r.id}`}>+ {tr('Add')}</Link></div>
                {kids.length === 0 ? <p className="muted pad">{tr('Nothing yet')}</p> : (
                  <table className="table">
                    <thead><tr><th>{tr(cd.fields.find((f) => f.key === cd.label)?.label ?? 'Name')}</th>{cols.map((f) => <th key={f.key} className={f.type === 'money' || f.type === 'number' ? 'num' : ''}>{tr(f.label)}</th>)}</tr></thead>
                    <tbody>{kids.map((k) => (
                      <tr key={k.id} onClick={() => nav(`/x/${cd.key}/${k.id}`)}>
                        <td><strong>{labelOf(cd, k)}</strong></td>
                        {cols.map((f) => <td key={f.key} data-label={tr(f.label)} className={f.type === 'money' || f.type === 'number' ? 'num' : ''}>{showValue(f, k[f.key], c)}</td>)}
                      </tr>
                    ))}</tbody>
                  </table>
                )}
              </section>
            )
          })}
          {!d.children?.length && <Details d={d} r={r} c={c} />}
        </div>
        <div className="stack">
          {!!d.children?.length && <Details d={d} r={r} c={c} />}
          {can.deleteEmployees(role) && <div className="row-actions"><ConfirmButton label={`${tr('Delete')} ${tr(d.one)}`} onConfirm={async () => { await api.t.remove(tableOf(d), r.id); nav(`/x/${d.key}`) }} /></div>}
        </div>
      </div>
    </>
  )
}

function Details({ d, r, c }: { d: EntityDef; r: Rec; c: Ctx }) {
  return (
    <section className="card">
      <h2>{tr('Details')}</h2>
      <dl className="dl">
        {d.fields.map((f) => <div key={f.key}><dt>{tr(f.label)}</dt><dd>{showValue(f, r[f.key], c)}</dd></div>)}
        {d.cols?.map((x) => <div key={x.label}><dt>{tr(x.label)}</dt><dd>{x.render(r, c)}</dd></div>)}
      </dl>
    </section>
  )
}
