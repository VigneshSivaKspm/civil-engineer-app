import { useNavigate } from 'react-router-dom'
import { Banknote, Building2, CalendarCheck, ClipboardList, FileText, ListChecks, Newspaper, PackagePlus, Receipt, ShoppingCart, UserPlus, Users } from 'lucide-react'
import { Modal } from '@/components/ui/Modal'
import { useT } from '@/i18n'
import { addCustomer, addEmployee, addExpense, addTask, materialRequestForm, recordPaymentForm, reportForm, requestPaymentForm } from '@/features/forms'

export function QuickAdd({ onClose }: { onClose: () => void }) {
  const t = useT()
  const navigate = useNavigate()
  // Close first, then act, so a route change never happens underneath the sheet.
  const run = (go: () => void) => {
    onClose()
    setTimeout(go, 0)
  }
  const items = [
    { label: 'Add Building', icon: Building2, go: () => navigate('/engineer/buildings/new') },
    { label: 'Add Customer', icon: UserPlus, go: () => addCustomer((id) => navigate(`/engineer/customers/${id}`)) },
    { label: 'Add Employee', icon: Users, go: addEmployee },
    { label: 'Assign Task', icon: ListChecks, go: () => addTask() },
    { label: 'Mark Attendance', icon: CalendarCheck, go: () => navigate('/engineer/attendance') },
    { label: 'Add Expense', icon: Receipt, go: () => addExpense() },
    { label: 'Request Payment', icon: Banknote, go: () => requestPaymentForm() },
    { label: 'Record Payment', icon: ClipboardList, go: () => recordPaymentForm() },
    { label: 'Request Materials', icon: PackagePlus, go: () => materialRequestForm() },
    { label: 'Add Purchase', icon: ShoppingCart, go: () => navigate('/engineer/purchase-orders?new=1') },
    { label: 'Daily Update', icon: Newspaper, go: () => reportForm() },
    { label: 'Create Quotation', icon: FileText, go: () => navigate('/engineer/quotations/new') },
  ]
  return (
    <Modal open onClose={onClose} title="Quick Actions" variant="sheet">
      <ul className="grid grid-cols-3 gap-2 pb-[env(safe-area-inset-bottom)]">
        {items.map((x) => (
          <li key={x.label}>
            <button type="button" onClick={() => run(x.go)} className="flex h-full min-h-24 w-full flex-col items-center justify-center gap-2 rounded-2xl border border-line p-2 text-center text-[12.5px] leading-tight font-semibold transition-colors hover:border-accent">
              <span className="flex size-10 items-center justify-center rounded-xl bg-accent/12 text-accent-dark dark:text-accent"><x.icon size={20} /></span>
              {t(x.label)}
            </button>
          </li>
        ))}
      </ul>
    </Modal>
  )
}
