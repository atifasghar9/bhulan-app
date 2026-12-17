import { HashRouter, Navigate, Route, Routes } from 'react-router-dom'
import { SessionProvider, useSession } from './lib/session'
import Layout from './components/Layout'
import { Login, ForgotPassword, ResetPassword } from './pages/Auth'
import CreateCompany from './pages/CreateCompany'
import Dashboard from './pages/Dashboard'
import Employees from './pages/Employees'
import EmployeeForm from './pages/EmployeeForm'
import EmployeeView from './pages/EmployeeView'
import Team from './pages/Team'
import Settings from './pages/Settings'
import { Spinner } from './components/ui'
import Expenses from './pages/Expenses'
import Classes from './school/Classes'
import Students from './school/Students'
import StudentForm from './school/StudentForm'
import StudentView from './school/StudentView'
import Attendance from './school/Attendance'
import Fees from './school/Fees'
import Receipt from './school/Receipt'
import Exams from './school/Exams'
import ExamDetail from './school/ExamDetail'
import ReportCard from './school/ReportCard'
import SchoolDashboard from './school/SchoolDashboard'
import IdCards from './school/IdCards'
import ScanAttendance from './school/ScanAttendance'
import CheckIn from './pages/CheckIn'
import StaffAttendance from './pages/StaffAttendance'
import { isPoultry, isSchool, isShop } from './industries'
import ShopDashboard from './shop/ShopDashboard'
import Wallets from './shop/Wallets'
import Agent from './shop/Agent'
import ShopSales from './shop/ShopSales'
import ShopExpenses from './shop/ShopExpenses'
import Savings from './shop/Savings'
import CashCheck from './shop/CashCheck'
import ShopLoans from './shop/Loans'
import PoultryDashboard from './poultry/PoultryDashboard'
import Flocks from './poultry/Flocks'
import FlockView from './poultry/FlockView'
import DailyEntry from './poultry/DailyEntry'
import HealthSchedule from './poultry/Health'
import Store from './poultry/Store'
import Sales from './poultry/Sales'
import Loans, { LoanView } from './hr/Loans'
import Payroll, { Payslip } from './hr/Payroll'
import { EntityList, EntityView } from './generic/EntityPages'
import { VERTICALS, verticalOf } from './verticals'
import { CrmHome, TaskBoard } from './shared/crm'
import OwnerPanel from './owner/OwnerPanel'
import { can } from './lib/types'
import { api } from './lib/api'

function Home() {
  const { company, role } = useSession()
  if (!role || !can.viewEmployees(role)) return <Dashboard />
  if (isSchool(company)) return <SchoolDashboard />
  if (isPoultry(company)) return <PoultryDashboard />
  if (isShop(company)) return <ShopDashboard />
  const v = verticalOf(company)
  if (v) return <v.Dashboard />
  return <Dashboard />
}

/** Owner panel on its own page, for the platform owner who has no company of his own. */
function OwnerShell() {
  return (
    <div className="owner-shell">
      <header className="topbar">
        <img className="topbar-logo owner-logo" src="./logo.png" alt="Bhulan ERP" />
        <span className="topbar-company">Bhulan ERP · Owner</span>
        <div className="user-menu"><button className="btn btn-sm btn-ghost" onClick={() => api.signOut()}>Sign out</button></div>
      </header>
      <main className="content"><OwnerPanel /></main>
    </div>
  )
}

function Gate() {
  const { loading, user, memberships, platformAdmin } = useSession()
  if (loading) return <div className="center-screen"><Spinner /></div>

  if (!user) {
    return (
      <Routes>
        <Route path="/login" element={<Login />} />
        <Route path="/forgot" element={<ForgotPassword />} />
        <Route path="*" element={<Navigate to="/login" replace />} />
      </Routes>
    )
  }

  // The Bhulan platform owner with no company of his own: straight to the owner panel.
  if (memberships.length === 0 && platformAdmin) {
    return (
      <Routes>
        <Route path="/reset-password" element={<ResetPassword />} />
        <Route path="/owner" element={<OwnerShell />} />
        <Route path="*" element={<Navigate to="/owner" replace />} />
      </Routes>
    )
  }

  if (memberships.length === 0) {
    return (
      <Routes>
        <Route path="/reset-password" element={<ResetPassword />} />
        <Route path="/new-company" element={<CreateCompany />} />
        <Route path="*" element={<Navigate to="/new-company" replace />} />
      </Routes>
    )
  }

  return (
    <Routes>
      <Route path="/reset-password" element={<ResetPassword />} />
      <Route path="/new-company" element={platformAdmin ? <Navigate to="/owner" replace /> : <CreateCompany />} />
      <Route element={<Layout />}>
        <Route path="/" element={<Home />} />
        <Route path="/classes" element={<Classes />} />
        <Route path="/students" element={<Students />} />
        <Route path="/students/new" element={<StudentForm />} />
        <Route path="/students/cards" element={<IdCards />} />
        <Route path="/students/:id" element={<StudentView />} />
        <Route path="/students/:id/edit" element={<StudentForm />} />
        <Route path="/attendance" element={<Attendance />} />
        <Route path="/attendance/scan" element={<ScanAttendance />} />
        <Route path="/checkin" element={<CheckIn />} />
        <Route path="/staff-attendance" element={<StaffAttendance />} />
        <Route path="/fees" element={<Fees />} />
        <Route path="/fees/receipt/:id" element={<Receipt />} />
        <Route path="/exams" element={<Exams />} />
        <Route path="/exams/:id" element={<ExamDetail />} />
        <Route path="/exams/:id/report/:sid" element={<ReportCard />} />
        <Route path="/expenses" element={<Expenses />} />
        <Route path="/flocks" element={<Flocks />} />
        <Route path="/flocks/:id" element={<FlockView />} />
        <Route path="/daily" element={<DailyEntry />} />
        <Route path="/health" element={<HealthSchedule />} />
        <Route path="/store" element={<Store />} />
        <Route path="/sales" element={<Sales />} />
        <Route path="/shop/wallets" element={<Wallets />} />
        <Route path="/shop/agent" element={<Agent />} />
        <Route path="/shop/sales" element={<ShopSales />} />
        <Route path="/shop/expenses" element={<ShopExpenses />} />
        <Route path="/shop/savings" element={<Savings />} />
        <Route path="/shop/cash" element={<CashCheck />} />
        <Route path="/shop/loans" element={<ShopLoans />} />
        <Route path="/payroll" element={<Payroll />} />
        <Route path="/payroll/slip/:id" element={<Payslip />} />
        <Route path="/loans" element={<Loans />} />
        <Route path="/loans/:id" element={<LoanView />} />
        <Route path="/crm" element={<CrmHome />} />
        <Route path="/owner" element={<OwnerPanel />} />
        <Route path="/tasks" element={<TaskBoard />} />
        <Route path="/x/:key" element={<EntityList />} />
        <Route path="/x/:key/:id" element={<EntityView />} />
        {VERTICALS.flatMap((v) => v.routes).map((r) => <Route key={r.path} path={r.path} element={<r.element />} />)}
        <Route path="/employees" element={<Employees />} />
        <Route path="/employees/new" element={<EmployeeForm />} />
        <Route path="/employees/:id" element={<EmployeeView />} />
        <Route path="/employees/:id/edit" element={<EmployeeForm />} />
        <Route path="/team" element={<Team />} />
        <Route path="/settings" element={<Settings />} />
      </Route>
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  )
}

export default function App() {
  return (
    <HashRouter>
      <SessionProvider>
        <Gate />
      </SessionProvider>
    </HashRouter>
  )
}
