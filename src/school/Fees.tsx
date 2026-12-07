import { useEffect, useMemo, useState, type FormEvent } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { errMsg, fmtDate, pkr } from '../lib/format'
import { useCompany } from '../lib/session'
import { useLoad } from '../lib/useLoad'
import { Alert, Badge, Empty, Field, PageHead, Spinner } from '../components/ui'
import {
  PAY_METHODS, addMonths, balances, className, loadCore, monthLabel, monthStart, studentFee, t, todayIso,
  type Invoice, type Payment,
} from './data'

type Tab = 'dues' | 'collect' | 'generate' | 'payments'

export default function Fees() {
  const { company } = useCompany()
  const cid = company.id
  const [params, setParams] = useSearchParams()
  const tab = (params.get('tab') as Tab) || (params.get('student') ? 'collect' : 'dues')
  const setTab = (x: Tab) => setParams({ tab: x })
  const { data, error, loading, reload } = useLoad(async () => {
    const [core, inv, pay] = await Promise.all([loadCore(cid), t.list<Invoice>('fee_invoices', cid), t.list<Payment>('fee_payments', cid, { order: 'paid_on', desc: true })])
    return { ...core, inv, pay, bal: balances(inv, pay) }
  }, [cid])

  if (loading && !data) return <Spinner />
  if (error) return <Alert>{error}</Alert>
  const d = data!
  const totalDue = [...d.bal.values()].reduce((s, b) => s + Math.max(0, b.billed - b.paid), 0)
  const thisMonth = monthStart(todayIso())
  const collected = d.pay.filter((p) => p.paid_on >= thisMonth).reduce((s, p) => s + Number(p.amount), 0)

  return (
    <>
      <PageHead title="Fees" sub={<>Pending <strong className="neg">{pkr(totalDue)}</strong> · collected in {monthLabel(thisMonth)} <strong className="pos">{pkr(collected)}</strong></>} />
      <div className="tabs">
        {([['dues', 'Pending dues'], ['collect', 'Receive fee'], ['generate', 'Monthly challans'], ['payments', 'Payments received']] as [Tab, string][]).map(([k, l]) => (
          <button key={k} className={tab === k ? 'on' : ''} onClick={() => setTab(k)}>{l}</button>
        ))}
      </div>
      {tab === 'dues' && <Dues d={d} />}
      {tab === 'collect' && <Collect d={d} onDone={reload} initial={params.get('student') ?? ''} />}
      {tab === 'generate' && <Generate d={d} onDone={reload} />}
      {tab === 'payments' && <Payments d={d} />}
    </>
  )
}

type D = Awaited<ReturnType<typeof loadCore>> & { inv: Invoice[]; pay: Payment[]; bal: ReturnType<typeof balances> }

function Dues({ d }: { d: D }) {
  const nav = useNavigate()
  const [cls, setCls] = useState('')
  const rows = d.students
    .map((s) => ({ s, due: (d.bal.get(s.id)?.billed ?? 0) - (d.bal.get(s.id)?.paid ?? 0) }))
    .filter((x) => x.due > 0 && (!cls || x.s.class_id === cls))
    .sort((a, b) => b.due - a.due)
  const total = rows.reduce((s, r) => s + r.due, 0)
  const months = (sid: string, due: number) => {
    const fee = studentFee(d.students.find((s) => s.id === sid)!, d.classes.find((c) => c.id === d.students.find((s) => s.id === sid)?.class_id))
    return fee ? Math.ceil(due / fee) : 0
  }
  return (
    <>
      <div className="filters">
        <select value={cls} onChange={(e) => setCls(e.target.value)}>
          <option value="">All classes</option>
          {d.classes.map((c) => <option key={c.id} value={c.id}>{className(c)}</option>)}
        </select>
        <div className="filter-note">{rows.length} students owe <strong>{pkr(total)}</strong></div>
      </div>
      <section className="card table-card">
        {rows.length === 0 ? <Empty title="No pending fees">Everyone has paid.</Empty> : (
          <table className="table">
            <thead><tr><th>Student</th><th>Class</th><th>Phone</th><th className="num">Pending</th><th /></tr></thead>
            <tbody>
              {rows.map(({ s, due }) => (
                <tr key={s.id} onClick={() => nav(`/students/${s.id}`)}>
                  <td><strong>{s.full_name}</strong><span className="muted block small">{s.admission_no} · {s.father_name}</span></td>
                  <td data-label="Class">{className(d.classes.find((c) => c.id === s.class_id))}</td>
                  <td data-label="Phone" className="hide-sm">{s.guardian_phone || '-'}</td>
                  <td data-label="Pending" className="num"><Badge tone="red">{pkr(due)}</Badge>{months(s.id, due) > 1 && <span className="muted block small">about {months(s.id, due)} months</span>}</td>
                  <td className="num"><Link className="btn btn-sm btn-primary" to={`/fees?student=${s.id}`} onClick={(e) => e.stopPropagation()}>Receive</Link></td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>
    </>
  )
}

function Collect({ d, onDone, initial }: { d: D; onDone: () => void; initial: string }) {
  const { company } = useCompany()
  const nav = useNavigate()
  const [sid, setSid] = useState(initial)
  const [q, setQ] = useState('')
  const s = d.students.find((x) => x.id === sid)
  const due = s ? (d.bal.get(s.id)?.billed ?? 0) - (d.bal.get(s.id)?.paid ?? 0) : 0
  const nextReceipt = useMemo(() => {
    const n = Math.max(0, ...d.pay.map((p) => Number(p.receipt_no?.match(/(\d+)$/)?.[1]) || 0))
    return `R-${n + 1}`
  }, [d.pay])
  const [f, setF] = useState({ amount: 0, method: 'cash', paid_on: todayIso(), receipt_no: nextReceipt, note: '' })
  const [err, setErr] = useState('')
  const [busy, setBusy] = useState(false)
  useEffect(() => { setF((x) => ({ ...x, amount: Math.max(0, due), receipt_no: nextReceipt })) }, [sid, due, nextReceipt])

  const matches = q.trim() ? d.students.filter((x) => [x.full_name, x.admission_no, x.father_name].some((v) => v?.toLowerCase().includes(q.toLowerCase()))).slice(0, 8) : []

  async function submit(e: FormEvent) {
    e.preventDefault()
    if (!s || f.amount <= 0) { setErr('Choose a student and enter an amount.'); return }
    setBusy(true); setErr('')
    try {
      const [p] = await t.insert<Payment>('fee_payments', company.id, [{ ...f, student_id: s.id }])
      onDone()
      nav(`/fees/receipt/${p.id}`)
    } catch (er) { setErr(errMsg(er)); setBusy(false) }
  }

  return (
    <div className="grid-2">
      <section className="card">
        <h2>1. Find the student</h2>
        <input type="search" placeholder="Type name or admission number…" value={q} onChange={(e) => setQ(e.target.value)} />
        {matches.length > 0 && (
          <ul className="pick-list">
            {matches.map((x) => (
              <li key={x.id}><button type="button" onClick={() => { setSid(x.id); setQ('') }}>
                <strong>{x.full_name}</strong><span className="muted"> {x.admission_no} · {className(d.classes.find((c) => c.id === x.class_id))}</span>
              </button></li>
            ))}
          </ul>
        )}
        {s && (
          <div className="picked">
            <div><strong>{s.full_name}</strong><span className="muted block">{s.admission_no} · {className(d.classes.find((c) => c.id === s.class_id))} · {s.father_name}</span></div>
            <div className="num"><span className="muted small block">Pending</span><strong className={due > 0 ? 'neg big' : 'pos big'}>{pkr(Math.max(0, due))}</strong></div>
          </div>
        )}
        {s && (
          <ul className="mini-ledger">
            {d.inv.filter((i) => i.student_id === s.id).sort((a, b) => b.month.localeCompare(a.month)).slice(0, 4).map((i) => (
              <li key={i.id}><span>{i.title}, {monthLabel(i.month)}</span><span>{pkr(i.amount)}</span></li>
            ))}
          </ul>
        )}
      </section>
      <section className="card">
        <h2>2. Payment</h2>
        <form onSubmit={submit} className="stack">
          {err && <Alert>{err}</Alert>}
          <Field label="Amount received (PKR)"><input type="number" min={1} required value={f.amount || ''} onChange={(e) => setF({ ...f, amount: Number(e.target.value) })} className="big-input" /></Field>
          <div className="form-grid tight">
            <Field label="Method">
              <select value={f.method} onChange={(e) => setF({ ...f, method: e.target.value })}>{PAY_METHODS.map((m) => <option key={m.value} value={m.value}>{m.label}</option>)}</select>
            </Field>
            <Field label="Date"><input type="date" value={f.paid_on} onChange={(e) => setF({ ...f, paid_on: e.target.value })} /></Field>
            <Field label="Receipt no"><input value={f.receipt_no} onChange={(e) => setF({ ...f, receipt_no: e.target.value })} /></Field>
            <Field label="Note"><input value={f.note} onChange={(e) => setF({ ...f, note: e.target.value })} placeholder="Optional" /></Field>
          </div>
          <button className="btn btn-primary btn-block" disabled={busy || !s}>{busy ? 'Saving…' : 'Save and show receipt'}</button>
        </form>
      </section>
    </div>
  )
}

function Generate({ d, onDone }: { d: D; onDone: () => void }) {
  const { company } = useCompany()
  const [month, setMonth] = useState(monthStart(todayIso()))
  const [title, setTitle] = useState('Tuition fee')
  const [extra, setExtra] = useState<number | ''>('')
  const [msg, setMsg] = useState<{ kind: 'ok' | 'error'; text: string } | null>(null)
  const [busy, setBusy] = useState(false)
  const isTuition = title.trim() === 'Tuition fee'
  const pending = d.students.filter((s) => s.status === 'active' && !d.inv.some((i) => i.student_id === s.id && i.month === month && i.title === title.trim()))
  const amountFor = (s: (typeof d.students)[number]) => (isTuition ? studentFee(s, d.classes.find((c) => c.id === s.class_id)) : Number(extra) || 0)
  const total = pending.reduce((sum, s) => sum + amountFor(s), 0)

  const summary = useMemo(() => {
    const months = [...new Set(d.inv.map((i) => i.month))].sort().reverse().slice(0, 6)
    return months.map((m) => {
      const billed = d.inv.filter((i) => i.month === m).reduce((s, i) => s + Number(i.amount), 0)
      const paid = d.pay.filter((p) => p.paid_on.slice(0, 7) === m.slice(0, 7)).reduce((s, p) => s + Number(p.amount), 0)
      return { m, billed, paid }
    })
  }, [d.inv, d.pay])

  async function go() {
    setBusy(true); setMsg(null)
    try {
      const [y, mo] = month.split('-').map(Number)
      const due = `${y}-${String(mo).padStart(2, '0')}-10`
      const rows = pending.map((s) => ({ student_id: s.id, month, title: title.trim(), amount: amountFor(s), due_date: due })).filter((r) => r.amount > 0)
      await t.upsert('fee_invoices', company.id, rows, ['student_id', 'month', 'title'])
      setMsg({ kind: 'ok', text: `Created ${rows.length} challans for ${monthLabel(month)}, total ${pkr(rows.reduce((s, r) => s + r.amount, 0))}.` })
      onDone()
    } catch (e) { setMsg({ kind: 'error', text: errMsg(e) }) }
    setBusy(false)
  }

  return (
    <div className="grid-2">
      <section className="card stack">
        <h2>Create challans for a month</h2>
        {msg && <Alert kind={msg.kind}>{msg.text}</Alert>}
        <div className="form-grid tight">
          <Field label="Month">
            <select value={month} onChange={(e) => setMonth(e.target.value)}>
              {[-2, -1, 0, 1, 2].map((n) => { const m = addMonths(monthStart(todayIso()), n); return <option key={m} value={m}>{monthLabel(m)}</option> })}
            </select>
          </Field>
          <Field label="Charge">
            <input list="charges" value={title} onChange={(e) => setTitle(e.target.value)} />
            <datalist id="charges">{['Tuition fee', 'Admission fee', 'Exam fund', 'Annual charges', 'Transport fee', 'Books and uniform'].map((c) => <option key={c} value={c} />)}</datalist>
          </Field>
          {!isTuition && <Field label="Amount per student (PKR)"><input type="number" min={0} value={extra} onChange={(e) => setExtra(e.target.value === '' ? '' : Number(e.target.value))} /></Field>}
        </div>
        <p className="muted">
          {isTuition ? 'Uses each student’s class fee minus their discount. ' : ''}
          {pending.length} active students don’t have “{title}” for {monthLabel(month)} yet. Total <strong>{pkr(total)}</strong>.
        </p>
        <button className="btn btn-primary" onClick={go} disabled={busy || !pending.length || total <= 0}>{busy ? 'Creating…' : `Create ${pending.length} challans`}</button>
      </section>
      <section className="card table-card">
        <div className="card-head pad"><h2>Billed vs collected</h2></div>
        <table className="table">
          <thead><tr><th>Month</th><th className="num">Billed</th><th className="num">Collected</th><th className="num">Rate</th></tr></thead>
          <tbody>
            {summary.map((r) => (
              <tr key={r.m} className="no-click">
                <td>{monthLabel(r.m)}</td>
                <td data-label="Billed" className="num">{pkr(r.billed)}</td>
                <td data-label="Collected" className="num">{pkr(r.paid)}</td>
                <td data-label="Rate" className="num"><strong>{r.billed ? Math.round((r.paid / r.billed) * 100) : 0}%</strong></td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>
    </div>
  )
}

function Payments({ d }: { d: D }) {
  const nav = useNavigate()
  const [month, setMonth] = useState(monthStart(todayIso()))
  const rows = d.pay.filter((p) => p.paid_on.slice(0, 7) === month.slice(0, 7))
  const total = rows.reduce((s, p) => s + Number(p.amount), 0)
  const byMethod = PAY_METHODS.map((m) => ({ ...m, sum: rows.filter((p) => p.method === m.value).reduce((s, p) => s + Number(p.amount), 0) })).filter((m) => m.sum)
  return (
    <>
      <div className="filters">
        <select value={month} onChange={(e) => setMonth(e.target.value)}>
          {[-5, -4, -3, -2, -1, 0].map((n) => { const m = addMonths(monthStart(todayIso()), n); return <option key={m} value={m}>{monthLabel(m)}</option> })}
        </select>
        <div className="filter-note">{rows.length} payments · <strong>{pkr(total)}</strong>{byMethod.map((m) => <span key={m.value} className="muted"> · {m.label} {pkr(m.sum)}</span>)}</div>
      </div>
      <section className="card table-card">
        {rows.length === 0 ? <Empty title="No payments this month" /> : (
          <table className="table">
            <thead><tr><th>Date</th><th>Student</th><th>Receipt</th><th>Method</th><th className="num">Amount</th></tr></thead>
            <tbody>
              {rows.map((p) => {
                const s = d.students.find((x) => x.id === p.student_id)
                return (
                  <tr key={p.id} onClick={() => nav(`/fees/receipt/${p.id}`)}>
                    <td data-label="Date">{fmtDate(p.paid_on)}</td>
                    <td data-label="Student"><strong>{s?.full_name ?? 'Deleted student'}</strong></td>
                    <td data-label="Receipt">{p.receipt_no || '-'}</td>
                    <td data-label="Method" className="hide-sm">{PAY_METHODS.find((m) => m.value === p.method)?.label}</td>
                    <td data-label="Amount" className="num"><strong className="pos">{pkr(p.amount)}</strong></td>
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
