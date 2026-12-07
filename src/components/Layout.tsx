import { useState } from 'react'
import { NavLink, Outlet, useNavigate } from 'react-router-dom'
import { api } from '../lib/api'
import { resetDemo } from '../lib/demoApi'
import { useCompany } from '../lib/session'
import { ROLES, can } from '../lib/types'
import { initials } from '../lib/format'
import { isSchool } from '../industries'

const Icon = {
  home: 'M3 11l9-7 9 7v9a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z',
  people: 'M16 11a4 4 0 1 0-4-4 4 4 0 0 0 4 4zM8 12a3 3 0 1 0-3-3 3 3 0 0 0 3 3zm8 1c-2.7 0-8 1.3-8 4v3h16v-3c0-2.7-5.3-4-8-4zM8 14c-.3 0-.7 0-1 .1C4.6 14.4 1 15.5 1 17.5V20h5v-3c0-1.2.6-2.2 2-3z',
  team: 'M12 2l8 4v6c0 5-3.4 8.7-8 10-4.6-1.3-8-5-8-10V6z',
  cap: 'M12 3L1 9l11 6 9-4.9V17h2V9zM5 13.2v4L12 21l7-3.8v-4L12 17z',
  check: 'M19 3H5a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V5a2 2 0 0 0-2-2zm-9 14l-5-5 1.4-1.4 3.6 3.6 7.6-7.6L19 8z',
  cash: 'M2 6h20v12H2zm10 3a3 3 0 1 0 3 3 3 3 0 0 0-3-3zM5 8v2a2 2 0 0 0 2-2zm12 0a2 2 0 0 0 2 2V8zM5 16h2a2 2 0 0 0-2-2zm14 0v-2a2 2 0 0 0-2 2z',
  book: 'M4 4h7a3 3 0 0 1 3 3v13a2 2 0 0 0-2-2H4zm16 0h-4a3 3 0 0 0-1 .2V20a2 2 0 0 1 2-2h3z',
  wallet: 'M3 7a2 2 0 0 1 2-2h13v3h1a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2zm13 6a1.5 1.5 0 1 0 1.5-1.5A1.5 1.5 0 0 0 16 13z',
  pin: 'M12 2a7 7 0 0 0-7 7c0 5.3 7 13 7 13s7-7.7 7-13a7 7 0 0 0-7-7zm0 9.5A2.5 2.5 0 1 1 14.5 9 2.5 2.5 0 0 1 12 11.5z',
  clock: 'M12 2a10 10 0 1 0 10 10A10 10 0 0 0 12 2zm1 10.4V6h-2v7.4l5.3 3.2 1-1.7z',
  grid: 'M3 3h8v8H3zm10 0h8v8h-8zM3 13h8v8H3zm10 0h8v8h-8z',
  gear: 'M12 8a4 4 0 1 0 4 4 4 4 0 0 0-4-4zm9 4l2-1.5-2-3.5-2.4.8a8 8 0 0 0-1.7-1L16.5 4h-4l-.4 2.8a8 8 0 0 0-1.7 1L8 7 6 10.5 8 12l-2 1.5L8 17l2.4-.8a8 8 0 0 0 1.7 1l.4 2.8h4l.4-2.8a8 8 0 0 0 1.7-1L21 17l2-3.5z',
}

function Svg({ d }: { d: string }) {
  return <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden><path d={d} fill="currentColor" /></svg>
}

export default function Layout() {
  const { company, role, user, memberships, selectCompany } = useCompany()
  const [menu, setMenu] = useState(false)
  const nav = useNavigate()
  const roleLabel = ROLES.find((r) => r.value === role)?.label

  const school = isSchool(company)
  const staff = can.viewEmployees(role)
  const links = (school
    ? [
        { to: '/', label: 'Dashboard', short: 'Home', icon: Icon.home, show: true, main: true },
        { to: '/students', label: 'Students', short: 'Students', icon: Icon.cap, show: staff, main: true },
        { to: '/attendance', label: 'Attendance', short: 'Attend', icon: Icon.check, show: staff, main: true },
        { to: '/fees', label: 'Fees', short: 'Fees', icon: Icon.cash, show: staff, main: true },
        { to: '/exams', label: 'Exams & results', short: 'Exams', icon: Icon.book, show: staff, main: true },
        { to: '/classes', label: 'Classes & subjects', short: 'Classes', icon: Icon.grid, show: staff },
        { to: '/expenses', label: 'Expenses', short: 'Expenses', icon: Icon.wallet, show: staff },
        { to: '/employees', label: 'Staff (HR)', short: 'Staff', icon: Icon.people, show: staff },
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
        { to: '/team', label: 'Users & roles', short: 'Users', icon: Icon.team, show: true },
        { to: '/settings', label: 'Company', short: 'Company', icon: Icon.gear, show: true },
      ]
  ).filter((l) => l.show)
  const [more, setMore] = useState(false)

  return (
    <div className="shell">
      <aside className="sidebar">
        <div className="brand">
          <img src="./logo-light.png" alt="Bhulan ERP" />
        </div>
        <div className="company-switch">
          <span className="muted-light">Company</span>
          {memberships.length > 1 ? (
            <select value={company.id} onChange={(e) => { selectCompany(e.target.value); nav('/') }}>
              {memberships.map((m) => <option key={m.company.id} value={m.company.id}>{m.company.name}</option>)}
            </select>
          ) : (
            <strong>{company.name}</strong>
          )}
          <button className="link-light" onClick={() => nav('/new-company')}>+ Add another company</button>
        </div>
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
          </div>
        )}
      </aside>

      <div className="main">
        <header className="topbar">
          <img className="topbar-logo" src="./logo.png" alt="Bhulan ERP" />
          <span className="topbar-company">{company.name}</span>
          <div className="user-menu">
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
                <button onClick={() => { setMenu(false); nav('/reset-password') }}>Change password</button>
                <button onClick={() => api.signOut()}>Sign out</button>
              </div>
            )}
          </div>
        </header>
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
          </div>
        </div>
      )}
    </div>
  )
}
