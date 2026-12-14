/** Business forms shared by module screens, the quick-add sheet and the portals. */
import type { DB, Project, Task } from '@/types'
import { openForm } from '@/components/ui/dialogs'
import type { Field, Values } from '@/components/ui/SchemaForm'
import type { Option } from '@/components/ui/fields'
import { byId, getDb, useDb } from '@/store/db'
import { currentUser, partyOf } from '@/store/session'
import { createMaterialRequest, createPaymentRequest, createTask, log, nextNumber, notify, recordPayment, recordStock, saveReport } from '@/store/actions'
import { daysFromToday, inr, today, uid } from '@/utils/format'
import { visibleProjects } from '@/services/permissions'
import { percentOf, requestBalance } from '@/services/finance'
import { BUILDING_TYPES, EMPLOYEE_CATEGORIES, EXPENSE_MODES, PAYMENT_METHODS, PRIORITIES, SALARY_TYPES, WEATHER } from '@/data/constants'

export const projectOptions = (list?: Project[]): Option[] => {
  const u = currentUser()
  return (list ?? (u ? visibleProjects(getDb(), u) : [])).map((p) => ({ value: p.id, label: p.name }))
}
export const customerOptions = () => getDb().customers.filter((c) => !c.archived).map((c) => ({ value: c.id, label: `${c.name} · ${c.city}` }))
export const employeeOptions = () => getDb().employees.filter((e) => !e.archived && e.status !== 'Inactive').map((e) => ({ value: e.id, label: `${e.name} · ${e.designation}` }))
export const supplierOptions = () => getDb().suppliers.filter((s) => !s.archived).map((s) => ({ value: s.id, label: s.company }))
export const materialOptions = () => getDb().materials.filter((m) => !m.archived).map((m) => ({ value: m.id, label: `${m.name} (${m.unit})` }))
export const stageOptions = (projectId: unknown) => getDb().stages.filter((s) => s.projectId === projectId).sort((a, b) => a.order - b.order).map((s) => ({ value: s.id, label: s.title }))

const fixedProject = (projectId?: string): Field => ({ name: 'projectId', label: 'Building', type: 'select', required: true, options: () => projectOptions(), full: true, showIf: () => !projectId })

export const customerFields: Field[] = [
  { name: 'photo', label: 'Profile photograph', type: 'image' },
  { name: 'name', label: 'Full name', required: true },
  { name: 'customerType', label: 'Customer type', type: 'select', options: ['Individual', 'Business', 'Developer', 'Trust', 'Government'], required: true },
  { name: 'phone', label: 'Mobile number', type: 'tel', required: true },
  { name: 'altPhone', label: 'Alternative number', type: 'tel' },
  { name: 'email', label: 'Email', type: 'email' },
  { name: 'companyName', label: 'Company name' },
  { name: 'address', label: 'Address', required: true, full: true },
  { name: 'city', label: 'City', required: true },
  { name: 'district', label: 'District', required: true },
  { name: 'state', label: 'State', required: true },
  { name: 'pin', label: 'PIN code', help: '6 digit postal code' },
  { name: 'registeredOn', label: 'Registration date', type: 'date', required: true },
  { name: 'loginAccess', label: 'Customer portal access enabled (demo)', type: 'checkbox' },
  { name: 'notes', label: 'Notes', type: 'textarea' },
]
export function addCustomer(after?: (id: string) => void) {
  openForm({
    title: 'Add Customer',
    fields: customerFields,
    initial: { state: 'Tamil Nadu', customerType: 'Individual', registeredOn: today() },
    onSubmit: (v) => {
      if (v.pin && !/^\d{6}$/.test(String(v.pin))) return 'PIN code must have 6 digits'
      if (getDb().customers.some((c) => c.phone === v.phone)) return 'A customer with this mobile number already exists'
      const c = useDb.getState().add('customers', { ...v, code: nextNumber('customers', 'code', 'CUS', 3) } as never)
      log('Customer added', String(v.name), `/engineer/customers/${c.id}`)
      after?.(c.id)
    },
  })
}

export const employeeFields: Field[] = [
  { name: 'photo', label: 'Photograph', type: 'image', section: 'Personal' },
  { name: 'name', label: 'Full name', required: true, section: 'Personal' },
  { name: 'phone', label: 'Mobile number', type: 'tel', required: true, section: 'Personal' },
  { name: 'email', label: 'Email', type: 'email', section: 'Personal' },
  { name: 'emergencyContact', label: 'Emergency contact', type: 'tel', section: 'Personal' },
  { name: 'address', label: 'Address', full: true, section: 'Personal' },
  { name: 'designation', label: 'Designation', required: true, section: 'Work' },
  { name: 'category', label: 'Category', type: 'select', options: EMPLOYEE_CATEGORIES, required: true, section: 'Work' },
  { name: 'skills', label: 'Skills', section: 'Work' },
  { name: 'experience', label: 'Experience (years)', type: 'number', section: 'Work' },
  { name: 'joiningDate', label: 'Joining date', type: 'date', required: true, section: 'Work' },
  { name: 'supervisorId', label: 'Reporting supervisor', type: 'select', options: () => employeeOptions(), section: 'Work' },
  { name: 'status', label: 'Employment status', type: 'select', options: ['Active', 'On Leave', 'Inactive'], required: true, section: 'Work' },
  { name: 'permissionPreset', label: 'Permission preset', type: 'select', options: () => Object.keys(getDb().settings.presets).map((k) => ({ value: k, label: k })), required: true, section: 'Work' },
  { name: 'loginAccess', label: 'Has app login (demo)', type: 'checkbox', section: 'Work' },
  { name: 'salaryType', label: 'Salary type', type: 'select', options: SALARY_TYPES, required: true, section: 'Salary' },
  { name: 'salaryAmount', label: 'Salary amount (₹)', type: 'money', required: true, section: 'Salary', help: 'Per day, week, month or hour according to the salary type' },
  { name: 'overtimeRate', label: 'Overtime rate per hour (₹)', type: 'money', section: 'Salary' },
  { name: 'paymentDetails', label: 'Payment details', section: 'Salary' },
]
export function addEmployee() {
  openForm({
    title: 'Add Employee',
    fields: employeeFields,
    initial: { status: 'Active', salaryType: 'Daily', joiningDate: today(), permissionPreset: 'Worker', category: 'Helper' },
    onSubmit: (v) => {
      if (getDb().employees.some((e) => e.phone === v.phone)) return 'An employee with this mobile number already exists'
      useDb.getState().add('employees', { ...v, code: nextNumber('employees', 'code', 'EMP', 3), salaryHistory: [{ date: String(v.joiningDate), amount: Number(v.salaryAmount), note: 'Joining salary' }], leaveBalance: 12 } as never)
      log('Employee added', String(v.name), '/engineer/employees')
    },
  })
}

export function taskFields(projectId?: string): Field[] {
  return [
    { name: 'title', label: 'Title', required: true, full: true },
    fixedProject(projectId),
    { name: 'stageId', label: 'Construction stage', type: 'select', options: (v) => stageOptions(projectId ?? v.projectId) },
    { name: 'assigneeId', label: 'Assigned employee', type: 'select', options: () => employeeOptions(), required: true },
    { name: 'floor', label: 'Floor' },
    { name: 'room', label: 'Room' },
    { name: 'startDate', label: 'Start date', type: 'date', required: true },
    { name: 'dueDate', label: 'Deadline', type: 'date', required: true },
    { name: 'priority', label: 'Priority', type: 'select', options: PRIORITIES, required: true },
    { name: 'estimatedCost', label: 'Estimated cost (₹)', type: 'money' },
    { name: 'reminder', label: 'Reminder date', type: 'date' },
    { name: 'materials', label: 'Required materials' },
    { name: 'description', label: 'Description', type: 'textarea' },
    { name: 'checklist', label: 'Checklist (one item per line)', type: 'lines' },
    { name: 'teamIds', label: 'Assigned team', type: 'multiselect', options: () => employeeOptions() },
    { name: 'attachments', label: 'Attachments', type: 'files' },
    { name: 'customerVisible', label: 'Show to the customer once completed', type: 'checkbox' },
  ]
}
export function addTask(projectId?: string, initial: Values = {}) {
  openForm({
    title: 'Assign Task',
    fields: taskFields(projectId),
    initial: { priority: 'Medium', startDate: today(), dueDate: daysFromToday(3), ...initial },
    submitLabel: 'Assign Task',
    success: 'Task assigned',
    onSubmit: (v) => {
      if (String(v.dueDate) < String(v.startDate)) return 'Deadline cannot be before the start date'
      createTask({ ...(v as unknown as Task), projectId: projectId ?? String(v.projectId) })
    },
  })
}

export function expenseFields(projectId?: string, forEmployee = false): Field[] {
  return [
    { name: 'title', label: 'Title', required: true, full: true },
    { name: 'projectId', label: 'Building', type: 'select', options: () => projectOptions(), showIf: () => !projectId, required: forEmployee, help: forEmployee ? undefined : 'Leave empty for office expenses', full: true },
    { name: 'category', label: 'Category', type: 'select', options: () => getDb().settings.expenseCategories.filter((c) => c !== 'Salaries').map((c) => ({ value: c, label: c })), required: true },
    { name: 'amount', label: 'Amount (₹)', type: 'money', required: true, min: 1 },
    { name: 'date', label: 'Date', type: 'date', required: true },
    { name: 'mode', label: 'Payment mode', type: 'select', options: forEmployee ? ['Cash', 'UPI', 'Petty Cash'] : EXPENSE_MODES, required: true },
    { name: 'paidTo', label: 'Paid to', required: true },
    { name: 'paidBy', label: 'Paid by', required: true, showIf: () => !forEmployee },
    { name: 'invoiceNo', label: 'Invoice number' },
    { name: 'taxAmount', label: 'Tax amount (₹)', type: 'money' },
    { name: 'recurring', label: 'Repeats', type: 'select', options: ['None', 'Weekly', 'Monthly'], showIf: () => !forEmployee },
    { name: 'reimbursable', label: 'I paid this myself (reimburse me)', type: 'checkbox', showIf: () => forEmployee },
    { name: 'bill', label: 'Bill image', type: 'files' },
    { name: 'notes', label: 'Notes', type: 'textarea' },
    { name: 'allowDuplicate', label: 'Save even if this invoice number already exists', type: 'checkbox', showIf: (v) => !!v.invoiceNo },
  ]
}
export function addExpense(projectId?: string) {
  const u = currentUser()
  const forEmployee = u?.role === 'employee'
  openForm({
    title: forEmployee ? 'Submit Expense' : 'Add Expense',
    fields: expenseFields(projectId, forEmployee),
    initial: { date: today(), mode: 'Cash', paidBy: u?.name, recurring: 'None', category: 'Miscellaneous' },
    onSubmit: (v) => {
      const { allowDuplicate, ...data } = v
      const dup = data.invoiceNo && getDb().expenses.some((e) => e.invoiceNo === data.invoiceNo && e.paidTo.toLowerCase() === String(data.paidTo).toLowerCase() && e.status !== 'Rejected')
      if (dup && !allowDuplicate) return `Invoice ${data.invoiceNo} from this payee is already recorded. Tick the box below to save anyway.`
      const e = useDb.getState().add('expenses', {
        ...data, projectId: projectId ?? (data.projectId || undefined), code: nextNumber('expenses', 'code', 'EXP'),
        paidBy: forEmployee ? u!.name : data.paidBy, submittedBy: forEmployee ? u!.employeeId : undefined, status: forEmployee ? 'Pending' : 'Draft',
      } as never, u ? partyOf(u) : undefined)
      if (forEmployee) notify('user-eng', 'Expense submitted', `${u!.name} · ${e.title} · ${inr(e.amount)}`, '/engineer/expenses', 'Finance')
      log(forEmployee ? 'Expense submitted' : 'Expense recorded', `${e.title} · ${inr(e.amount)}`, '/engineer/expenses', e.projectId)
    },
    success: forEmployee ? 'Sent for approval' : 'Saved as draft. Approve it to include it in costs.',
  })
}

export function requestPaymentForm(projectId?: string, milestoneId?: string) {
  const milestones = (pid: unknown) => getDb().milestones.filter((m) => m.projectId === pid).sort((a, b) => a.order - b.order).map((m) => ({ value: m.id, label: `${m.title} (${m.percent}%)` }))
  const m = byId(getDb().milestones, milestoneId)
  const project = byId(getDb().projects, projectId)
  openForm({
    title: 'Request Payment',
    fields: [
      fixedProject(projectId),
      { name: 'milestoneId', label: 'Milestone', type: 'select', options: (v) => milestones(projectId ?? v.projectId), full: true },
      { name: 'purpose', label: 'Purpose', required: true, full: true },
      { name: 'amount', label: 'Amount (₹)', type: 'money', help: 'Leave blank to use the milestone percentage' },
      { name: 'dueDate', label: 'Due date', type: 'date', required: true },
      { name: 'attachments', label: 'Supporting documents and progress photographs', type: 'files' },
      { name: 'draft', label: 'Save as draft (do not send yet)', type: 'checkbox' },
    ],
    initial: { milestoneId, dueDate: daysFromToday(7), purpose: m ? `${m.title} payment (${m.percent}%)` : '', amount: m && project ? percentOf(project.contractValue, m.percent) : '' },
    submitLabel: 'Request Payment',
    success: 'Payment request saved',
    onSubmit: (v) => {
      const pid = projectId ?? String(v.projectId)
      const ms = byId(getDb().milestones, String(v.milestoneId))
      const p = byId(getDb().projects, pid)!
      const amount = Number(v.amount) || (ms ? percentOf(p.contractValue, ms.percent) : 0)
      return createPaymentRequest({ projectId: pid, milestoneId: ms?.id, purpose: String(v.purpose), amount, dueDate: String(v.dueDate), attachments: v.attachments as never, state: v.draft ? 'Draft' : 'Sent' })
    },
  })
}

export function recordPaymentForm(projectId?: string, requestId?: string) {
  const open = (pid: unknown) => getDb().paymentRequests.filter((r) => r.projectId === pid && r.state !== 'Cancelled' && requestBalance(getDb(), r) > 0).map((r) => ({ value: r.id, label: `${r.number} · ${r.purpose} · ${inr(requestBalance(getDb(), r))}` }))
  const r = byId(getDb().paymentRequests, requestId)
  openForm({
    title: 'Record Payment',
    fields: [
      fixedProject(projectId),
      { name: 'requestId', label: 'Against payment request', type: 'select', options: (v) => open(projectId ?? v.projectId), full: true },
      { name: 'amount', label: 'Amount (₹)', type: 'money', required: true, min: 1 },
      { name: 'method', label: 'Payment method', type: 'select', options: PAYMENT_METHODS, required: true },
      { name: 'reference', label: 'Transaction reference' },
      { name: 'date', label: 'Date', type: 'date', required: true },
      { name: 'proof', label: 'Payment proof', type: 'files' },
    ],
    initial: { requestId, date: today(), method: 'Bank Transfer', amount: r ? requestBalance(getDb(), r) : '' },
    success: 'Payment recorded and receipt generated',
    onSubmit: (v) => recordPayment({ ...(v as never as { amount: number; method: string }), projectId: projectId ?? String(v.projectId), requestId: String(v.requestId || '') || undefined }),
  })
}

export function materialRequestForm(projectId?: string) {
  const u = currentUser()!
  openForm({
    title: 'Request Materials',
    fields: [
      fixedProject(projectId),
      { name: 'materialId', label: 'Material', type: 'select', options: () => materialOptions(), required: true, full: true },
      { name: 'qty', label: 'Quantity', type: 'number', required: true, min: 0.01 },
      { name: 'requiredDate', label: 'Required date', type: 'date', required: true },
      { name: 'brand', label: 'Brand' },
      { name: 'grade', label: 'Grade' },
      { name: 'specification', label: 'Specification' },
      { name: 'priority', label: 'Priority', type: 'select', options: PRIORITIES, required: true },
      { name: 'requestedBy', label: 'Requested by', type: 'select', options: () => employeeOptions(), required: true, showIf: () => u.role === 'engineer' },
      { name: 'purpose', label: 'Purpose', required: true, full: true },
      { name: 'attachment', label: 'Attachment', type: 'files' },
      { name: 'remarks', label: 'Remarks', type: 'textarea' },
      { name: 'draft', label: 'Save as draft', type: 'checkbox' },
    ],
    initial: { priority: 'Medium', requiredDate: daysFromToday(3), requestedBy: u.employeeId ?? 'emp-1' },
    submitLabel: 'Submit',
    onSubmit: ({ draft, ...v }) => {
      createMaterialRequest({ ...(v as never as Parameters<typeof createMaterialRequest>[0]), projectId: projectId ?? String(v.projectId), requestedBy: u.employeeId ?? String(v.requestedBy), status: draft ? 'Draft' : 'Requested' })
    },
  })
}

export function stockMovementForm(projectId?: string, materialId?: string) {
  openForm({
    title: 'Stock Movement',
    fields: [
      fixedProject(projectId),
      { name: 'materialId', label: 'Material', type: 'select', options: () => materialOptions(), required: true, full: true },
      { name: 'type', label: 'Movement type', type: 'select', options: ['Opening', 'Issue', 'Consumption', 'Return', 'Transfer Out', 'Wastage', 'Damaged', 'Customer Supplied', 'Adjustment'], required: true },
      { name: 'qty', label: 'Quantity', type: 'number', required: true, min: -1e9, help: 'Adjustments may be negative' },
      { name: 'toProjectId', label: 'Transfer to building', type: 'select', options: () => projectOptions(), showIf: (v) => v.type === 'Transfer Out', required: true, full: true },
      { name: 'note', label: 'Note', full: true },
    ],
    initial: { materialId, type: 'Consumption' },
    onSubmit: (v) => recordStock({ ...(v as never as Parameters<typeof recordStock>[0]), projectId: projectId ?? String(v.projectId) }),
  })
}

export function reportFields(projectId?: string): Field[] {
  return [
    fixedProject(projectId),
    { name: 'date', label: 'Report date', type: 'date', required: true },
    { name: 'weather', label: 'Weather', type: 'select', options: WEATHER, required: true },
    { name: 'stageId', label: 'Construction stage', type: 'select', options: (v) => stageOptions(projectId ?? v.projectId) },
    { name: 'workers', label: 'Workers present', type: 'number', required: true },
    { name: 'workDone', label: 'Work completed', type: 'textarea', required: true },
    { name: 'ongoing', label: 'Ongoing work', type: 'textarea' },
    { name: 'pending', label: 'Pending work', type: 'textarea' },
    { name: 'tomorrow', label: "Tomorrow's plan", type: 'textarea' },
    { name: 'materialsReceived', label: 'Materials received' },
    { name: 'materialsConsumed', label: 'Materials consumed' },
    { name: 'equipment', label: 'Equipment used' },
    { name: 'expenses', label: 'Expenses today (₹)', type: 'money' },
    { name: 'problems', label: 'Problems' },
    { name: 'delayReasons', label: 'Delay reasons' },
    { name: 'requiredMaterials', label: 'Required materials', full: true },
    { name: 'photos', label: 'Photographs and videos', type: 'media' },
    { name: 'supervisorRemarks', label: 'Supervisor remarks', type: 'textarea' },
    { name: 'draft', label: 'Save as draft', type: 'checkbox' },
  ]
}
export function reportForm(projectId?: string, reportId?: string) {
  const u = currentUser()!
  const existing = byId(getDb().dailyReports, reportId)
  openForm({
    title: 'Daily Update',
    fields: reportFields(projectId ?? existing?.projectId),
    initial: (existing as unknown as Values) ?? { date: today(), weather: 'Sunny', workers: 0 },
    submitLabel: 'Submit',
    wide: true,
    onSubmit: ({ draft, ...v }) => {
      const pid = projectId ?? existing?.projectId ?? String(v.projectId)
      const author = existing?.authorId ?? u.employeeId ?? byId(getDb().projects, pid)?.supervisorId ?? 'emp-1'
      if (!existing && getDb().dailyReports.some((r) => r.projectId === pid && r.date === v.date && r.authorId === author)) return 'A report for this building and date already exists'
      saveReport({ ...(v as never as Parameters<typeof saveReport>[0]), projectId: pid, authorId: author, status: draft ? 'Draft' : 'Submitted', hideInternal: true }, existing?.id)
    },
  })
}

export const buildingBasicFields: Field[] = [
  { name: 'name', label: 'Building name', required: true, full: true },
  { name: 'customerId', label: 'Customer', type: 'select', options: () => customerOptions(), required: true },
  { name: 'type', label: 'Building type', type: 'select', options: BUILDING_TYPES, required: true },
  { name: 'image', label: 'Building photograph', type: 'image' },
  { name: 'description', label: 'Project description', type: 'textarea' },
]

export const documentFields = (db: DB): Field[] => [
  { name: 'name', label: 'Name', required: true, full: true },
  { name: 'folder', label: 'Folder', type: 'select', options: ['Agreements', 'Drawings', 'Approvals', 'Quotations', 'Receipts', 'Warranty', 'Handover', 'Quality', 'Identity', 'Other'], required: true },
  { name: 'projectId', label: 'Building', type: 'select', options: db.projects.map((p) => ({ value: p.id, label: p.name })) },
  { name: 'expiryDate', label: 'Expiry date', type: 'date' },
  { name: 'files', label: 'File', type: 'files', required: true },
  { name: 'customerVisible', label: 'Visible to the customer', type: 'checkbox' },
  { name: 'employeeVisible', label: 'Visible to site employees', type: 'checkbox' },
]
export function addDocument(defaults: Values = {}) {
  const fields = documentFields(getDb()).filter((f) => !(f.name in defaults))
  openForm({
    title: 'Upload Document',
    fields: fields.map((f) => (f.name === 'name' ? { ...f, required: false, help: 'Leave blank to use the file name' } : f)),
    onSubmit: (v) => {
      const files = v.files as { id: string; name: string; mime: string; size: number }[]
      const { files: _drop, ...data } = v
      files.forEach((file, i) =>
        useDb.getState().add('documents', { folder: 'Other', customerVisible: false, employeeVisible: false, ...defaults, ...data, name: files.length === 1 && data.name ? String(data.name) : file.name, file, versions: [] , id: uid(`doc${i}`) } as never),
      )
    },
  })
}
