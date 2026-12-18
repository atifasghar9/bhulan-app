import { lang, setLang, tr } from '../i18n'
import { useEffect, useState } from 'react'
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom'
import { api, exitDemo, liveAvailable } from '../lib/api'
import { resetDemo } from '../lib/demoApi'
import { useCompany } from '../lib/session'
import { ROLES, can } from '../lib/types'
import { initials } from '../lib/format'
import { isPoultry, isSchool, isShop } from '../industries'
import { verticalOf } from '../verticals'
import { useActivityTracker } from '../lib/activity'

import { Icon } from './icons'
import AppLock, { lockEnabled, lockSupported, setLockEnabled } from './AppLock'

function Svg({ d }: { d: string }) {
  return <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden><path d={d} fill="currentColor" /></svg>
}

export default function Layout() {
  const { company, role, user, memberships, selectCompany } = useCompany()
  const [menu, setMenu] = useState(false)
  const nav = useNavigate()
  const roleLabel = ROLES.find((r) => r.value === role)?.label

  const school = isSchool(company)
  const poultry = isPoultry(company)
  const shop = isShop(company)
  const staff = can.viewEmployees(role)
  type NavItem = { to: string; label: string; short: string; icon: string; show: boolean; main?: boolean }
  const hr: NavItem[] = [
    { to: '/payroll', label: 'Payroll', short: 'Payroll', icon: Icon.pay, show: staff },
    { to: '/loans', label: staff ? 'Loans & advances' : 'My loans', short: 'Loans', icon: Icon.loan, show: true },
  ]
  const vertical = shop ? null : verticalOf(company)
  const all: NavItem[] = shop
    ? [
        { to: '/', label: 'Dashboard', short: 'Home', icon: Icon.home, show: true, main: true },
        { to: '/shop/agent', label: 'Easypaisa & JazzCash', short: 'EP / JC', icon: Icon.cash, show: staff, main: true },
        { to: '/shop/sales', label: 'Daily sales', short: 'Sales', icon: Icon.sale, show: staff, main: true },
        { to: '/shop/wallets', label: 'Wallets', short: 'Wallets', icon: Icon.wallet, show: staff, main: true },
        { to: '/shop/expenses', label: 'Expenses (shop & home)', short: 'Expenses', icon: Icon.pay, show: staff },
        { to: '/shop/loans', label: 'Loans (lena / dena)', short: 'Loans', icon: Icon.hand, show: staff },
        { to: '/shop/savings', label: 'Savings', short: 'Savings', icon: Icon.book, show: staff },
        { to: '/shop/cash', label: 'Cash check', short: 'Cash check', icon: Icon.check, show: staff },
        { to: '/team', label: 'Users & roles', short: 'Users', icon: Icon.team, show: true },
        { to: '/settings', label: 'Shop profile', short: 'Profile', icon: Icon.gear, show: true },
      ]
    : vertical
    ? [
        { to: '/', label: 'Dashboard', short: 'Home', icon: Icon.home, show: true, main: true },
        ...vertical.nav.map((n) => ({ ...n, icon: Icon[n.icon], show: staff })),
        { to: '/expenses', label: 'Expenses', short: 'Expenses', icon: Icon.wallet, show: staff },
        { to: '/employees', label: 'Staff (HR)', short: 'Staff', icon: Icon.people, show: staff },
        ...hr,
        { to: '/staff-attendance', label: 'Staff attendance', short: 'Staff att.', icon: Icon.clock, show: staff },
        { to: '/checkin', label: 'My check-in', short: 'Check in', icon: Icon.pin, show: true, main: !staff },
        { to: '/team', label: 'Users & roles', short: 'Users', icon: Icon.team, show: true },
        { to: '/settings', label: 'Company profile', short: 'Profile', icon: Icon.gear, show: true },
      ]
    : poultry
    ? [
        { to: '/', label: 'Dashboard', short: 'Home', icon: Icon.home, show: true, main: true },
        { to: '/daily', label: 'Daily entry', short: 'Daily', icon: Icon.edit, show: staff, main: true },
        { to: '/flocks', label: 'Flocks & sheds', short: 'Flocks', icon: Icon.bird, show: staff, main: true },
        { to: '/health', label: 'Vaccines & medicine', short: 'Health', icon: Icon.syringe, show: staff, main: true },
        { to: '/sales', label: 'Sales & receivables', short: 'Sales', icon: Icon.sale, show: staff },
        { to: '/store', label: 'Feed & medicine store', short: 'Store', icon: Icon.box, show: staff },
        { to: '/expenses', label: 'Farm expenses', short: 'Expenses', icon: Icon.wallet, show: staff },
        { to: '/employees', label: 'Workers (HR)', short: 'Workers', icon: Icon.people, show: staff },
        ...hr,
        { to: '/staff-attendance', label: 'Staff attendance', short: 'Staff att.', icon: Icon.clock, show: staff },
        { to: '/checkin', label: 'My check-in', short: 'Check in', icon: Icon.pin, show: true, main: !staff },
        { to: '/team', label: 'Users & roles', short: 'Users', icon: Icon.team, show: true },
        { to: '/settings', label: 'Farm profile', short: 'Profile', icon: Icon.gear, show: true },
      ]
    : school
    ? [
        { to: '/', label: 'Dashboard', short: 'Home', icon: Icon.home, show: true, main: true },
        { to: '/students', label: 'Students', short: 'Students', icon: Icon.cap, show: staff, main: true },
        { to: '/students/cards', label: 'ID cards (QR)', short: 'ID cards', icon: Icon.scan, show: staff },
        { to: '/attendance', label: 'Attendance', short: 'Attend', icon: Icon.check, show: staff, main: true },
        { to: '/fees', label: 'Fees', short: 'Fees', icon: Icon.cash, show: staff, main: true },
        { to: '/exams', label: 'Exams & results', short: 'Exams', icon: Icon.book, show: staff, main: true },
        { to: '/classes', label: 'Classes & subjects', short: 'Classes', icon: Icon.grid, show: staff },
        { to: '/expenses', label: 'Expenses', short: 'Expenses', icon: Icon.wallet, show: staff },
        { to: '/employees', label: 'Staff (HR)', short: 'Staff', icon: Icon.people, show: staff },
        ...hr,
        { to: '/staff-attendance', label: 'Staff attendance', short: 'Staff att.', icon: Icon.clock, show: staff },
        { to: '/checkin', label: 'My check-in', short: 'Check in', icon: Icon.pin, show: true, main: !staff },
        { to: '/team', label: 'Users & roles', short: 'Users', icon: Icon.team, show: true },
        { to: '/settings', label: 'School profile', short: 'Profile', icon: Icon.gear, show: true },
      ]
    : [
        { to: '/', label: 'Dashboard', short: 'Home', icon: Icon.home, show: true, main: true },
        { to: '/employees', label: 'Employees', short: 'Staff', icon: Icon.people, show: staff, main: true },
        { to: '/staff-attendance', label: 'Staff attendance', short: 'Attend', icon: Icon.clock, show: staff, main: true },
        { to: '/checkin', label: 'My check-in', short: 'Check in', icon: Icon.pin, show: true, main: !staff },
        { to: '/expenses', label: 'Expenses', short: 'Expenses', icon: Icon.wallet, show: staff, main: true },
        ...hr,
        { to: '/team', label: 'Users & roles', short: 'Users', icon: Icon.team, show: true },
        { to: '/settings', label: 'Company', short: 'Company', icon: Icon.gear, show: true },
      ]
  if (api.mode === 'demo') {
    // Shared demo modules: CRM and tasks for every industry, owner panel for the platform owner.
    const at = Math.max(1, all.findIndex((l) => l.to === '/expenses' || l.to === '/shop/expenses'))
    all.splice(at, 0,
      school ? { to: '/crm', label: 'Admissions', short: 'Admissions', icon: Icon.crm, show: staff } : { to: '/crm', label: 'Customers (CRM)', short: 'CRM', icon: Icon.crm, show: staff },
      { to: '/tasks', label: 'Tasks', short: 'Tasks', icon: Icon.task, show: true },
    )
    all.push({ to: '/owner', label: 'Owner panel (Bhulan)', short: 'Owner', icon: Icon.owner, show: true })
  }
  // The Bhulan platform owner sees the owner panel on the live site too (for user activity).
  const [platformAdmin, setPlatformAdmin] = useState(false)
  useEffect(() => { if (api.mode === 'live' && api.activity) void api.activity.isAdmin().then(setPlatformAdmin) }, [user.id])
  if (api.mode === 'live' && platformAdmin) all.push({ to: '/owner', label: 'Owner panel (Bhulan)', short: 'Owner', icon: Icon.owner, show: true })
  const links = all.filter((l) => l.show)
  // Which module the user is in, by the menu item that matches the address best.
  const path = useLocation().pathname
  const here = links.filter((l) => l.to === '/' ? path === '/' : path === l.to || path.startsWith(l.to + '/'))
    .sort((a, b) => b.to.length - a.to.length)[0]
  const moduleName = here?.label ?? (path.startsWith('/owner') ? 'Owner panel (Bhulan)' : path.split('/')[1] || 'Dashboard')
  // Bhulan's own owner-panel visits are not counted as client usage.
  useActivityTracker(path.startsWith('/owner') ? undefined : api.activity, company.id, user.id, user.fullName ?? user.email, moduleName)
  const [more, setMore] = useState(false)
  const [lockOn, setLockOn] = useState(lockEnabled)
  // A JazzCash SMS shared into the Android app opens the Easypaisa & JazzCash page.
  useEffect(() => {
    if (!shop) return
    const go = () => nav('/shop/agent')
    window.addEventListener('bhulanShare', go)
    // Opened by a share while the app was closed: the text is waiting.
    const c = (window as unknown as { Capacitor?: { isNativePlatform?: () => boolean; nativePromise?: (p: string, m: string) => Promise<unknown> } }).Capacitor
    if (c?.isNativePlatform?.() && c.nativePromise) c.nativePromise('ShareIn', 'has').then((r) => { if ((r as { value?: boolean })?.value) go() }).catch(() => { /* older app */ })
    return () => window.removeEventListener('bhulanShare', go)
  }, [shop, nav])
  // The shop's phone header is teal, so the Android status bar uses light icons there.
  useEffect(() => {
    const c = (window as unknown as { Capacitor?: { isNativePlatform?: () => boolean; nativePromise?: (p: string, m: string, o?: object) => Promise<unknown> } }).Capacitor
    if (c?.isNativePlatform?.() && c.nativePromise) c.nativePromise('SystemBars', 'setStyle', { style: shop ? 'DARK' : 'LIGHT', bar: 'StatusBar' }).catch(() => { /* older app */ })
  }, [shop])

  return (
    <div className={'shell' + (shop ? ' shop' : '')}>
      <aside className="sidebar">
        <div className={'brand brand-client' + (company.logo ? ' has-logo' : '')}>
          <CompanyMark company={company} />
          <div className="brand-text"><strong>{company.name}</strong>{company.city && <span>{company.city}</span>}</div>
        </div>
        {(memberships.length > 1 || api.mode === 'demo' || platformAdmin) && <div className="company-switch">
          <span className="muted-light">Company</span>
          {memberships.length > 1 ? (
            <select value={company.id} onChange={(e) => { selectCompany(e.target.value); nav('/') }}>
              {memberships.map((m) => <option key={m.company.id} value={m.company.id}>{m.company.name}</option>)}
            </select>
          ) : (
            <strong>{company.name}</strong>
          )}
          {api.mode === 'demo' ? <button className="link-light" onClick={() => nav('/new-company')}>+ Add another company</button>
            : platformAdmin && <button className="link-light" onClick={() => nav('/owner')}>+ Add client company</button>}
        </div>}
        <nav className="side-nav">
          {links.map((l) => (
            <NavLink key={l.to} to={l.to} end={l.to === '/'}>
              <Svg d={l.icon} /> {l.label}
            </NavLink>
          ))}
        </nav>
        {api.mode === 'demo' && (
          <div className="demo-note">
            <strong>Demo mode</strong>
            <span>Sample data, saved in this browser only.</span>
            <button className="link-light" onClick={() => { resetDemo(); location.reload() }}>Reset demo data</button>
            {liveAvailable && <button className="link-light" onClick={exitDemo}>Exit demo</button>}
          </div>
        )}
        <PoweredBy dark />
      </aside>

      <div className="main">
        <header className="topbar">
          <span className="topbar-logo"><CompanyMark company={company} small /></span>
          <span className="topbar-company">{company.name}</span>
          <div className="user-menu">
            <LangSwitch />
            <button className="avatar" onClick={() => setMenu((m) => !m)} aria-label="Account menu">
              {initials(user.fullName || user.email)}
            </button>
            {menu && (
              <div className="menu" onMouseLeave={() => setMenu(false)}>
                <div className="menu-head">
                  <strong>{user.fullName || user.email}</strong>
                  <span className="muted">{user.email}</span>
                  <span className="muted">{roleLabel} at {company.name}</span>
                </div>
                <a className="menu-link" href={APK_URL} target="_blank" rel="noreferrer">Get the Android app</a>
                {lockSupported() && <button onClick={() => { setLockEnabled(!lockOn); setLockOn(!lockOn) }}>{tr('Fingerprint lock')}: {lockOn ? tr('On') : tr('Off')}</button>}
                <button onClick={() => { setMenu(false); nav('/reset-password') }}>Change password</button>
                <button onClick={() => api.signOut()}>Sign out</button>
              </div>
            )}
          </div>
        </header>
        {api.mode === 'demo' && liveAvailable && (
          <div className="demo-banner">
            <span><strong>Demo data.</strong> Sample companies, saved only in this browser.</span>
            <button className="btn btn-sm btn-ghost" onClick={exitDemo}>Exit demo</button>
          </div>
        )}
        {company.status === 'suspended' && <div className="suspend-bar">{tr('This company is suspended by Bhulan. Its users cannot sign in until it is re-activated.')}</div>}
        <main className="content">
          <Outlet />
        </main>
      </div>

      <nav className="bottom-nav">
        {links.filter((l) => l.main).map((l) => (
          <NavLink key={l.to} to={l.to} end={l.to === '/'} onClick={() => setMore(false)}>
            <Svg d={l.icon} /> <span>{l.short}</span>
          </NavLink>
        ))}
        {links.some((l) => !l.main) && (
          <button className={more ? 'active' : ''} onClick={() => setMore((m) => !m)}><Svg d={Icon.grid} /> <span>More</span></button>
        )}
      </nav>
      <AppLock company={company} />
      {more && (
        <div className="more-sheet" onClick={() => setMore(false)}>
          <div className="more-panel" onClick={(e) => e.stopPropagation()}>
            {memberships.length > 1 && (
              <select value={company.id} onChange={(e) => { selectCompany(e.target.value); setMore(false); nav('/') }}>
                {memberships.map((m) => <option key={m.company.id} value={m.company.id}>{m.company.name}</option>)}
              </select>
            )}
            {links.filter((l) => !l.main).map((l) => (
              <NavLink key={l.to} to={l.to} onClick={() => setMore(false)}><Svg d={l.icon} /> {l.label}</NavLink>
            ))}
            {api.mode === 'demo' && <button className="btn btn-ghost btn-sm" onClick={() => { resetDemo(); location.reload() }}>Reset demo data</button>}
            <PoweredBy />
          </div>
        </div>
      )}
    </div>
  )
}

export const APK_URL = 'https://github.com/atifasghar9/bhulan-app/releases/download/android-latest/bhulan-erp.apk'

export function LangSwitch() {
  return (
    <div className="lang-switch" translate="no">
      <button className={lang === 'en' ? 'on' : ''} onClick={() => lang !== 'en' && setLang('en')}>English</button>
      <button className={lang === 'ur' ? 'on' : ''} onClick={() => lang !== 'ur' && setLang('ur')} lang="ur">اردو</button>
    </div>
  )
}

/** The client's own logo (set by Bhulan in the owner panel, or by the client in their profile), else their initials. */
export function CompanyMark({ company, small }: { company: { name: string; logo?: string | null }; small?: boolean }) {
  return company.logo
    ? <img className={'co-logo' + (small ? ' sm' : '')} src={company.logo} alt={company.name} />
    : <span className={'co-mono' + (small ? ' sm' : '')} aria-hidden>{initials(company.name)}</span>
}

/** "Powered by Bhulan ERP" with the dolphin mark, inside every client's app. */
export function PoweredBy({ dark }: { dark?: boolean }) {
  return (
    <a className={'powered' + (dark ? ' dark' : '')} href="https://bhulanerp.com" target="_blank" rel="noreferrer" translate="no">
      <img src="./favicon.png" alt="" width="18" height="18" /> <span>Powered by <b>Bhulan ERP</b></span>
    </a>
  )
}
