import { useNavigate } from 'react-router-dom'
import type { Employee } from '@/types'
import { ResourcePage } from '@/components/common/ResourcePage'
import { Avatar, StatusBadge } from '@/components/ui'
import { useT } from '@/i18n'
import { inr, today } from '@/utils/format'
import { useScope } from '../scope'
import { addEmployee } from '../forms'
import { ContactButtons } from './CustomersPage'

export default function EmployeesPage() {
  const t = useT()
  const navigate = useNavigate()
  const { db } = useScope()
  const sitesOf = (e: Employee) => db.projects.filter((p) => p.employeeIds.includes(e.id) && p.status !== 'Completed')
  const todayStatus = (e: Employee) => db.attendance.find((a) => a.employeeId === e.id && a.date === today())?.status ?? 'Not marked'
  return (
    <ResourcePage<Employee>
      title="Employees"
      rows={db.employees}
      name={(e) => e.name}
      sub={(e) => `${e.code} · ${e.designation}`}
      lead={(e) => <Avatar name={e.name} src={e.photo} />}
      status={(e) => e.status}
      tabs={['Active', 'On Leave', 'Inactive']}
      linkTo={(e) => `/engineer/employees/${e.id}`}
      columns={[
        { label: 'Category', value: (e) => e.category },
        { label: 'Salary', value: (e) => `${inr(e.salaryAmount)} / ${t(e.salaryType)}` },
        { label: 'Sites', value: (e) => sitesOf(e).length, kind: 'number' },
        { label: 'Today', value: todayStatus, kind: 'status' },
        { label: 'Mobile number', value: (e) => e.phone, detailOnly: true },
        { label: 'Joining date', value: (e) => e.joiningDate, kind: 'date', detailOnly: true },
        { label: 'Experience (years)', value: (e) => e.experience, kind: 'number', detailOnly: true },
      ]}
      filters={[
        { label: 'Category', get: (e) => e.category },
        { label: 'Salary type', get: (e) => e.salaryType },
        { label: 'Building', get: (e) => sitesOf(e)[0]?.name ?? 'Unassigned' },
      ]}
      add={{ label: 'Add Employee', onClick: addEmployee }}
      card={(e) => (
        <div className="card p-3.5">
          <button type="button" className="flex w-full items-center gap-3 text-left" onClick={() => navigate(`/engineer/employees/${e.id}`)}>
            <Avatar name={e.name} src={e.photo} size={46} />
            <span className="min-w-0 flex-1">
              <span className="block font-semibold break-words">{e.name}</span>
              <span className="block text-xs text-muted">{e.designation} · {sitesOf(e).length} {t('Sites')}</span>
            </span>
            <StatusBadge status={todayStatus(e)} />
          </button>
          <div className="mt-2 flex items-center justify-between gap-2 border-t border-line pt-2">
            <p className="num text-sm font-bold">{inr(e.salaryAmount)} <span className="text-xs font-normal text-muted">/ {t(e.salaryType)}</span></p>
            <ContactButtons phone={e.phone} name={e.name} />
          </div>
        </div>
      )}
    />
  )
}
