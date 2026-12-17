// Bhulan ERP: create client companies and logins (platform owner only).
// Deploy in Supabase: Edge Functions > Deploy a new function > Via Editor,
// name it "admin-users", paste this file, Deploy. Free plan is enough.
// It uses the project's own built-in secrets (SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY);
// nothing needs to be typed in.
import { createClient } from 'npm:@supabase/supabase-js@2'

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
}
const reply = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, 'Content-Type': 'application/json' } })

const ROLES = ['owner', 'admin', 'hr', 'manager', 'employee']

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors })
  try {
    const url = Deno.env.get('SUPABASE_URL')!
    // The service key (needed to create logins). Newer projects may only have the new-style secret keys.
    let serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? ''
    if (!serviceKey) { try { serviceKey = Object.values(JSON.parse(Deno.env.get('SUPABASE_SECRET_KEYS') ?? '{}'))[0] as string ?? '' } catch { /* none */ } }
    if (!serviceKey) return reply({ error: 'The function has no service key. In Supabase: Edge Functions > Secrets, check SUPABASE_SERVICE_ROLE_KEY.' }, 500)
    const db = createClient(url, serviceKey, { auth: { persistSession: false } })

    // Who is calling? Ask the database as the caller, the same check the owner panel uses.
    const authHeader = req.headers.get('Authorization') ?? ''
    const callerKey = req.headers.get('apikey') ?? Deno.env.get('SUPABASE_ANON_KEY') ?? ''
    const asCaller = createClient(url, callerKey, { auth: { persistSession: false }, global: { headers: { Authorization: authHeader } } })
    const { data: isAdmin, error: adminErr } = await asCaller.rpc('is_platform_admin')
    if (adminErr) return reply({ error: `Could not check your admin access: ${adminErr.message}` }, 401)
    if (isAdmin !== true) return reply({ error: 'Only Bhulan can do this. (Your login is not in platform_admins.)' }, 403)
    const { data: who, error: whoErr } = await asCaller.auth.getUser(authHeader.replace(/^Bearer\s+/i, ''))
    if (whoErr || !who?.user) return reply({ error: 'Please sign in again.' }, 401)

    const b = await req.json()
    const email = String(b.email ?? '').trim().toLowerCase()
    const password = String(b.password ?? '')
    const fullName = String(b.fullName ?? '').trim() || null

    async function newLogin(): Promise<string> {
      if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) throw new Error('Enter a valid email.')
      if (password.length < 8) throw new Error('The password must be at least 8 characters.')
      const { data, error } = await db.auth.admin.createUser({ email, password, email_confirm: true, user_metadata: { full_name: fullName } })
      if (error) throw new Error(/already|registered|exists/i.test(error.message) ? `${email} already has a login. Use "Add login" with a different email, or reset its password.` : error.message)
      return data.user.id
    }

    if (b.action === 'create_company') {
      const name = String(b.name ?? '').trim()
      if (name.length < 2) throw new Error('Enter the company name.')
      const userId = await newLogin()
      const { data: co, error: e1 } = await db.from('companies').insert({
        name, industry: b.industry || null, city: String(b.city ?? '').trim() || null,
        plan: b.plan || null, max_users: Number(b.maxUsers) || null, status: 'active', created_by: who.user.id,
      }).select('id').single()
      if (e1) { await db.auth.admin.deleteUser(userId); throw new Error(e1.message) }
      const { error: e2 } = await db.from('company_members').insert({ company_id: co.id, user_id: userId, role: 'owner', full_name: fullName, email })
      if (e2) { await db.auth.admin.deleteUser(userId); await db.from('companies').delete().eq('id', co.id); throw new Error(e2.message) }
      return reply({ companyId: co.id, userId })
    }

    if (b.action === 'add_login') {
      const role = ROLES.includes(b.role) ? b.role : 'manager'
      const { data: co } = await db.from('companies').select('id').eq('id', b.companyId).maybeSingle()
      if (!co) throw new Error('Company not found.')
      const userId = await newLogin()
      const { error } = await db.from('company_members').insert({ company_id: co.id, user_id: userId, role, full_name: fullName, email })
      if (error) { await db.auth.admin.deleteUser(userId); throw new Error(error.message) }
      return reply({ userId })
    }

    if (b.action === 'set_password') {
      if (password.length < 8) throw new Error('The password must be at least 8 characters.')
      // Only for logins that belong to a client company.
      const { data: m } = await db.from('company_members').select('user_id').eq('user_id', b.userId).limit(1).maybeSingle()
      if (!m) throw new Error('Login not found.')
      const { error } = await db.auth.admin.updateUserById(b.userId, { password })
      if (error) throw new Error(error.message)
      return reply({ ok: true })
    }

    return reply({ error: 'Unknown action.' }, 400)
  } catch (e) {
    return reply({ error: e instanceof Error ? e.message : String(e) }, 400)
  }
})
