import { createClient, type SupabaseClient, type User } from '@supabase/supabase-js'
import type { Api } from './api'
import type { AppUser, Company, Employee, Invite, Member, Membership } from './types'
import type { Query, Tables } from './tables'
import { whereAmI } from './where'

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

    async staffCheck(cid, lat, lng, action) {
      const { data, error } = await sb.rpc('staff_check', { p_company: cid, p_lat: lat, p_lng: lng, p_action: action })
      if (error) throw new Error(error.message)
      return data as import('./api').CheckResult
    },

    async myEmployee(cid) {
      const { data, error } = await sb.rpc('my_employee', { p_company: cid })
      if (error) throw new Error(error.message)
      return (data as { id: string; full_name: string; basic_salary: number | null }[])[0] ?? null
    },

    t: liveTables(sb),

    platform: {
      async companies() {
        const { data, error } = await sb.rpc('admin_companies')
        if (error) throw new Error(error.message)
        return (data as { company: Company; users: number; invited: number; employees: number }[]) ?? []
      },
      async createCompany(i) {
        const r = await adminCall(sb, { action: 'create_company', name: i.name, industry: i.industry, city: i.city, plan: i.plan, maxUsers: i.maxUsers, fullName: i.ownerName, email: i.ownerEmail, password: i.password })
        return r.companyId as string
      },
      async update(id, patch) {
        const { error } = await sb.rpc('admin_update_company', { p_id: id, p_status: patch.status ?? null, p_plan: patch.plan ?? null, p_max_users: patch.max_users ?? null, ...(patch.name ? { p_name: patch.name } : {}), ...(patch.logo !== undefined ? { p_logo: patch.logo ?? '' } : {}) })
        if (error) throw new Error(error.message)
      },
      async users(cid) {
        const { data, error } = await sb.rpc('admin_company_users', { p_id: cid })
        if (error) throw new Error(error.message)
        return data ?? []
      },
      async addLogin(cid, i) { await adminCall(sb, { action: 'add_login', companyId: cid, fullName: i.fullName, email: i.email, password: i.password, role: i.role }) },
      async setPassword(userId, password) { await adminCall(sb, { action: 'set_password', userId, password }) },
    },

    activity: {
      // Tracking must never get in the way, so errors are ignored (e.g. before migration 0007 is run).
      async log(e) { try { await sb.from('activity_log').insert({ company_id: e.company_id, user_name: e.user_name, module: e.module.slice(0, 60), kind: e.kind }) } catch { /* ignore */ } },
      async ping(e) {
        try {
          const w = await whereAmI()
          const args = { p_company: e.company_id, p_user_name: e.user_name, p_module: e.module.slice(0, 60) }
          const { error } = await sb.rpc('activity_ping', { ...args, p_city: w.city, p_country: w.country, p_device: w.device })
          if (error) await sb.rpc('activity_ping', args) // before migration 0012
        } catch { /* ignore */ }
      },
      async report(days) {
        const [ev, pr] = await Promise.all([sb.rpc('activity_report', { p_days: days }), sb.rpc('activity_presence')])
        if (ev.error) throw ev.error
        if (pr.error) throw pr.error
        return { events: ev.data ?? [], presence: pr.data ?? [] }
      },
      async isAdmin() { try { const { data } = await sb.rpc('is_platform_admin'); return data === true } catch { return false } },
    },
  }
}

/** Calls the "admin-users" Edge Function (creates logins with the service key, platform owner only). */
async function adminCall(sb: Sb, body: Record<string, unknown>): Promise<Record<string, unknown>> {
  const { data, error } = await sb.functions.invoke('admin-users', { body })
  if (error) {
    // The function's own message (e.g. "already has a login") is in the response body.
    let msg = error.message
    try { const j = await (error as { context?: Response }).context?.json(); if (j?.error) msg = j.error } catch { /* keep msg */ }
    if (/failed to send|not found|404/i.test(msg)) msg = 'The "admin-users" function is not set up in Supabase yet (see the setup steps).'
    throw new Error(msg)
  }
  return data as Record<string, unknown>
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Sb = SupabaseClient<any, "public", "public", any, any>

function liveTables(sb: Sb): Tables {
  const PAGE = 1000
  return {
    async list<T>(table: string, cid: string, q: Query = {}) {
      const out: T[] = []
      for (let from = 0; ; from += PAGE) {
        let r = sb.from(table).select('*').eq('company_id', cid)
        for (const [k, v] of Object.entries(q.eq ?? {})) r = v === null ? r.is(k, null) : r.eq(k, v)
        if (q.in) r = r.in(q.in[0], q.in[1])
        if (q.gte) r = r.gte(q.gte[0], q.gte[1])
        if (q.lte) r = r.lte(q.lte[0], q.lte[1])
        r = r.order(q.order ?? 'id', { ascending: !q.desc }).order('id')
        const rows = check(await r.range(from, from + PAGE - 1)) as T[]
        out.push(...rows)
        if (rows.length < PAGE) return out
      }
    },
    async insert<T>(table: string, cid: string, rows: Record<string, unknown>[]) {
      if (!rows.length) return []
      return check(await sb.from(table).insert(rows.map((r) => clean({ ...r, company_id: cid }))).select()) as T[]
    },
    async update<T>(table: string, id: string, patch: Record<string, unknown>) {
      const { id: _i, company_id: _c, created_at: _a, updated_at: _u, ...rest } = patch
      return check(await sb.from(table).update(clean(rest)).eq('id', id).select().single()) as T
    },
    async remove(table, id) {
      check(await sb.from(table).delete().eq('id', id))
    },
    async upsert(table, cid, rows, onConflict) {
      for (let i = 0; i < rows.length; i += 500) {
        const chunk = rows.slice(i, i + 500).map((r) => clean({ ...r, company_id: cid }))
        check(await sb.from(table).upsert(chunk, { onConflict: onConflict.join(','), defaultToNull: false }))
      }
    },
    async removeWhere(table, cid, eq) {
      let r = sb.from(table).delete().eq('company_id', cid)
      for (const [k, v] of Object.entries(eq)) r = v === null ? r.is(k, null) : r.eq(k, v)
      check(await r)
    },
  }
}
