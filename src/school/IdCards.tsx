import { useMemo } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { fmtDate } from '../lib/format'
import { qrDataUrl, studentQr } from '../lib/qr'
import { useCompany } from '../lib/session'
import { useLoad } from '../lib/useLoad'
import { Alert, Empty, PageHead, Spinner } from '../components/ui'
import { Photo } from '../components/PhotoInput'
import { className, loadCore, type SClass, type Student } from './data'

export default function IdCards() {
  const { company } = useCompany()
  const [params, setParams] = useSearchParams()
  const cls = params.get('class') ?? ''
  const ids = params.get('ids')?.split(',').filter(Boolean)
  const { data, error, loading } = useLoad(() => loadCore(company.id), [company.id])

  const students = useMemo(() => {
    const all = (data?.students ?? []).filter((s) => s.status === 'active')
    const list = ids ? all.filter((s) => ids.includes(s.id)) : cls ? all.filter((s) => s.class_id === cls) : all
    const order = new Map((data?.classes ?? []).map((c, i) => [c.id, i]))
    return list.sort((a, b) => (order.get(a.class_id ?? '') ?? 99) - (order.get(b.class_id ?? '') ?? 99) || (Number(a.roll_no) || 999) - (Number(b.roll_no) || 999))
  }, [data, cls, ids])

  if (loading) return <Spinner />
  if (error) return <Alert>{error}</Alert>
  const classes = data!.classes
  const noPhoto = students.filter((s) => !s.photo).length
  const session = sessionLabel()

  return (
    <>
      <div className="crumbs no-print"><Link to="/students">Students</Link> / ID cards</div>
      <div className="no-print stack">
        <PageHead title="Student ID cards" sub={`${students.length} cards · standard card size (85.6 × 54 mm), 10 per A4 page`}
          actions={<button className="btn btn-primary" onClick={() => { try { window.print() } catch { /* blocked in preview */ } }}>Print cards</button>} />
        <div className="filters">
          {!ids && (
            <select value={cls} onChange={(e) => setParams(e.target.value ? { class: e.target.value } : {})}>
              <option value="">All classes</option>
              {classes.map((c) => <option key={c.id} value={c.id}>{className(c)}</option>)}
            </select>
          )}
          {ids && <Link className="btn btn-ghost" to="/students/cards">Show the whole school</Link>}
          <div className="filter-note">
            {noPhoto > 0 ? <span>{noPhoto} without a photo. Add photos from each student’s profile.</span> : <span className="pos">Every card has a photo.</span>}
            {!company.logo && <span> · <Link to="/settings">Upload your school logo</Link></span>}
          </div>
        </div>
      </div>
      {students.length === 0 ? <div className="card"><Empty title="No students to print" /></div> : (
        <div className="card-sheet">
          {students.map((s) => <IdCard key={s.id} s={s} cls={classes.find((c) => c.id === s.class_id)} session={session} />)}
        </div>
      )}
    </>
  )
}

/** School session such as "2026-27" (sessions start in April). */
export function sessionLabel() { const d = new Date(); const y = d.getMonth() >= 3 ? d.getFullYear() : d.getFullYear() - 1; return `${y}-${String(y + 1).slice(2)}` }

export function IdCard({ s, cls, session }: { s: Student; cls?: SClass; session: string }) {
  const { company } = useCompany()
  const qr = useMemo(() => qrDataUrl(studentQr(s.id), 3), [s.id])
  return (
    <div className="idcard" dir="ltr" translate="no">
      <div className="idcard-head">
        {company.logo ? <img src={company.logo} alt="" /> : <span className="idcard-mono">{company.name.slice(0, 1)}</span>}
        <div><strong>{company.name}</strong><span>{company.city || ''}{company.phone ? ` · ${company.phone}` : ''}</span></div>
      </div>
      <div className="idcard-body">
        <Photo src={s.photo} name={s.full_name} size="md" className="idcard-photo" />
        <div className="idcard-info">
          <strong>{s.full_name}</strong>
          <span>{s.gender === 'female' ? 'D/o' : 'S/o'} {s.father_name || '-'}</span>
          <span><b>Class</b> {className(cls)}{s.roll_no ? ` · Roll ${s.roll_no}` : ''}</span>
          <span><b>Adm</b> {s.admission_no || '-'}</span>
          {s.date_of_birth && <span><b>DOB</b> {fmtDate(s.date_of_birth)}</span>}
          {s.guardian_phone && <span><b>Ph</b> {s.guardian_phone}</span>}
        </div>
        <img className="idcard-qr" src={qr} alt="QR code" />
      </div>
      <div className="idcard-foot">Student ID card · Session {session}</div>
    </div>
  )
}
