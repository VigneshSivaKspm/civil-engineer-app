import { Check, X } from 'lucide-react'
import type { LeaveRequest } from '@/types'
import { ResourcePage } from '@/components/common/ResourcePage'
import { openForm, run } from '@/components/ui/dialogs'
import { decideLeave, requestLeave } from '@/store/actions'
import { LEAVE_TYPES } from '@/data/constants'
import { today } from '@/utils/format'
import { useScope } from '../scope'
import { employeeOptions } from '../forms'

export function leaveForm(employeeId?: string) {
  openForm({
    title: 'Leave Request',
    fields: [
      ...(employeeId ? [] : [{ name: 'employeeId', label: 'Employee', type: 'select' as const, options: employeeOptions, required: true, full: true }]),
      { name: 'type', label: 'Leave type', type: 'select', options: LEAVE_TYPES, required: true },
      { name: 'from', label: 'From', type: 'date', required: true },
      { name: 'to', label: 'To', type: 'date', required: true },
      { name: 'reason', label: 'Reason', type: 'textarea', required: true },
    ],
    initial: { type: 'Casual Leave', from: today(), to: today() },
    submitLabel: 'Submit',
    success: 'Leave request submitted',
    onSubmit: (v) => requestLeave({ employeeId: employeeId ?? String(v.employeeId), type: String(v.type), from: String(v.from), to: String(v.to), reason: String(v.reason) }),
  })
}

export default function LeavesPage() {
  const { db, user, eng, employeeName } = useScope()
  return (
    <ResourcePage<LeaveRequest>
      title="Leave Requests"
      rows={db.leaves.filter((l) => eng || l.employeeId === user.employeeId).sort((a, b) => b.from.localeCompare(a.from))}
      name={(l) => (eng ? employeeName(l.employeeId) : l.type)}
      sub={(l) => l.reason}
      status={(l) => l.status}
      tabs={['Pending', 'Approved', 'Rejected']}
      columns={[
        { label: 'Leave type', value: (l) => l.type },
        { label: 'From', value: (l) => l.from, kind: 'date' },
        { label: 'To', value: (l) => l.to, kind: 'date' },
        { label: 'Days', value: (l) => l.days, kind: 'number' },
        { label: 'Status', value: (l) => l.status, kind: 'status' },
      ]}
      dateOf={(l) => l.from}
      filters={[{ label: 'Leave type', get: (l) => l.type }]}
      add={{ label: 'Apply leave', onClick: () => leaveForm(user.employeeId) }}
      actions={eng ? [
        { label: 'Approve', icon: <Check size={15} />, variant: 'success', show: (l) => l.status === 'Pending', onClick: (l) => void run(() => decideLeave(l.id, true), 'Leave approved') },
        { label: 'Reject', icon: <X size={15} />, show: (l) => l.status === 'Pending', onClick: (l) => void run(() => decideLeave(l.id, false), 'Leave rejected') },
      ] : undefined}
    />
  )
}
