import { useState, type FormEvent } from 'react'
import { api } from '../lib/api'
import { errMsg, fmtDate, initials } from '../lib/format'
import { useCompany } from '../lib/session'
import { useLoad } from '../lib/useLoad'
import { ROLES, can, type Role } from '../lib/types'
import { Alert, Badge, Field, PageHead, Spinner } from '../components/ui'

export default function Team() {
  const { company, role, user } = useCompany()
  const manage = can.manageTeam(role)
  const { data, error, loading, reload } = useLoad(
    async () => ({
      members: await api.listMembers(company.id),
      invites: manage ? await api.listInvites(company.id) : [],
    }),
    [company.id, manage],
  )
  const [email, setEmail] = useState('')
  const [newRole, setNewRole] = useState<Role>('hr')
  const [msg, setMsg] = useState<{ kind: 'ok' | 'error'; text: string } | null>(null)

  const assignable = ROLES.filter((r) => r.value !== 'owner' || role === 'owner')

  async function invite(e: FormEvent) {
    e.preventDefault()
    try {
      await api.createInvite(company.id, email, newRole)
      setMsg({ kind: 'ok', text: `${email} is invited. Ask them to open the Bhulan app and sign up with this email. They join ${company.name} automatically.` })
      setEmail('')
      reload()
    } catch (err) {
      const m = errMsg(err)
      setMsg({ kind: 'error', text: /duplicate|already/i.test(m) ? 'This email is already invited.' : m })
    }
  }

  async function act(fn: () => Promise<void>) {
    setMsg(null)
    try { await fn(); reload() } catch (err) { setMsg({ kind: 'error', text: errMsg(err) }) }
  }

  return (
    <>
      <PageHead title="Users and roles" sub="Who can sign in to this company, and what they can do." />
      {msg && <Alert kind={msg.kind}>{msg.text}</Alert>}

      <div className="grid-2 wide-left">
        <section className="card table-card">
          {loading ? <Spinner /> : error ? <Alert>{error}</Alert> : (
            <table className="table">
              <thead><tr><th>Person</th><th>Role</th><th /></tr></thead>
              <tbody>
                {data!.members.map((m) => {
                  const me = m.user_id === user.id
                  const editable = manage && !me && (role === 'owner' || m.role !== 'owner')
                  return (
                    <tr key={m.user_id} className="no-click">
                      <td>
                        <div className="person">
                          <span className="avatar sm">{initials(m.full_name || m.email)}</span>
                          <div><strong>{m.full_name || m.email}{me && ' (you)'}</strong><span className="muted">{m.email}</span></div>
                        </div>
                      </td>
                      <td data-label="Role">
                        {editable ? (
                          <select value={m.role} onChange={(e) => act(() => api.updateMemberRole(company.id, m.user_id, e.target.value as Role))}>
                            {assignable.map((r) => <option key={r.value} value={r.value}>{r.label}</option>)}
                          </select>
                        ) : <Badge tone={m.role === 'owner' ? 'navy' : 'grey'}>{ROLES.find((r) => r.value === m.role)?.label}</Badge>}
                      </td>
                      <td className="num">
                        {editable && (
                          <button className="btn btn-sm btn-danger-ghost" onClick={() => confirm(`Remove ${m.full_name || m.email} from ${company.name}?`) && act(() => api.removeMember(company.id, m.user_id))}>Remove</button>
                        )}
                      </td>
                    </tr>
                  )
                })}
                {data!.invites.map((i) => (
                  <tr key={i.id} className="no-click">
                    <td>
                      <div className="person">
                        <span className="avatar sm ghost">@</span>
                        <div><strong>{i.email}</strong><span className="muted">Invited {fmtDate(i.created_at)}, not signed up yet</span></div>
                      </div>
                    </td>
                    <td data-label="Role"><Badge tone="amber">{ROLES.find((r) => r.value === i.role)?.label} (invited)</Badge></td>
                    <td className="num"><button className="btn btn-sm btn-ghost" onClick={() => act(() => api.deleteInvite(i.id))}>Cancel invite</button></td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </section>

        <div className="stack">
          {manage && (
            <section className="card">
              <h2>Invite someone</h2>
              <form onSubmit={invite} className="stack">
                <Field label="Their email">
                  <input type="email" required value={email} onChange={(e) => setEmail(e.target.value)} placeholder="name@company.pk" />
                </Field>
                <Field label="Role">
                  <select value={newRole} onChange={(e) => setNewRole(e.target.value as Role)}>
                    {assignable.filter((r) => r.value !== 'owner').map((r) => <option key={r.value} value={r.value}>{r.label}</option>)}
                  </select>
                </Field>
                <button className="btn btn-primary btn-block">Send invite</button>
              </form>
            </section>
          )}
          <section className="card">
            <h2>What each role can do</h2>
            <ul className="role-list">
              {ROLES.map((r) => <li key={r.value}><strong>{r.label}</strong><span className="muted">{r.help}</span></li>)}
            </ul>
          </section>
        </div>
      </div>
    </>
  )
}
