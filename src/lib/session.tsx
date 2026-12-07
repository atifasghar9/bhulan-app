import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react'
import { api } from './api'
import type { AppUser, Company, Membership, Role } from './types'

interface SessionState {
  loading: boolean
  user: AppUser | null
  memberships: Membership[]
  company: Company | null
  role: Role | null
  selectCompany: (id: string) => void
  refresh: () => Promise<void>
}

const Ctx = createContext<SessionState | null>(null)
const SEL = 'bhulan-company'

export function SessionProvider({ children }: { children: ReactNode }) {
  const [loading, setLoading] = useState(true)
  const [user, setUser] = useState<AppUser | null>(null)
  const [memberships, setMemberships] = useState<Membership[]>([])
  const [selected, setSelected] = useState<string | null>(() => { try { return localStorage.getItem(SEL) } catch { return null } })

  const loadFor = useCallback(async (u: AppUser | null) => {
    setUser(u)
    if (!u) {
      setMemberships([])
      setLoading(false)
      return
    }
    try {
      await api.acceptInvites(u.fullName)
    } catch { /* not fatal */ }
    try {
      setMemberships(await api.myCompanies())
    } catch {
      setMemberships([])
    }
    setLoading(false)
  }, [])

  const lastId = useRef<string | null | undefined>(undefined)
  useEffect(() => {
    const handle = (u: AppUser | null) => {
      // Only reload when the signed-in person actually changes.
      if (lastId.current === (u?.id ?? null)) { setUser(u); return }
      lastId.current = u?.id ?? null
      setLoading(true)
      loadFor(u)
    }
    api.getUser().then(handle)
    return api.onAuthChange(handle)
  }, [loadFor])

  const current = memberships.find((m) => m.company.id === selected) ?? memberships[0] ?? null

  const value: SessionState = {
    loading,
    user,
    memberships,
    company: current?.company ?? null,
    role: current?.role ?? null,
    selectCompany: (id) => { try { localStorage.setItem(SEL, id) } catch { /* ignore */ } setSelected(id) },
    refresh: async () => setMemberships(await api.myCompanies()),
  }
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>
}

export function useSession() {
  const s = useContext(Ctx)
  if (!s) throw new Error('useSession outside SessionProvider')
  return s
}

/** For pages inside the app shell, where a company is always selected. */
export function useCompany() {
  const s = useSession()
  if (!s.company || !s.role || !s.user) throw new Error('No company selected')
  return { ...s, company: s.company, role: s.role, user: s.user }
}
