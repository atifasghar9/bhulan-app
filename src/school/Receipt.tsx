import { Link, useParams } from 'react-router-dom'
import { fmtDate, pkr } from '../lib/format'
import { useCompany } from '../lib/session'
import { useLoad } from '../lib/useLoad'
import { Alert, Spinner } from '../components/ui'
import { PAY_METHODS, balances, className, loadCore, t, type Invoice, type Payment } from './data'

export function inWords(n: number): string {
  const a = ['', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve', 'thirteen', 'fourteen', 'fifteen', 'sixteen', 'seventeen', 'eighteen', 'nineteen']
  const b = ['', '', 'twenty', 'thirty', 'forty', 'fifty', 'sixty', 'seventy', 'eighty', 'ninety']
  const two = (x: number) => (x < 20 ? a[x] : b[Math.floor(x / 10)] + (x % 10 ? '-' + a[x % 10] : ''))
  const three = (x: number) => (x >= 100 ? a[Math.floor(x / 100)] + ' hundred' + (x % 100 ? ' ' + two(x % 100) : '') : two(x))
  if (n === 0) return 'zero'
  const parts: string[] = []
  const crore = Math.floor(n / 1e7), lakh = Math.floor((n % 1e7) / 1e5), thousand = Math.floor((n % 1e5) / 1000), rest = n % 1000
  if (crore) parts.push(three(crore) + ' crore')
  if (lakh) parts.push(two(lakh) + ' lakh')
  if (thousand) parts.push(two(thousand) + ' thousand')
  if (rest) parts.push(three(rest))
  return parts.join(' ')
}

export default function Receipt() {
  const { id = '' } = useParams()
  const { company } = useCompany()
  const cid = company.id
  const { data, error, loading } = useLoad(async () => {
    const pays = await t.list<Payment>('fee_payments', cid, { eq: { id } })
    const p = pays[0]
    if (!p) return null
    const [core, inv, all] = await Promise.all([loadCore(cid), t.list<Invoice>('fee_invoices', cid, { eq: { student_id: p.student_id } }), t.list<Payment>('fee_payments', cid, { eq: { student_id: p.student_id } })])
    return { p, s: core.students.find((x) => x.id === p.student_id), classes: core.classes, bal: balances(inv, all).get(p.student_id) }
  }, [cid, id])
  if (loading) return <Spinner />
  if (error) return <Alert>{error}</Alert>
  if (!data) return <Alert>Receipt not found.</Alert>
  const { p, s, classes, bal } = data
  const balance = (bal?.billed ?? 0) - (bal?.paid ?? 0)

  return (
    <>
      <div className="crumbs no-print"><Link to="/fees?tab=payments">Fees</Link> / Receipt {p.receipt_no}</div>
      <div className="receipt card">
        <div className="receipt-head">
          <div><h1>{company.name}</h1><span className="muted">{[company.address, company.city, company.phone].filter(Boolean).join(' · ')}</span></div>
          <div className="num"><strong>FEE RECEIPT</strong><span className="muted block">{p.receipt_no}</span></div>
        </div>
        <dl className="dl">
          <div><dt>Date</dt><dd>{fmtDate(p.paid_on)}</dd></div>
          <div><dt>Student</dt><dd>{s?.full_name ?? '-'} ({s?.admission_no})</dd></div>
          <div><dt>Father name</dt><dd>{s?.father_name || '-'}</dd></div>
          <div><dt>Class</dt><dd>{className(classes.find((c) => c.id === s?.class_id))}</dd></div>
          <div><dt>Paid by</dt><dd>{PAY_METHODS.find((m) => m.value === p.method)?.label}{p.note ? ` · ${p.note}` : ''}</dd></div>
        </dl>
        <div className="receipt-amount">
          <span>Amount received</span>
          <strong>{pkr(p.amount)}</strong>
          <em>Rupees {inWords(Math.round(Number(p.amount)))} only</em>
        </div>
        <p className="muted">Balance after this payment: <strong>{balance > 0 ? pkr(balance) + ' due' : balance < 0 ? pkr(-balance) + ' advance' : 'nil'}</strong></p>
        <div className="sign-row"><span>Received by</span><span>Stamp</span></div>
      </div>
      <div className="row-actions no-print">
        {s && <Link className="btn btn-ghost" to={`/students/${s.id}`}>Open student</Link>}
        <button className="btn btn-primary" onClick={() => { try { window.print() } catch { /* blocked in preview */ } }}>Print receipt</button>
      </div>
    </>
  )
}
