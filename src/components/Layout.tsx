import { useState } from 'react'
import { NavLink, Outlet, useNavigate } from 'react-router-dom'
import { api } from '../lib/api'
import { resetDemo } from '../lib/demoApi'
import { useCompany } from '../lib/session'
import { ROLES, can } from '../lib/types'
import { initials } from '../lib/format'

const Icon = {
  home: 'M3 11l9-7 9 7v9a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z',
  people: 'M16 11a4 4 0 1 0-4-4 4 4 0 0 0 4 4zM8 12a3 3 0 1 0-3-3 3 3 0 0 0 3 3zm8 1c-2.7 0-8 1.3-8 4v3h16v-3c0-2.7-5.3-4-8-4zM8 14c-.3 0-.7 0-1 .1C4.6 14.4 1 15.5 1 17.5V20h5v-3c0-1.2.6-2.2 2-3z',
  team: 'M12 2l8 4v6c0 5-3.4 8.7-8 10-4.6-1.3-8-5-8-10V6z',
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

  const links = [
    { to: '/', label: 'Dashboard', icon: Icon.home, show: true },
    { to: '/employees', label: 'Employees', icon: Icon.people, show: can.viewEmployees(role) },
    { to: '/team', label: 'Users & roles', icon: Icon.team, show: true },
    { to: '/settings', label: 'Company', icon: Icon.gear, show: true },
  ].filter((l) => l.show)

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
        {links.map((l) => (
          <NavLink key={l.to} to={l.to} end={l.to === '/'}>
            <Svg d={l.icon} /> <span>{l.label === 'Users & roles' ? 'Users' : l.label}</span>
          </NavLink>
        ))}
      </nav>
    </div>
  )
}
