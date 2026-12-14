import type { ComponentType } from 'react'
import { createBrowserRouter, Navigate, type RouteObject } from 'react-router-dom'
import { NotFoundPage, RouteError, UnauthorizedPage } from '@/features/auth/ErrorPages'
import LoginPage from '@/features/auth/LoginPage'
import { homeFor, useUser } from '@/store/session'
import { AppShell } from './AppShell'

/** Every screen is split into its own chunk and loaded on first visit. */
const page = <M,>(load: () => Promise<M>, pick: (m: M) => ComponentType = (m) => (m as { default: ComponentType }).default) => ({
  lazy: async () => ({ Component: pick(await load()) }),
})
const route = (path: string, loader: ReturnType<typeof page>): RouteObject => ({ path, ...loader, errorElement: <RouteError /> })

const messages = () => import('@/features/comms/MessagesPage')
const notifications = () => import('@/features/comms/NotificationsPage')
const calculators = () => import('@/features/tools/CalculatorsPage')
const assistant = () => import('@/features/tools/AssistantPage')
const gallery = () => import('@/features/work/GalleryPage')
const documents = () => import('@/features/work/DocumentsPage')
const employeePages = () => import('@/portals/employee/EmployeePages')
const customerPages = () => import('@/portals/customer/CustomerPages')
const more = () => import('@/app/MorePage')

const engineer: RouteObject[] = [
  { index: true, ...page(() => import('@/features/dashboard/DashboardPage')) },
  route('buildings', page(() => import('@/features/projects/BuildingsPage'))),
  route('buildings/new', page(() => import('@/features/projects/NewBuildingPage'))),
  route('buildings/:id', page(() => import('@/features/projects/ProjectDetail'))),
  route('stages', page(() => import('@/features/projects/StagesPage'))),
  route('tasks', page(() => import('@/features/work/TasksPage'))),
  route('daily-reports', page(() => import('@/features/work/DailyReportsPage'))),
  route('gallery', page(gallery)),
  route('documents', page(documents)),
  route('inspections', page(() => import('@/features/records/InspectionsPage'))),
  route('safety', page(() => import('@/features/records/SafetyPage'))),
  route('handover', page(() => import('@/features/records/HandoverPage'))),
  route('customers', page(() => import('@/features/people/CustomersPage'))),
  route('customers/:id', page(() => import('@/features/people/CustomerDetail'))),
  route('employees', page(() => import('@/features/people/EmployeesPage'))),
  route('employees/:id', page(() => import('@/features/people/EmployeeDetail'))),
  route('attendance', page(() => import('@/features/work/AttendancePage'))),
  route('payroll', page(() => import('@/features/work/PayrollPage'))),
  route('leaves', page(() => import('@/features/people/LeavesPage'))),
  route('subcontractors', page(() => import('@/features/records/SubcontractorsPage'))),
  route('material-requests', page(() => import('@/features/materials/RequestsPage'))),
  route('inventory', page(() => import('@/features/materials/InventoryPage'))),
  route('suppliers', page(() => import('@/features/materials/SuppliersPage'))),
  route('purchase-orders', page(() => import('@/features/materials/PurchaseOrdersPage'))),
  route('equipment', page(() => import('@/features/records/EquipmentPage'))),
  route('payments', page(() => import('@/features/finance/PaymentsPage'))),
  route('expenses', page(() => import('@/features/finance/ExpensesPage'))),
  route('accounts', page(() => import('@/features/finance/AccountsPage'))),
  route('budget', page(() => import('@/features/finance/AccountsPage'), (m) => m.BudgetPage)),
  route('quotations', page(() => import('@/features/estimates/Quotations'), (m) => m.QuotationsPage)),
  route('quotations/:id', page(() => import('@/features/estimates/Quotations'), (m) => m.QuotationEditor)),
  route('boq', page(() => import('@/features/estimates/BoqPage'))),
  route('change-orders', page(() => import('@/features/estimates/ChangeOrdersPage'))),
  route('leads', page(() => import('@/features/records/LeadsPage'))),
  route('approvals', page(() => import('@/features/estimates/ApprovalsPage'))),
  route('reports', page(() => import('@/features/tools/ReportsPage'))),
  route('calendar', page(() => import('@/features/tools/CalendarPage'))),
  route('calculators', page(calculators)),
  route('assistant', page(assistant)),
  route('messages', page(messages)),
  route('notifications', page(notifications)),
  route('complaints', page(() => import('@/features/records/ComplaintsPage'))),
  route('site-visits', page(() => import('@/features/records/SiteVisitsPage'))),
  route('maintenance', page(() => import('@/features/records/MaintenancePage'))),
  route('settings', page(() => import('@/features/settings/SettingsPage'))),
  route('more', page(more)),
  { path: '*', element: <NotFoundPage /> },
]

const employee: RouteObject[] = [
  { index: true, ...page(() => import('@/portals/employee/EmployeeHome')) },
  route('buildings', page(employeePages, (m) => m.MyBuildings)),
  route('attendance', page(() => import('@/features/work/AttendancePage'))),
  route('tasks', page(() => import('@/features/work/TasksPage'))),
  route('updates', page(() => import('@/features/work/DailyReportsPage'))),
  route('gallery', page(gallery)),
  route('documents', page(documents)),
  route('materials', page(employeePages, (m) => m.MyMaterials)),
  route('expenses', page(() => import('@/features/finance/ExpensesPage'))),
  route('salary', page(employeePages, (m) => m.MySalary)),
  route('leave', page(employeePages, (m) => m.MyLeave)),
  route('issues', page(employeePages, (m) => m.MyIssues)),
  route('safety', page(employeePages, (m) => m.MySafety)),
  route('messages', page(messages)),
  route('notifications', page(notifications)),
  route('calculators', page(calculators)),
  route('assistant', page(assistant)),
  route('profile', page(employeePages, (m) => m.MyProfile)),
  route('more', page(more)),
  { path: '*', element: <NotFoundPage /> },
]

const customer: RouteObject[] = [
  { index: true, ...page(() => import('@/portals/customer/CustomerHome')) },
  route('buildings', page(customerPages, (m) => m.CustomerBuildings)),
  route('progress', page(customerPages, (m) => m.CustomerProgress)),
  route('updates', page(customerPages, (m) => m.CustomerUpdates)),
  route('gallery', page(gallery)),
  route('payments', page(() => import('@/portals/customer/CustomerPayments'))),
  route('materials', page(customerPages, (m) => m.CustomerMaterials)),
  route('approvals', page(() => import('@/features/estimates/ApprovalsPage'))),
  route('changes', page(() => import('@/features/estimates/ChangeOrdersPage'))),
  route('complaints', page(() => import('@/features/records/ComplaintsPage'))),
  route('visits', page(() => import('@/features/records/SiteVisitsPage'))),
  route('documents', page(documents)),
  route('family', page(customerPages, (m) => m.CustomerFamily)),
  route('warranty', page(customerPages, (m) => m.CustomerWarranty)),
  route('messages', page(messages)),
  route('notifications', page(notifications)),
  route('profile', page(customerPages, (m) => m.CustomerProfile)),
  route('more', page(more)),
  { path: '*', element: <NotFoundPage /> },
]

function Root() {
  const user = useUser()
  return <Navigate to={user ? homeFor(user) : '/login'} replace />
}

export const router = createBrowserRouter([
  { path: '/', element: <Root /> },
  { path: '/login', element: <LoginPage />, errorElement: <RouteError /> },
  { path: '/unauthorized', element: <UnauthorizedPage /> },
  { path: '/engineer', element: <AppShell role="engineer" />, errorElement: <RouteError />, children: engineer },
  { path: '/employee', element: <AppShell role="employee" />, errorElement: <RouteError />, children: employee },
  { path: '/customer', element: <AppShell role="customer" />, errorElement: <RouteError />, children: customer },
  { path: '*', element: <NotFoundPage /> },
])
