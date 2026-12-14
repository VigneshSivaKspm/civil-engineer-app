export interface Base {
  id: string
  companyId: string
  createdAt: string
  updatedAt: string
  createdBy: string
  archived?: boolean
}

export type Role = 'engineer' | 'employee' | 'customer' | 'family'
export type Priority = 'Low' | 'Medium' | 'High' | 'Urgent'

export interface FileRef {
  id: string
  name: string
  mime: string
  size: number
}

export interface ChecklistItem {
  text: string
  done: boolean
}

export interface Note {
  at: string
  by: string
  text: string
}

export interface User extends Base {
  name: string
  email: string
  phone: string
  password: string
  role: Role
  title: string
  employeeId?: string
  customerId?: string
}

export interface Customer extends Base {
  code: string
  name: string
  phone: string
  altPhone?: string
  email?: string
  address: string
  city: string
  district: string
  state: string
  pin: string
  companyName?: string
  customerType: string
  registeredOn: string
  notes?: string
  loginAccess: boolean
  photo?: string
}

export type SalaryType = 'Daily' | 'Weekly' | 'Monthly' | 'Hourly' | 'Contract' | 'Quantity'

export interface Employee extends Base {
  code: string
  name: string
  phone: string
  email?: string
  address?: string
  designation: string
  category: string
  skills?: string
  experience: number
  joiningDate: string
  emergencyContact?: string
  salaryType: SalaryType
  salaryAmount: number
  overtimeRate: number
  supervisorId?: string
  paymentDetails?: string
  loginAccess: boolean
  status: 'Active' | 'On Leave' | 'Inactive'
  permissionPreset: string
  photo?: string
  salaryHistory: { date: string; amount: number; note: string }[]
  leaveBalance: number
}

export type ProjectStatus = 'Upcoming' | 'Ongoing' | 'Completed' | 'Delayed' | 'On Hold'

export interface Project extends Base {
  code: string
  name: string
  customerId: string
  type: string
  contractType: string
  description?: string
  image: string
  address: string
  city: string
  district: string
  pin?: string
  lat?: number
  lng?: number
  landArea: number
  builtUpArea: number
  areaUnit: string
  floors: number
  rooms: number
  specifications?: string
  ratePerSqft: number
  contractValue: number
  materialBudget: number
  labourBudget: number
  machineryBudget: number
  otherBudget: number
  advance: number
  estimatedCost: number
  startDate: string
  endDate: string
  supervisorId?: string
  employeeIds: string[]
  subcontractorIds: string[]
  workingDays: string[]
  status: ProjectStatus
  agreement?: FileRef[]
}

export type StageStatus =
  | 'Not Started' | 'Scheduled' | 'In Progress' | 'Waiting for Materials' | 'Waiting for Approval'
  | 'Delayed' | 'On Hold' | 'Completed' | 'Verified'

export interface Stage extends Base {
  projectId: string
  title: string
  description?: string
  order: number
  plannedStart: string
  plannedEnd: string
  actualStart?: string
  actualEnd?: string
  status: StageStatus
  assigneeIds: string[]
  budget: number
  actualCost: number
  weight: number
  completion: number
  publishedCompletion: number
  publishedStatus: StageStatus
  checklist: ChecklistItem[]
  materials?: string
  remarks?: string
  inspectionNotes?: string
  verified: boolean
  photos?: FileRef[]
}

export interface Milestone extends Base {
  projectId: string
  title: string
  percent: number
  stageTitle: string
  order: number
  dueDate: string
}

export type TaskStatus = 'Assigned' | 'In Progress' | 'Blocked' | 'Submitted for Review' | 'Completed' | 'Rejected' | 'Cancelled'

export interface Task extends Base {
  projectId: string
  title: string
  description?: string
  floor?: string
  room?: string
  stageId?: string
  assigneeId: string
  teamIds: string[]
  startDate: string
  dueDate: string
  priority: Priority
  status: TaskStatus
  materials?: string
  estimatedCost: number
  checklist: ChecklistItem[]
  attachments: FileRef[]
  customerVisible: boolean
  reminder?: string
  comments: Note[]
  history: Note[]
  submissionNote?: string
  pauseReason?: string
}

export type AttendanceStatus = 'Present' | 'Absent' | 'Half Day' | 'Paid Leave' | 'Unpaid Leave' | 'Weekly Holiday' | 'Overtime'

export interface Attendance extends Base {
  employeeId: string
  projectId: string
  date: string
  status: AttendanceStatus
  checkIn?: string
  checkOut?: string
  hours: number
  overtimeHours: number
  method: 'Manual' | 'GPS' | 'Selfie' | 'QR'
  location?: string
  selfie?: FileRef
  approval: 'Pending' | 'Approved' | 'Rejected'
  note?: string
}

export interface LeaveRequest extends Base {
  employeeId: string
  type: string
  from: string
  to: string
  days: number
  reason: string
  status: 'Pending' | 'Approved' | 'Rejected'
}

export interface SalaryAdvance extends Base {
  employeeId: string
  date: string
  amount: number
  reason: string
  status: 'Requested' | 'Approved' | 'Paid' | 'Rejected'
}

export interface Payroll extends Base {
  employeeId: string
  month: string
  daysPayable: number
  baseEarnings: number
  overtimeHours: number
  overtimeAmount: number
  bonus: number
  incentive: number
  deductions: number
  deductionNote?: string
  advanceRecoveries: { advanceId: string; amount: number }[]
  status: 'Draft' | 'Approved'
}

export interface SalaryPayment extends Base {
  payrollId: string
  employeeId: string
  date: string
  amount: number
  mode: string
  reference?: string
}

export interface Supplier extends Base {
  name: string
  company: string
  phone: string
  email?: string
  address?: string
  gstin?: string
  categories: string
  paymentTerms: string
}

export interface Material extends Base {
  name: string
  category: string
  unit: string
  brand?: string
  grade?: string
  unitPrice: number
}

export interface StockItem extends Base {
  projectId: string
  materialId: string
  minStock: number
  lastVerified?: string
}

export type StockTxType =
  | 'Opening' | 'Receipt' | 'Issue' | 'Consumption' | 'Return' | 'Transfer In' | 'Transfer Out'
  | 'Wastage' | 'Damaged' | 'Supplier Return' | 'Customer Supplied' | 'Adjustment'

export interface StockTx extends Base {
  projectId: string
  materialId: string
  type: StockTxType
  qty: number
  unitPrice: number
  date: string
  refId?: string
  note?: string
}

export type RequestStatus =
  | 'Draft' | 'Requested' | 'Approved' | 'Rejected' | 'Ordered' | 'Partially Received' | 'Received' | 'Issued' | 'Closed'

export interface MaterialRequest extends Base {
  projectId: string
  requestedBy: string
  materialId: string
  brand?: string
  grade?: string
  specification?: string
  qty: number
  approvedQty?: number
  unit: string
  currentStock: number
  requiredDate: string
  purpose: string
  priority: Priority
  estimatedCost: number
  attachment?: FileRef[]
  remarks?: string
  rejectReason?: string
  poId?: string
  status: RequestStatus
}

export interface POItem {
  id: string
  materialId: string
  name: string
  unit: string
  qty: number
  rate: number
  taxPct: number
}

export interface PurchaseOrder extends Base {
  number: string
  supplierId: string
  projectId: string
  date: string
  items: POItem[]
  discount: number
  delivery: number
  expectedDate: string
  status: 'Draft' | 'Ordered' | 'Partially Received' | 'Received' | 'Cancelled'
  requestId?: string
  bill?: FileRef[]
  notes?: string
}

export interface GoodsReceipt extends Base {
  poId: string
  projectId: string
  date: string
  items: { itemId: string; materialId: string; qty: number }[]
  value: number
  note?: string
}

export interface SupplierPayment extends Base {
  supplierId: string
  poId: string
  date: string
  amount: number
  mode: string
  reference?: string
}

export interface SupplierQuote extends Base {
  supplierId: string
  materialId: string
  rate: number
  leadDays: number
  validTill: string
  notes?: string
}

export interface Equipment extends Base {
  name: string
  ownership: 'Owned' | 'Rented'
  projectId?: string
  rentPerDay: number
  usageHours: number
  fuelLitres: number
  status: 'Available' | 'In Use' | 'Maintenance' | 'Damaged' | 'Returned'
  returnDate?: string
  logs: { date: string; type: 'Usage' | 'Fuel' | 'Maintenance' | 'Damage' | 'Rental'; value: number; cost: number; note: string }[]
}

export interface Subcontractor extends Base {
  name: string
  company?: string
  phone: string
  trade: string
  projectId: string
  work: string
  contractValue: number
  retentionPct: number
  progress: number
  bills: { id: string; date: string; measurement: string; amount: number; status: 'Submitted' | 'Approved' }[]
}

export interface Expense extends Base {
  code: string
  title: string
  projectId?: string
  category: string
  amount: number
  date: string
  paidBy: string
  paidTo: string
  mode: string
  invoiceNo?: string
  taxAmount: number
  notes?: string
  status: 'Draft' | 'Pending' | 'Approved' | 'Rejected'
  reimbursable?: boolean
  reimbursedAt?: string
  submittedBy?: string
  refType?: 'grn' | 'subcontract' | 'equipment'
  refId?: string
  bill?: FileRef[]
  recurring?: 'None' | 'Weekly' | 'Monthly'
}

export interface CustomerPayment extends Base {
  txnId: string
  customerId: string
  projectId: string
  requestId?: string
  amount: number
  date: string
  method: string
  reference?: string
  status: 'Pending Verification' | 'Confirmed' | 'Rejected' | 'Reversed'
  proof?: FileRef[]
  receiptNo?: string
  reversedAt?: string
  reverseReason?: string
}

export interface PaymentRequest extends Base {
  number: string
  customerId: string
  projectId: string
  milestoneId?: string
  purpose: string
  amount: number
  dueDate: string
  state: 'Draft' | 'Sent' | 'Disputed' | 'Cancelled'
  viewedAt?: string
  attachments?: FileRef[]
  clarifications: Note[]
}

export type PaymentRequestStatus =
  | 'Draft' | 'Requested' | 'Viewed' | 'Partially Paid' | 'Payment Submitted' | 'Under Verification'
  | 'Paid' | 'Overdue' | 'Disputed' | 'Cancelled'

export interface LineItem {
  id: string
  section: string
  description: string
  unit: string
  qty: number
  rate: number
}

export interface Quotation extends Base {
  number: string
  customerId: string
  projectName: string
  package: string
  areaSqft: number
  ratePerSqft: number
  items: LineItem[]
  discount: number
  taxPct: number
  marginPct: number
  terms: string
  validTill: string
  status: 'Draft' | 'Sent' | 'Approved' | 'Rejected' | 'Converted'
  revision: number
  history: Note[]
  projectId?: string
}

export interface BOQ extends Base {
  projectId: string
  title: string
  items: LineItem[]
}

export interface ChangeOrder extends Base {
  number: string
  projectId: string
  requestedBy: 'Customer' | 'Engineer'
  description: string
  additionalWork?: string
  materialCost: number
  labourCost: number
  amount: number
  scheduleDays: number
  revisedEndDate?: string
  status: 'Requested' | 'Quoted' | 'Approved' | 'Rejected'
  customerComments?: string
  approvedAt?: string
  images?: FileRef[]
  history: Note[]
}

export interface Approval extends Base {
  projectId: string
  category: string
  title: string
  options: { id: string; name: string; description: string; priceDiff: number; swatch: string }[]
  selectedOptionId?: string
  status: 'Pending' | 'Approved' | 'Rejected' | 'Alternatives Requested'
  comments?: string
  references?: FileRef[]
  history: Note[]
}

export interface DailyReport extends Base {
  projectId: string
  date: string
  authorId: string
  weather: string
  stageId?: string
  workDone: string
  ongoing?: string
  pending?: string
  tomorrow?: string
  workers: number
  materialsReceived?: string
  materialsConsumed?: string
  equipment?: string
  expenses: number
  problems?: string
  delayReasons?: string
  requiredMaterials?: string
  photos: FileRef[]
  videos?: FileRef[]
  supervisorRemarks?: string
  engineerRemarks?: string
  status: 'Draft' | 'Submitted' | 'Returned' | 'Approved' | 'Published'
  hideInternal: boolean
  publishedAt?: string
}

export interface GalleryItem extends Base {
  projectId: string
  stage: string
  floor: string
  date: string
  caption: string
  src: string
  kind: 'image' | 'video'
  customerVisible: boolean
  comments: Note[]
  reportId?: string
}

export interface Doc extends Base {
  supplierId?: string
  projectId?: string
  customerId?: string
  employeeId?: string
  folder: string
  name: string
  file?: FileRef
  content?: string
  versions: { file: FileRef; at: string }[]
  customerVisible: boolean
  employeeVisible: boolean
  expiryDate?: string
}

export interface Inspection extends Base {
  projectId: string
  type: 'Quality' | 'Safety' | 'Final'
  title: string
  date: string
  inspector: string
  checklist: ChecklistItem[]
  testResults?: string
  defects?: string
  status: 'Scheduled' | 'In Progress' | 'Failed' | 'Passed' | 'Verified'
  correctiveTaskId?: string
  photos?: FileRef[]
}

export interface SafetyRecord extends Base {
  projectId: string
  kind: 'Checklist' | 'Equipment' | 'Training' | 'Incident' | 'Emergency Contact' | 'Corrective Action' | 'Site Issue'
  title: string
  date: string
  details: string
  severity: 'Low' | 'Medium' | 'High'
  status: 'Open' | 'In Progress' | 'Closed'
  reportedBy?: string
  photos?: FileRef[]
}

export interface Lead extends Base {
  name: string
  phone: string
  location: string
  requirement: string
  source: string
  budget: number
  siteVisitDate?: string
  followUpDate?: string
  status: 'New' | 'Site Visit' | 'Follow-up' | 'Quotation' | 'Negotiation' | 'Won' | 'Lost'
  customerId?: string
  projectId?: string
  notes?: string
}

export interface Complaint extends Base {
  projectId: string
  customerId: string
  title: string
  area: string
  description: string
  photos?: FileRef[]
  status: 'Open' | 'Assigned' | 'In Progress' | 'Work Done' | 'Verified' | 'Closed' | 'Reopened'
  assigneeId?: string
  response?: string
  history: Note[]
}

export interface SiteVisit extends Base {
  projectId: string
  customerId: string
  date: string
  time: string
  purpose: string
  status: 'Requested' | 'Confirmed' | 'Rescheduled' | 'Cancelled' | 'Completed'
  note?: string
}

export interface MaintenanceTicket extends Base {
  projectId: string
  customerId: string
  title: string
  description: string
  warrantyTill?: string
  chargeType: 'Free' | 'Paid'
  charge: number
  technicianId?: string
  appointmentDate?: string
  status: 'Open' | 'Scheduled' | 'In Repair' | 'Resolved' | 'Confirmed'
  history: Note[]
}

export interface Handover extends Base {
  projectId: string
  checklist: ChecklistItem[]
  warrantyStart?: string
  warrantyMonths: number
  acknowledgedAt?: string
  status: 'Preparing' | 'Ready' | 'Handed Over'
}

export interface FamilyMember extends Base {
  customerId: string
  name: string
  phone: string
  relation: string
  canView: boolean
  canSeePayments: boolean
}

export interface Conversation extends Base {
  title: string
  type: 'Direct' | 'Project' | 'Announcement'
  projectId?: string
  participantIds: string[]
}

export interface Message extends Base {
  conversationId: string
  senderId: string
  text: string
  attachments: FileRef[]
  replyToId?: string
  readBy: string[]
  important: boolean
}

export interface Notification extends Base {
  userId: string
  title: string
  body: string
  link: string
  category: string
  read: boolean
}

export interface Activity extends Base {
  actor: string
  action: string
  detail: string
  link: string
  projectId?: string
}

export interface CalendarEvent extends Base {
  title: string
  date: string
  time?: string
  type: 'Meeting' | 'Site Visit' | 'Reminder' | 'Deadline' | 'Delivery' | 'Inspection'
  projectId?: string
  notes?: string
}

export interface Calculation extends Base {
  calculator: string
  summary: string
  inputs: Record<string, string>
  results: { label: string; value: string }[]
}

export interface CashEntry extends Base {
  account: 'Cash' | 'Petty Cash'
  type: 'Opening' | 'In' | 'Out'
  date: string
  amount: number
  note: string
}

export interface Collections {
  users: User
  customers: Customer
  employees: Employee
  projects: Project
  stages: Stage
  milestones: Milestone
  tasks: Task
  attendance: Attendance
  leaves: LeaveRequest
  advances: SalaryAdvance
  payrolls: Payroll
  salaryPayments: SalaryPayment
  suppliers: Supplier
  materials: Material
  stockItems: StockItem
  stockTx: StockTx
  materialRequests: MaterialRequest
  purchaseOrders: PurchaseOrder
  goodsReceipts: GoodsReceipt
  supplierPayments: SupplierPayment
  supplierQuotes: SupplierQuote
  equipment: Equipment
  subcontractors: Subcontractor
  expenses: Expense
  payments: CustomerPayment
  paymentRequests: PaymentRequest
  quotations: Quotation
  boqs: BOQ
  changeOrders: ChangeOrder
  approvals: Approval
  dailyReports: DailyReport
  gallery: GalleryItem
  documents: Doc
  inspections: Inspection
  safety: SafetyRecord
  leads: Lead
  complaints: Complaint
  siteVisits: SiteVisit
  maintenance: MaintenanceTicket
  handovers: Handover
  family: FamilyMember
  conversations: Conversation
  messages: Message
  notifications: Notification
  activity: Activity
  events: CalendarEvent
  calculations: Calculation
  cashEntries: CashEntry
}

export type CollectionName = keyof Collections

export interface Settings {
  company: {
    name: string
    owner: string
    address: string
    phone: string
    email: string
    website: string
    gstin: string
    paymentInfo: string
    quotationTerms: string
    invoiceFooter: string
    logo?: FileRef[]
  }
  app: { dateFormat: string; units: string; grouping: 'indian' | 'international'; muted: string[] }
  work: { workStart: string; workEnd: string; weeklyHoliday: string; overtimeMultiplier: number; prorationDays: number; hoursPerDay: number }
  presets: Record<string, string[]>
  stageTemplate: { title: string; weight: number }[]
  milestoneTemplate: { title: string; percent: number; stageTitle: string }[]
  expenseCategories: string[]
  materialUnits: string[]
}

export type DB = { [K in CollectionName]: Collections[K][] } & { settings: Settings }
