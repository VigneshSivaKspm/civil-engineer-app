export const BUILDING_TYPES = ['Independent House', 'Villa', 'Apartment', 'Commercial Building', 'Shopping Complex', 'Office', 'Industrial Building', 'Warehouse', 'Renovation', 'Interior Work', 'Other']
export const CONTRACT_TYPES = ['Full Construction', 'Labour Only', 'Material and Labour', 'Square-Foot Based', 'Fixed Price', 'Cost Plus', 'Consultancy', 'Interior Contract']
export const PROJECT_STATUSES = ['Upcoming', 'Ongoing', 'Completed', 'Delayed', 'On Hold']
export const STAGE_STATUSES = ['Not Started', 'Scheduled', 'In Progress', 'Waiting for Materials', 'Waiting for Approval', 'Delayed', 'On Hold', 'Completed', 'Verified']
export const EMPLOYEE_CATEGORIES = ['Site Engineer', 'Supervisor', 'Junior Engineer', 'Architect', 'Accountant', 'Mason', 'Helper', 'Carpenter', 'Electrician', 'Plumber', 'Painter', 'Welder', 'Driver', 'Machine Operator', 'Other']
export const SALARY_TYPES = ['Daily', 'Weekly', 'Monthly', 'Hourly', 'Contract', 'Quantity']
export const ATTENDANCE_STATUSES = ['Present', 'Absent', 'Half Day', 'Paid Leave', 'Unpaid Leave', 'Weekly Holiday', 'Overtime']
export const PRIORITIES = ['Low', 'Medium', 'High', 'Urgent']
export const TASK_STATUSES = ['Assigned', 'In Progress', 'Blocked', 'Submitted for Review', 'Completed', 'Rejected', 'Cancelled']
export const MATERIAL_CATEGORIES = ['Cement', 'Steel', 'M-Sand', 'P-Sand', 'River Sand', 'Bricks', 'Hollow Blocks', 'AAC Blocks', 'Aggregates', 'Concrete', 'Electrical Materials', 'Plumbing Materials', 'Tiles', 'Paint', 'Wood', 'Glass', 'Sanitary Items', 'Hardware', 'Waterproofing', 'Other']
export const MATERIAL_UNITS = ['Bags', 'Kg', 'Tonnes', 'Nos', 'Cft', 'Sqft', 'Litres', 'Metres', 'Cum', 'Boxes']
export const EXPENSE_CATEGORIES = ['Material Purchases', 'Labour Wages', 'Salaries', 'Transportation', 'Fuel', 'Machinery Rental', 'Equipment', 'Food', 'Electricity', 'Water', 'Government Fees', 'Architect Fees', 'Consultancy', 'Subcontractor Payments', 'Site Maintenance', 'Office Expenses', 'Miscellaneous']
export const PAYMENT_METHODS = ['Cash', 'UPI', 'Bank Transfer', 'Cheque', 'Demo Online Payment']
export const EXPENSE_MODES = ['Cash', 'Petty Cash', 'UPI', 'Bank Transfer', 'Cheque', 'Credit']
export const WEATHER = ['Sunny', 'Cloudy', 'Light Rain', 'Heavy Rain', 'Hot and Humid', 'Windy']
export const APPROVAL_CATEGORIES = ['Floor Plan', 'Elevation', 'Tiles', 'Paint Colours', 'Doors', 'Windows', 'Bathroom Fittings', 'Kitchen', 'Electrical Fittings', 'Interior Design']
export const WEEKDAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday']
export const DOC_FOLDERS = ['Agreements', 'Drawings', 'Approvals', 'Quotations', 'Receipts', 'Warranty', 'Handover', 'Quality', 'Identity', 'Other']
export const LEAVE_TYPES = ['Casual Leave', 'Sick Leave', 'Festival Leave', 'Unpaid Leave']
export const LEAD_SOURCES = ['Referral', 'Walk-in', 'Website', 'Social Media', 'Site Board', 'Newspaper']

/** Weighted default plan; weights add up to exactly 100. */
export const DEFAULT_STAGES: { title: string; weight: number }[] = [
  ['Site Inspection', 1], ['Land Measurement', 1], ['Planning and Design', 3], ['Customer Approval', 1], ['Planning Permissions', 2],
  ['Site Cleaning', 1], ['Excavation', 3], ['Foundation', 6], ['Footing', 4], ['Plinth Beam', 3], ['Basement Filling', 2],
  ['Column Work', 6], ['Brickwork', 8], ['Lintel Work', 3], ['Roof Shuttering', 4], ['Reinforcement', 4], ['Roof Concreting', 6],
  ['Curing', 2], ['Electrical Conduits', 3], ['Plumbing', 3], ['Plastering', 7], ['Waterproofing', 2], ['Flooring', 6],
  ['Doors and Windows', 4], ['Painting', 4], ['Electrical Fittings', 2], ['Sanitary Fittings', 2], ['Interior Work', 2],
  ['Compound Wall', 2], ['Exterior Finishing', 1], ['Final Inspection', 0.5], ['Corrections', 0.5], ['Cleaning', 0.5], ['Final Handover', 0.5],
].map(([title, weight]) => ({ title: title as string, weight: weight as number }))

export const DEFAULT_MILESTONES = [
  { title: 'Booking Advance', percent: 10, stageTitle: 'Site Inspection' },
  { title: 'Foundation', percent: 15, stageTitle: 'Foundation' },
  { title: 'Column Completion', percent: 15, stageTitle: 'Column Work' },
  { title: 'Roof Completion', percent: 20, stageTitle: 'Roof Concreting' },
  { title: 'Brickwork', percent: 15, stageTitle: 'Brickwork' },
  { title: 'Plastering', percent: 10, stageTitle: 'Plastering' },
  { title: 'Flooring and Finishing', percent: 10, stageTitle: 'Flooring' },
  { title: 'Handover', percent: 5, stageTitle: 'Final Handover' },
]

export const PERMISSIONS = [
  'view_site_tasks', 'mark_team_attendance', 'submit_daily_reports', 'request_materials', 'receive_materials', 'submit_expenses', 'view_drawings', 'report_safety',
] as const
export type Permission = (typeof PERMISSIONS)[number]
export const PERMISSION_LABELS: Record<Permission, string> = {
  view_site_tasks: 'View all site tasks',
  mark_team_attendance: 'Mark team attendance',
  submit_daily_reports: 'Submit daily reports',
  request_materials: 'Request materials',
  receive_materials: 'Receive materials',
  submit_expenses: 'Submit expenses',
  view_drawings: 'View authorised drawings',
  report_safety: 'Report safety issues',
}
