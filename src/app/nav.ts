import {
  Archive, ArrowLeftRight, BadgeCheck, BarChart3, Bell, Bot, Boxes, Briefcase, Building2, Calculator, CalendarCheck, CalendarDays, CalendarOff, ClipboardList, ClipboardCheck,
  FileSpreadsheet, FileText, FolderOpen, Hammer, HardHat, Home, Images, Inbox, KeyRound, Layers, LayoutDashboard, ListChecks, MapPin, Menu, MessageSquare, MessageSquareWarning, Newspaper,
  PackageCheck, PiggyBank, Receipt, Settings, ShieldCheck, ShieldPlus, ShoppingCart, Truck, TrendingUp, User, UserCog, Users, Wallet, Wrench, type LucideIcon,
} from 'lucide-react'
import type { Role } from '@/types'

export interface NavItem { to: string; label: string; icon: LucideIcon }
export interface NavGroup { label: string; items: NavItem[] }
const i = (to: string, label: string, icon: LucideIcon): NavItem => ({ to, label, icon })

const engineer: NavGroup[] = [
  { label: 'Overview', items: [i('/engineer', 'Dashboard', LayoutDashboard), i('/engineer/calendar', 'Calendar', CalendarDays), i('/engineer/notifications', 'Notifications', Bell), i('/engineer/assistant', 'Smart Assistant', Bot)] },
  { label: 'Projects', items: [i('/engineer/buildings', 'Buildings', Building2), i('/engineer/stages', 'Construction Stages', Layers), i('/engineer/tasks', 'Tasks', ListChecks), i('/engineer/daily-reports', 'Daily Reports', Newspaper), i('/engineer/gallery', 'Site Gallery', Images), i('/engineer/inspections', 'Inspections', ClipboardCheck), i('/engineer/safety', 'Safety', ShieldCheck), i('/engineer/handover', 'Handover', KeyRound)] },
  { label: 'People', items: [i('/engineer/customers', 'Customers', Users), i('/engineer/employees', 'Employees', HardHat), i('/engineer/attendance', 'Attendance', CalendarCheck), i('/engineer/payroll', 'Payroll', Wallet), i('/engineer/leaves', 'Leave Management', CalendarOff), i('/engineer/subcontractors', 'Subcontractors', UserCog)] },
  { label: 'Materials', items: [i('/engineer/material-requests', 'Material Requests', Inbox), i('/engineer/inventory', 'Inventory', Boxes), i('/engineer/suppliers', 'Suppliers', Truck), i('/engineer/purchase-orders', 'Purchase Orders', ShoppingCart), i('/engineer/equipment', 'Equipment', Hammer)] },
  { label: 'Finance', items: [i('/engineer/payments', 'Payments', Receipt), i('/engineer/expenses', 'Expenses', PiggyBank), i('/engineer/accounts', 'Accounts', BarChart3), i('/engineer/budget', 'Budget and Profit', TrendingUp), i('/engineer/quotations', 'Quotations', FileText), i('/engineer/boq', 'BOQ', FileSpreadsheet), i('/engineer/change-orders', 'Change Orders', ArrowLeftRight)] },
  { label: 'Business', items: [i('/engineer/leads', 'Leads', Briefcase), i('/engineer/approvals', 'Design Approvals', BadgeCheck), i('/engineer/documents', 'Documents', FolderOpen), i('/engineer/reports', 'Reports', ClipboardList), i('/engineer/calculators', 'Calculators', Calculator), i('/engineer/messages', 'Messages', MessageSquare), i('/engineer/complaints', 'Complaints', MessageSquareWarning), i('/engineer/site-visits', 'Site Visits', MapPin), i('/engineer/maintenance', 'Maintenance', Wrench), i('/engineer/settings', 'Settings', Settings)] },
]

const employee: NavGroup[] = [
  { label: 'My work', items: [i('/employee', 'Home', Home), i('/employee/buildings', 'My Buildings', Building2), i('/employee/attendance', 'Attendance', CalendarCheck), i('/employee/tasks', 'My Tasks', ListChecks), i('/employee/updates', 'Daily Reports', Newspaper), i('/employee/gallery', 'Site Gallery', Images), i('/employee/documents', 'Drawings', FolderOpen)] },
  { label: 'Requests', items: [i('/employee/materials', 'Material Requests', PackageCheck), i('/employee/expenses', 'Expenses', Receipt), i('/employee/salary', 'My Salary', Wallet), i('/employee/leave', 'Leave', CalendarOff), i('/employee/issues', 'Report Issues', MessageSquareWarning), i('/employee/safety', 'Safety', ShieldPlus)] },
  { label: 'More', items: [i('/employee/messages', 'Messages', MessageSquare), i('/employee/notifications', 'Notifications', Bell), i('/employee/calculators', 'Calculators', Calculator), i('/employee/assistant', 'Smart Assistant', Bot), i('/employee/profile', 'Profile', User)] },
]

const customer: NavGroup[] = [
  { label: 'My home', items: [i('/customer', 'Home', Home), i('/customer/buildings', 'My Buildings', Building2), i('/customer/progress', 'Progress', TrendingUp), i('/customer/updates', 'Daily Updates', Newspaper), i('/customer/gallery', 'Gallery', Images), i('/customer/payments', 'Payments', Receipt), i('/customer/materials', 'Materials', Boxes)] },
  { label: 'Requests', items: [i('/customer/approvals', 'Design Approvals', BadgeCheck), i('/customer/changes', 'Change Requests', ArrowLeftRight), i('/customer/complaints', 'Complaints', MessageSquareWarning), i('/customer/visits', 'Site Visits', MapPin), i('/customer/documents', 'Documents', FolderOpen)] },
  { label: 'More', items: [i('/customer/family', 'Family Access', Users), i('/customer/warranty', 'Warranty', Archive), i('/customer/messages', 'Messages', MessageSquare), i('/customer/notifications', 'Notifications', Bell), i('/customer/profile', 'Profile', User)] },
]

export const NAV: Record<Role, NavGroup[]> = { engineer, employee, customer, family: customer }

export const BOTTOM: Record<Role, NavItem[]> = {
  engineer: [i('/engineer', 'Home', Home), i('/engineer/buildings', 'Buildings', Building2), i('#add', 'Add', Home), i('/engineer/tasks', 'Tasks', ListChecks), i('/engineer/more', 'More', Menu)],
  employee: [i('/employee', 'Home', Home), i('/employee/tasks', 'My Tasks', ListChecks), i('/employee/attendance', 'Attendance', CalendarCheck), i('/employee/updates', 'Updates', Newspaper), i('/employee/profile', 'Profile', User)],
  customer: [i('/customer', 'Home', Home), i('/customer/progress', 'Progress', TrendingUp), i('/customer/gallery', 'Gallery', Images), i('/customer/payments', 'Payments', Receipt), i('/customer/more', 'More', Menu)],
  family: [],
}
