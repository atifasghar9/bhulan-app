import { createClient, type User } from '@supabase/supabase-js'
import type { Api } from './api'
import type { AppUser, Company, Employee, Invite, Member, Membership } from './types'

function toUser(u: User | null | undefined): AppUser | null {
  if (!u) return null
  return { id: u.id, email: u.email ?? '', fullName: (u.user_metadata?.full_name as string) || undefined }
}

function check<T>(res: { data: T; error: { message: string } | null }): T {
  if (res.error) throw new Error(res.error.message)
  return res.data
}

/** Empty strings from forms are saved as null. */
function clean<T extends object>(o: T): T {
  const out: Record<string, unknown> = {}
  for (const [k, v] of Object.entries(o)) out[k] = v === '' ? null : v
  return out as T
}

export function liveApi(url: string, key: string): Api {
  const sb = createClient(url, key, { auth: { persistSession: true, autoRefreshToken: true, flowType: 'pkce' } })
  const redirect = () => window.location.origin + window.location.pathname

  return {
    mode: 'live',

    async getUser() {
      const { data } = await sb.auth.getSession()
      return toUser(data.session?.user)
    },
    onAuthChange(cb) {
      const { data } = sb.auth.onAuthStateChange((event, session) => {
        if (event === 'PASSWORD_RECOVERY') window.location.hash = '#/reset-password'
        cb(toUser(session?.user))
      })
      return () => data.subscription.unsubscribe()
    },
    async signUp(email, password, fullName) {
      const { data, error } = await sb.auth.signUp({
        email, password, options: { data: { full_name: fullName }, emailRedirectTo: redirect() },
      })
      if (error) throw error
      return { needsConfirm: !data.session }
    },
    async signIn(email, password) {
      const { error } = await sb.auth.signInWithPassword({ email, password })
      if (error) throw error
    },
    async signOut() {
      await sb.auth.signOut()
    },
    async resetPassword(email) {
      const { error } = await sb.auth.resetPasswordForEmail(email, { redirectTo: redirect() })
      if (error) throw error
    },
    async updatePassword(password) {
      const { error } = await sb.auth.updateUser({ password })
      if (error) throw error
    },

    async myCompanies() {
      const { data: s } = await sb.auth.getSession()
      const uid = s.session?.user.id
      if (!uid) return []
      const rows = check(
        await sb.from('company_members').select('role, company:companies(*)').eq('user_id', uid).order('created_at'),
      ) as unknown as { role: Membership['role']; company: Company }[]
      return rows.filter((r) => r.company).map((r) => ({ role: r.role, company: r.company }))
    },
    async acceptInvites(fullName) {
      return check(await sb.rpc('accept_invites', { p_full_name: fullName ?? null })) as number
    },
    async createCompany(i) {
      return check(
        await sb.rpc('create_company', {
          p_name: i.name, p_industry: i.industry || null, p_city: i.city || null, p_full_name: i.fullName || null,
        }),
      ) as string
    },
    async updateCompany(id, patch) {
      const { id: _id, created_at: _c, ...rest } = patch
      check(await sb.from('companies').update(clean(rest)).eq('id', id))
    },

    async listMembers(cid) {
      return check(await sb.from('company_members').select('*').eq('company_id', cid).order('created_at')) as Member[]
    },
    async updateMemberRole(cid, uid, role) {
      const rows = check(
        await sb.from('company_members').update({ role }).eq('company_id', cid).eq('user_id', uid).select(),
      ) as Member[]
      if (!rows.length) throw new Error('You are not allowed to change this person’s role.')
    },
    async removeMember(cid, uid) {
      const rows = check(
        await sb.from('company_members').delete().eq('company_id', cid).eq('user_id', uid).select(),
      ) as Member[]
      if (!rows.length) throw new Error('You are not allowed to remove this person.')
    },
    async listInvites(cid) {
      return check(
        await sb.from('company_invites').select('*').eq('company_id', cid).is('accepted_at', null).order('created_at'),
      ) as Invite[]
    },
    async createInvite(cid, email, role) {
      check(await sb.from('company_invites').insert({ company_id: cid, email: email.trim().toLowerCase(), role }))
    },
    async deleteInvite(id) {
      check(await sb.from('company_invites').delete().eq('id', id))
    },

    async listEmployees(cid) {
      return check(await sb.from('employees').select('*').eq('company_id', cid).order('full_name')) as Employee[]
    },
    async getEmployee(id) {
      return check(await sb.from('employees').select('*').eq('id', id).maybeSingle()) as Employee | null
    },
    async saveEmployee(cid, e) {
      const { id, ...rest } = clean(e)
      const row = { ...rest, company_id: cid }
      const q = id
        ? sb.from('employees').update(row).eq('id', id).select().single()
        : sb.from('employees').insert(row).select().single()
      const res = await q
      if (res.error) {
        if (res.error.code === '23505') {
          throw new Error(
            res.error.message.includes('cnic')
              ? 'Another employee already has this CNIC.'
              : 'Another employee already has this employee code.',
          )
        }
        throw new Error(res.error.message)
      }
      return res.data as Employee
    },
    async deleteEmployee(id) {
      check(await sb.from('employees').delete().eq('id', id))
    },
  }
}
