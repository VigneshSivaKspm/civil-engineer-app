import type { DB, Base, Settings, Project, Stage, TaskStatus, AttendanceStatus, SalaryType, StockTxType } from '@/types'
import { addDays, format, getDay, subMonths } from 'date-fns'
import { DEFAULT_MILESTONES, DEFAULT_STAGES, EXPENSE_CATEGORIES, MATERIAL_UNITS, PERMISSIONS } from './constants'
import { artKindFor } from './art'
import { percentOf } from '@/services/finance'

export const COMPANY_ID = 'co-1'

export const defaultSettings = (): Settings => ({
  company: {
    name: 'BuildOne Constructions',
    owner: 'Aravind Kumar',
    address: '14, Perundurai Road, Erode, Tamil Nadu 638011',
    phone: '98427 10001',
    email: 'engineer@demo.com',
    website: 'www.buildone.example',
    gstin: '33ABCDE1234F1Z5',
    paymentInfo: 'Demo Bank · A/C 000000123456 · IFSC DEMO0000001 · UPI buildone@demo',
    quotationTerms: '1. Prices are valid until the date shown.\n2. Work starts after the booking advance is received.\n3. Government approval fees are charged at actuals.\n4. Changes to the agreed scope are billed through a change order.',
    invoiceFooter: 'Thank you for building with BuildOne Constructions.',
  },
  app: { dateFormat: 'dd MMM yyyy', units: 'Feet', grouping: 'indian', muted: [] },
  work: { workStart: '09:00', workEnd: '18:00', weeklyHoliday: 'Sunday', overtimeMultiplier: 1.5, prorationDays: 26, hoursPerDay: 8 },
  presets: {
    Worker: ['report_safety'],
    Technician: ['request_materials', 'report_safety', 'view_drawings'],
    Supervisor: [...PERMISSIONS],
    Engineer: ['view_site_tasks', 'submit_daily_reports', 'request_materials', 'view_drawings', 'report_safety', 'submit_expenses'],
    Office: ['submit_expenses', 'view_drawings'],
  },
  stageTemplate: DEFAULT_STAGES.map((s) => ({ ...s })),
  milestoneTemplate: DEFAULT_MILESTONES.map((s) => ({ ...s })),
  expenseCategories: [...EXPENSE_CATEGORIES],
  materialUnits: [...MATERIAL_UNITS],
})

export function createSeed(now = new Date()): DB {
  // Deterministic PRNG so the same day always yields the same demo company.
  let state = 20260101
  const rand = () => {
    state = (state + 0x6d2b79f5) | 0
    let t = Math.imul(state ^ (state >>> 15), 1 | state)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
  const int = (a: number, b: number) => a + Math.floor(rand() * (b - a + 1))
  const pick = <T,>(a: readonly T[]) => a[Math.floor(rand() * a.length)]

  const d = (offset: number) => format(addDays(now, offset), 'yyyy-MM-dd')
  const ts = (offset: number, h = 10) => {
    const x = addDays(now, offset)
    x.setHours(h, int(0, 59), 0, 0)
    // Records stamped "today" must not be in the future.
    return (x > now ? now : x).toISOString()
  }
  const base = (id: string, offset = -30, by = 'user-eng'): Base => ({ id, companyId: COMPANY_ID, createdAt: ts(offset), updatedAt: ts(offset), createdBy: by })
  const phone = (i: number) => `9${String(8420000000 + i * 137911).slice(0, 9)}`

  const db = {
    users: [], customers: [], employees: [], projects: [], stages: [], milestones: [], tasks: [], attendance: [], leaves: [], advances: [], payrolls: [], salaryPayments: [],
    suppliers: [], materials: [], stockItems: [], stockTx: [], materialRequests: [], purchaseOrders: [], goodsReceipts: [], supplierPayments: [], supplierQuotes: [], equipment: [], subcontractors: [],
    expenses: [], payments: [], paymentRequests: [], quotations: [], boqs: [], changeOrders: [], approvals: [], dailyReports: [], gallery: [], documents: [], inspections: [], safety: [], leads: [],
    complaints: [], siteVisits: [], maintenance: [], handovers: [], family: [], conversations: [], messages: [], notifications: [], activity: [], events: [], calculations: [], cashEntries: [],
    settings: defaultSettings(),
  } as DB

  db.users.push(
    { ...base('user-eng', -400), name: 'Aravind Kumar', email: 'engineer@demo.com', phone: '9842710001', password: 'demo123', role: 'engineer', title: 'Civil Engineer' },
    { ...base('user-emp', -300), name: 'Prakash S', email: 'employee@demo.com', phone: '9842710002', password: 'demo123', role: 'employee', title: 'Site Supervisor', employeeId: 'emp-1' },
    { ...base('user-cus', -200), name: 'Karthikeyan R', email: 'customer@demo.com', phone: '9842710003', password: 'demo123', role: 'customer', title: 'Building Owner', customerId: 'cus-1' },
  )

  const customers = [
    ['Karthikeyan R', 'Erode', 'Erode', 'Individual'], ['Murugesan P', 'Gobichettipalayam', 'Erode', 'Business'], ['Lakshmi Narayanan', 'Tiruppur', 'Tiruppur', 'Individual'],
    ['Venkatesh Subramaniam', 'Coimbatore', 'Coimbatore', 'Developer'], ['Rajesh Kanna', 'Salem', 'Salem', 'Individual'], ['Annamalai Chettiar', 'Karur', 'Karur', 'Business'],
    ['Dr. Meenakshi Sundaram', 'Madurai', 'Madurai', 'Business'], ['Selvam Palanisamy', 'Namakkal', 'Namakkal', 'Business'], ['Priya Saravanan', 'Bhavani', 'Erode', 'Individual'], ['Thangavel Muthusamy', 'Perundurai', 'Erode', 'Business'],
  ]
  customers.forEach(([name, city, district, type], i) => {
    db.customers.push({
      ...base(`cus-${i + 1}`, -200 + i * 12), code: `CUS-${String(i + 1).padStart(3, '0')}`, name, phone: i === 0 ? '9842710003' : phone(i + 40),
      email: i === 0 ? 'customer@demo.com' : `${name.split(' ')[i === 6 ? 1 : 0].toLowerCase()}@example.com`,
      address: `${int(2, 98)}, ${pick(['Gandhi', 'Nehru', 'Kamarajar', 'Bharathi', 'VOC', 'Anna'])} Street`, city, district, state: 'Tamil Nadu', pin: String(638000 + i * 13 + 1),
      companyName: type === 'Individual' ? '' : ['', 'Sri Murugan Traders', '', 'Green Valley Developers', '', 'Annamalai Textiles', 'Meenakshi Dental Care', 'Selvam Stores', '', 'Kongu Engineering Works'][i],
      customerType: type, registeredOn: d(-200 + i * 12), notes: '', loginAccess: i === 0,
    })
  })

  const people: [string, string, string, SalaryType, number, string][] = [
    ['Prakash S', 'Site Supervisor', 'Supervisor', 'Monthly', 28000, 'Supervisor'], ['Senthil Kumar', 'Site Engineer', 'Site Engineer', 'Monthly', 38000, 'Engineer'],
    ['Divya Ramesh', 'Junior Engineer', 'Junior Engineer', 'Monthly', 24000, 'Engineer'], ['Arunachalam V', 'Head Mason', 'Mason', 'Daily', 1100, 'Technician'],
    ['Manikandan T', 'Mason', 'Mason', 'Daily', 950, 'Worker'], ['Velmurugan K', 'Mason', 'Mason', 'Daily', 950, 'Worker'], ['Kumaravel S', 'Helper', 'Helper', 'Daily', 650, 'Worker'],
    ['Sakthivel M', 'Helper', 'Helper', 'Daily', 650, 'Worker'], ['Palanisamy R', 'Helper', 'Helper', 'Daily', 620, 'Worker'], ['Ramasamy G', 'Carpenter', 'Carpenter', 'Daily', 1000, 'Technician'],
    ['Gopinath N', 'Carpenter', 'Carpenter', 'Daily', 950, 'Technician'], ['Suresh Babu', 'Electrician', 'Electrician', 'Daily', 1000, 'Technician'], ['Dinesh Raja', 'Electrician', 'Electrician', 'Daily', 900, 'Technician'],
    ['Kannan P', 'Plumber', 'Plumber', 'Daily', 950, 'Technician'], ['Mohan Raj', 'Plumber', 'Plumber', 'Daily', 900, 'Technician'], ['Balamurugan A', 'Painter', 'Painter', 'Daily', 850, 'Worker'],
    ['Saravanan D', 'Painter', 'Painter', 'Daily', 850, 'Worker'], ['Ganesan L', 'Welder', 'Welder', 'Daily', 1000, 'Technician'], ['Muthukumar E', 'Driver', 'Driver', 'Monthly', 19000, 'Worker'],
    ['Ravi Chandran', 'Mixer Operator', 'Machine Operator', 'Daily', 900, 'Worker'], ['Kavitha Murugan', 'Accountant', 'Accountant', 'Monthly', 26000, 'Office'], ['Nandhini S', 'Architect', 'Architect', 'Monthly', 42000, 'Office'],
    ['Vignesh K', 'Site Supervisor', 'Supervisor', 'Monthly', 26000, 'Supervisor'], ['Ashok Kumar', 'Site Supervisor', 'Supervisor', 'Weekly', 6200, 'Supervisor'], ['Jothi Lakshmi', 'Helper', 'Helper', 'Daily', 600, 'Worker'],
    ['Perumal C', 'Mason', 'Mason', 'Daily', 925, 'Worker'], ['Chinnasamy V', 'Bar Bender', 'Other', 'Daily', 950, 'Technician'], ['Elango M', 'Tile Layer', 'Other', 'Quantity', 18000, 'Technician'],
    ['Yuvaraj P', 'Helper', 'Helper', 'Hourly', 85, 'Worker'], ['Sundaram K', 'Watchman', 'Other', 'Monthly', 14000, 'Worker'],
  ]
  people.forEach(([name, designation, category, salaryType, salaryAmount, preset], i) => {
    const hourly = salaryType === 'Hourly' ? salaryAmount : salaryType === 'Daily' ? salaryAmount / 8 : salaryType === 'Monthly' ? salaryAmount / 208 : 110
    const joined = -int(200, 1500)
    db.employees.push({
      ...base(`emp-${i + 1}`, joined), code: `EMP-${String(i + 1).padStart(3, '0')}`, name, phone: i === 0 ? '9842710002' : phone(i + 80), email: i === 0 ? 'employee@demo.com' : '',
      address: `${int(1, 60)}, ${pick(['Mariamman Kovil Street', 'Periyar Nagar', 'Teachers Colony', 'Bus Stand Road'])}, ${pick(['Erode', 'Bhavani', 'Gobichettipalayam', 'Perundurai'])}`,
      designation, category, skills: designation, experience: int(2, 18), joiningDate: d(joined), emergencyContact: phone(i + 140), salaryType, salaryAmount,
      overtimeRate: Math.round(hourly * 1.5), supervisorId: i === 0 ? undefined : 'emp-1', paymentDetails: 'Bank transfer (demo)', loginAccess: i === 0,
      status: i === 24 ? 'On Leave' : 'Active', permissionPreset: preset,
      salaryHistory: [{ date: d(joined), amount: Math.round(salaryAmount * 0.9), note: 'Joining salary' }, { date: d(-120), amount: salaryAmount, note: 'Annual increment' }], leaveBalance: int(4, 12),
    })
  })

  // name, city, district, type, contract, progress, status, customer, start, end, sqft
  const projectRows: [string, string, string, string, number, number, Project['status'], number, number, number, number][] = [
    ['Karthikeyan Residential Villa', 'Erode', 'Erode', 'Villa', 4200000, 68, 'Ongoing', 1, -190, 85, 2100],
    ['Sri Murugan Commercial Complex', 'Gobichettipalayam', 'Erode', 'Commercial Building', 8500000, 42, 'Ongoing', 2, -150, 190, 4800],
    ['Lakshmi Individual House', 'Tiruppur', 'Tiruppur', 'Independent House', 3250000, 100, 'Completed', 3, -330, -25, 1650],
    ['Green Valley Apartments', 'Coimbatore', 'Coimbatore', 'Apartment', 18500000, 35, 'Ongoing', 4, -140, 290, 11200],
    ['Rajesh Dream Home', 'Salem', 'Salem', 'Independent House', 3800000, 12, 'Ongoing', 5, -45, 225, 1850],
    ['Karthikeyan Farm House', 'Sathyamangalam', 'Erode', 'Independent House', 2800000, 0, 'Upcoming', 1, 40, 240, 1400],
    ['Annamalai Textile Warehouse', 'Karur', 'Karur', 'Warehouse', 6400000, 55, 'Delayed', 6, -220, -12, 5200],
    ['Meenakshi Dental Clinic Interior', 'Madurai', 'Madurai', 'Interior Work', 1450000, 78, 'Ongoing', 7, -70, 28, 1100],
    ['Selvam Shopping Arcade', 'Namakkal', 'Namakkal', 'Shopping Complex', 9600000, 24, 'On Hold', 8, -130, 200, 6000],
    ['Priya Nivas Renovation', 'Bhavani', 'Erode', 'Renovation', 980000, 100, 'Completed', 9, -160, -40, 900],
    ['Kongu Engineering Workshop', 'Perundurai', 'Erode', 'Industrial Building', 5200000, 18, 'Delayed', 10, -110, 60, 4000],
    ['Vasantham Duplex', 'Dharapuram', 'Tiruppur', 'Independent House', 4600000, 0, 'Upcoming', 2, 25, 300, 2300],
  ]
  const active = [0, 1, 3, 4, 6, 7, 10] // projects with a working crew
  const crew = new Map<number, string[]>()
  db.employees.forEach((e, i) => {
    if (['Accountant', 'Architect'].includes(e.category)) return
    const p = i === 0 ? 0 : active[i % active.length]
    crew.set(p, [...(crew.get(p) ?? []), e.id])
  })

  projectRows.forEach(([name, city, district, type, contract, progress, status, cus, start, end, sqft], i) => {
    const id = `prj-${i + 1}`
    const kind = artKindFor(type)
    const phase = status === 'Upcoming' ? 'plan' : progress >= 75 ? 'done' : progress >= 30 ? 'build' : 'frame'
    const supervisor = i === 0 ? 'emp-1' : i === 1 || i === 4 ? 'emp-23' : i === 6 || i === 10 ? 'emp-24' : 'emp-2'
    const team = [...new Set([...(crew.get(i) ?? []), ...(i === 3 ? ['emp-1'] : [])])]
    db.projects.push({
      ...base(id, start - 20), code: `BLD-${String(i + 1).padStart(3, '0')}`, name, customerId: `cus-${cus}`, type,
      contractType: i % 3 === 0 ? 'Full Construction' : i % 3 === 1 ? 'Material and Labour' : 'Fixed Price',
      description: `${type} project at ${city} with ${sqft.toLocaleString('en-IN')} sq.ft built-up area.`, image: `art:${kind}:${i}:${phase}`,
      address: `Plot ${int(3, 80)}, ${pick(['Sakthi Nagar', 'Ring Road', 'Bypass Road', 'VOC Park Road', 'Mettu Street'])}`, city, district, pin: String(638000 + i * 17),
      lat: 11.34 + i * 0.01, lng: 77.71 + i * 0.01, landArea: Math.round(sqft * 1.35), builtUpArea: sqft, areaUnit: 'Sqft',
      floors: type === 'Apartment' ? 4 : type === 'Commercial Building' ? 3 : type === 'Villa' ? 2 : 1, rooms: type === 'Apartment' ? 24 : type === 'Villa' ? 7 : 5,
      specifications: 'RCC framed structure, solid block masonry, vitrified flooring, UPVC windows.', ratePerSqft: Math.round(contract / sqft),
      contractValue: contract, materialBudget: contract * 0.48, labourBudget: contract * 0.24, machineryBudget: contract * 0.05, otherBudget: contract * 0.05,
      advance: contract * 0.1, estimatedCost: contract * 0.82, startDate: d(start), endDate: d(end), supervisorId: supervisor, employeeIds: team,
      subcontractorIds: [], workingDays: ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'], status,
    })

    // Stages: fill the weighted plan up to the target progress.
    let cum = 0
    const span = (end - start) / DEFAULT_STAGES.length
    DEFAULT_STAGES.forEach((s, k) => {
      const completion = Math.round(Math.min(100, Math.max(0, ((progress - cum) / s.weight) * 100)) * 100) / 100
      cum += s.weight
      const st: Stage['status'] = completion >= 100 ? (k % 4 === 3 ? 'Completed' : 'Verified')
        : completion > 0 ? (status === 'Delayed' ? 'Delayed' : status === 'On Hold' ? 'On Hold' : 'In Progress') : 'Not Started'
      db.stages.push({
        ...base(`${id}-st-${k + 1}`, start), projectId: id, title: s.title, description: `${s.title} works as per approved drawings.`, order: k + 1,
        plannedStart: d(Math.round(start + span * k)), plannedEnd: d(Math.round(start + span * (k + 1))),
        actualStart: completion > 0 ? d(Math.min(-1, Math.round(start + span * k))) : undefined, actualEnd: completion >= 100 ? d(Math.min(-1, Math.round(start + span * (k + 1)))) : undefined,
        status: st, assigneeIds: team.slice(0, 2), budget: percentOf(contract * 0.82, s.weight), actualCost: percentOf(contract * 0.82, (s.weight * completion) / 100),
        weight: s.weight, completion, publishedCompletion: completion, publishedStatus: st,
        checklist: [{ text: 'Materials checked', done: completion > 0 }, { text: 'Work measured', done: completion >= 50 }, { text: 'Engineer inspection', done: st === 'Verified' }],
        materials: '', remarks: completion > 0 && completion < 100 ? `${s.title} is progressing as planned.` : '', inspectionNotes: '', verified: st === 'Verified',
      })
    })

    // Milestone schedule and matching requests / receipts.
    DEFAULT_MILESTONES.forEach((m, k) => {
      const msId = `${id}-ms-${k + 1}`
      const stageIndex = DEFAULT_STAGES.findIndex((s) => s.title === m.stageTitle)
      const stageEnd = Math.round(start + span * (stageIndex + 1))
      db.milestones.push({ ...base(msId, start), projectId: id, title: m.title, percent: m.percent, stageTitle: m.stageTitle, order: k + 1, dueDate: d(k === 0 ? start : stageEnd) })
    })
    const reached = DEFAULT_MILESTONES.map((m) => {
      const idx = DEFAULT_STAGES.findIndex((s) => s.title === m.stageTitle)
      const before = DEFAULT_STAGES.slice(0, idx).reduce((a, s) => a + s.weight, 0)
      return progress > before || (m.title === 'Booking Advance' && status !== 'Upcoming')
    })
    const reachedCount = reached.filter(Boolean).length
    DEFAULT_MILESTONES.forEach((m, k) => {
      if (!reached[k]) return
      const reqId = `${id}-pr-${k + 1}`
      const amount = percentOf(contract, m.percent)
      const latest = k === reached.lastIndexOf(true)
      const paid = status === 'Completed' ? (i === 9 && latest ? amount * 0.5 : amount) : latest && reachedCount > 1 ? (i === 0 ? 200000 : i % 3 === 0 ? amount * 0.4 : 0) : amount
      const age = Math.max(3, Math.round(((reachedCount - k) / reachedCount) * Math.min(Math.abs(start), 150)))
      const due = latest && status !== 'Completed' ? (i === 0 ? 6 : i % 2 === 0 ? -5 : 9) : -age + 7
      db.paymentRequests.push({
        ...base(reqId, -age), number: `REQ-${String(db.paymentRequests.length + 1).padStart(4, '0')}`, customerId: `cus-${cus}`, projectId: id, milestoneId: `${id}-ms-${k + 1}`,
        purpose: `${m.title} payment (${m.percent}%)`, amount, dueDate: d(due), state: 'Sent', viewedAt: paid > 0 ? ts(-age + 1) : undefined, clarifications: [],
      })
      if (paid > 0) {
        const parts = k === 3 && paid === amount ? [amount / 2, amount / 2] : [paid]
        parts.forEach((part, n) => {
          const no = db.payments.length + 1
          db.payments.push({
            ...base(`pay-${no}`, -age + 2 + n), txnId: `TXN${String(100000 + no * 7)}`, customerId: `cus-${cus}`, projectId: id, requestId: reqId, amount: part,
            date: d(Math.min(0, -age + 2 + n)), method: pick(['UPI', 'Bank Transfer', 'Cheque', 'Bank Transfer']), reference: `REF${int(100000, 999999)}`, status: 'Confirmed', receiptNo: `RCT-${String(no).padStart(4, '0')}`,
          })
        })
      }
    })

    // Historical cost to date, dated before the 30-day attendance window so labour is never counted twice.
    const spent = contract * 0.82 * (progress / 100) * 0.86
    if (spent > 0) {
      const split: [string, number, string][] = [['Material Purchases', 0.44, 'Cement, steel and sand purchase'], ['Labour Wages', 0.24, 'Contract labour gang wages'], ['Material Purchases', 0.16, 'Blocks and aggregates supply'], ['Machinery Rental', 0.07, 'Excavator and mixer rental'], ['Transportation', 0.05, 'Material transport charges'], ['Government Fees', 0.04, 'Approval and service fees']]
      split.forEach(([cat, share, title], k) => {
        const n = db.expenses.length + 1
        const when = Math.min(-32, start + 10 + k * 14)
        db.expenses.push({
          ...base(`exp-${n}`, when), code: `EXP-${String(n).padStart(4, '0')}`, title, projectId: id, category: cat, amount: Math.round((spent * share) / 100) * 100, date: d(when),
          paidBy: 'Aravind Kumar', paidTo: pick(['Sri Balaji Traders', 'KMS Hardware', 'Labour Gang - Murugan', 'Annai Earth Movers']), mode: 'Bank Transfer', invoiceNo: `INV-${1000 + n}`, taxAmount: 0, status: 'Approved',
        })
      })
    }
  })

  // Recent day-to-day expenses (today, this month, pending approvals).
  const recent: [string, string, number, number][] = [
    ['Diesel for concrete mixer', 'Fuel', 3200, 0], ['Tea and snacks for site crew', 'Food', 850, 0], ['Sand unloading charges', 'Transportation', 2400, 0],
    ['Electricity bill - site meter', 'Electricity', 4180, -1], ['Water tanker supply', 'Water', 1800, -2], ['Binding wire and nails', 'Miscellaneous', 2650, -3],
    ['Scaffolding rental', 'Equipment', 12500, -4], ['Architect consultation', 'Architect Fees', 15000, -6], ['Office stationery', 'Office Expenses', 1250, -8],
    ['Site security lights', 'Site Maintenance', 3600, -9], ['JCB hire - 6 hours', 'Machinery Rental', 7200, -11], ['Building plan approval fee', 'Government Fees', 28500, -14],
  ]
  recent.forEach(([title, category, amount, offset], k) => {
    const n = db.expenses.length + 1
    const pending = k === 1 || k === 5 || k === 8
    db.expenses.push({
      ...base(`exp-${n}`, offset), code: `EXP-${String(n).padStart(4, '0')}`, title, projectId: category === 'Office Expenses' ? undefined : `prj-${[1, 1, 4, 2, 4, 1, 5, 2, 1, 7, 8, 5][k]}`,
      category, amount, date: d(offset), paidBy: k === 1 || k === 5 ? 'Prakash S' : 'Aravind Kumar', paidTo: pick(['Sri Balaji Traders', 'HP Fuel Station', 'TNEB', 'Saravana Stores']),
      mode: k % 3 === 0 ? 'Cash' : k % 3 === 1 ? 'Petty Cash' : 'UPI', taxAmount: 0, status: pending ? 'Pending' : 'Approved',
      reimbursable: k === 1 || k === 5, submittedBy: k === 1 || k === 5 ? 'emp-1' : undefined,
    })
  })

  // Attendance: last 30 days.
  const crewProject = new Map<string, string>()
  crew.forEach((ids, p) => ids.forEach((e) => crewProject.set(e, `prj-${p + 1}`)))
  for (let off = -29; off <= 0; off++) {
    const sunday = getDay(addDays(now, off)) === 0
    db.employees.forEach((e, i) => {
      const projectId = crewProject.get(e.id) ?? 'prj-1'
      const id = `att-${e.id}-${d(off)}`
      if (off === 0 && (i === 0 || i % 9 === 4)) return // Prakash checks in during the demo; a few not yet marked
      let status: AttendanceStatus = 'Present'
      const r = rand()
      if (sunday) status = 'Weekly Holiday'
      else if (e.status === 'On Leave' && off > -4) status = 'Paid Leave'
      else if (r < 0.06) status = 'Absent'
      else if (r < 0.1) status = 'Half Day'
      const works = status === 'Present' || status === 'Half Day'
      const ot = status === 'Present' && rand() < 0.08 ? int(1, 3) : 0
      const out = off === 0 ? undefined : status === 'Half Day' ? '13:00' : `${18 + ot}:00`
      db.attendance.push({
        ...base(id, off), employeeId: e.id, projectId, date: d(off), status, checkIn: works ? `09:0${int(0, 9)}` : undefined, checkOut: works ? out : undefined,
        hours: works && out ? (status === 'Half Day' ? 4 : 8 + ot) : 0, overtimeHours: ot, method: 'Manual', approval: off >= -1 && works ? 'Pending' : 'Approved',
      })
    })
  }

  // Payroll for the last three completed months.
  for (let m = 3; m >= 1; m--) {
    const month = format(subMonths(now, m), 'yyyy-MM')
    db.employees.forEach((e, i) => {
      const days = 22 + ((i + m) % 5)
      const rate = e.salaryType === 'Daily' ? e.salaryAmount : e.salaryType === 'Weekly' ? e.salaryAmount / 6 : e.salaryType === 'Hourly' ? e.salaryAmount * 8 : e.salaryAmount / 26
      const baseEarnings = Math.round(e.salaryType === 'Quantity' ? e.salaryAmount : rate * Math.min(26, days))
      const overtimeHours = (i + m) % 6
      const pid = `payroll-${e.id}-${month}`
      db.payrolls.push({
        ...base(pid, -m * 30 + 2), employeeId: e.id, month, daysPayable: days, baseEarnings, overtimeHours, overtimeAmount: overtimeHours * e.overtimeRate,
        bonus: m === 2 && i % 7 === 0 ? 1000 : 0, incentive: 0, deductions: 0, advanceRecoveries: [], status: 'Approved',
      })
      const net = baseEarnings + overtimeHours * e.overtimeRate + (m === 2 && i % 7 === 0 ? 1000 : 0)
      const amount = m === 1 && i % 5 === 0 ? Math.round(net / 2) : m === 1 && i % 11 === 3 ? 0 : net
      if (amount > 0) db.salaryPayments.push({ ...base(`sp-${pid}`, -(m - 1) * 30 - 5), payrollId: pid, employeeId: e.id, date: d(-(m - 1) * 30 - 5), amount, mode: e.salaryType === 'Monthly' ? 'Bank Transfer' : 'Cash' })
    })
  }
  db.advances.push(
    { ...base('adv-1', -12), employeeId: 'emp-1', date: d(-12), amount: 5000, reason: 'Children school fees', status: 'Paid' },
    { ...base('adv-2', -6), employeeId: 'emp-5', date: d(-6), amount: 3000, reason: 'Medical expense', status: 'Paid' },
    { ...base('adv-3', -2), employeeId: 'emp-10', date: d(-2), amount: 4000, reason: 'Festival advance', status: 'Requested' },
  )
  db.leaves.push(
    { ...base('lv-1', -8, 'user-emp'), employeeId: 'emp-1', type: 'Casual Leave', from: d(-7), to: d(-7), days: 1, reason: 'Family function', status: 'Approved' },
    { ...base('lv-2', -1), employeeId: 'emp-4', type: 'Sick Leave', from: d(1), to: d(2), days: 2, reason: 'Fever', status: 'Pending' },
    { ...base('lv-3', -2), employeeId: 'emp-12', type: 'Casual Leave', from: d(4), to: d(4), days: 1, reason: 'Temple visit', status: 'Pending' },
    { ...base('lv-4', -5), employeeId: 'emp-25', type: 'Sick Leave', from: d(-3), to: d(1), days: 5, reason: 'Recovery after treatment', status: 'Approved' },
  )

  // Tasks
  const taskTitles = ['Fix column shuttering', 'Cure roof slab', 'Lay brickwork - first floor', 'Install electrical conduits', 'Check plumbing lines', 'Apply wall plaster', 'Waterproof bathroom floor', 'Lay floor tiles', 'Fix door frames', 'Prime exterior walls', 'Backfill basement', 'Bend and tie reinforcement', 'Level measurement check', 'Stack and count cement bags', 'Clean site and remove debris', 'Erect scaffolding']
  const statuses: TaskStatus[] = ['Assigned', 'In Progress', 'Completed', 'Completed', 'In Progress', 'Assigned', 'Completed', 'Blocked', 'Submitted for Review', 'Completed']
  for (let n = 0; n < 104; n++) {
    const p = active[n % active.length]
    const project = db.projects[p]
    const mine = n < 18
    const projectId = mine ? (n % 3 === 0 ? 'prj-4' : 'prj-1') : project.id
    const team = db.projects.find((x) => x.id === projectId)!.employeeIds
    const status = statuses[n % statuses.length]
    const due = status === 'Completed' ? -int(1, 40) : n % 13 === 0 ? -int(1, 4) : n % 7 === 0 ? 0 : int(1, 20)
    db.tasks.push({
      ...base(`task-${n + 1}`, Math.min(due - 4, -1)), projectId, title: taskTitles[n % taskTitles.length], description: `${taskTitles[n % taskTitles.length]} and record measurements.`,
      floor: pick(['Ground', 'First', 'Second', 'Terrace']), room: pick(['Hall', 'Kitchen', 'Bedroom 1', 'Bathroom', 'Portico']), stageId: `${projectId}-st-${int(12, 22)}`,
      assigneeId: mine ? 'emp-1' : (team[n % Math.max(1, team.length)] ?? 'emp-2'), teamIds: [], startDate: d(Math.min(due - 3, -1)), dueDate: d(due),
      priority: pick(['Low', 'Medium', 'Medium', 'High', 'Urgent']), status, materials: '', estimatedCost: int(2, 30) * 500,
      checklist: [{ text: 'Check drawings', done: status !== 'Assigned' }, { text: 'Take site photo', done: status === 'Completed' }], attachments: [], customerVisible: n % 4 === 0,
      comments: n % 6 === 0 ? [{ at: ts(-1), by: 'Aravind Kumar', text: 'Please update with a photo once done.' }] : [], history: [{ at: ts(Math.min(due - 4, -1)), by: 'Aravind Kumar', text: 'Task assigned' }],
    })
  }

  // Suppliers, materials, stock
  const suppliers: [string, string, string, string][] = [
    ['Balaji M', 'Sri Balaji Traders', 'Cement, Steel', 'Net 30 days'], ['Kumar S', 'KMS Hardware', 'Hardware, Plumbing Materials', 'Net 15 days'], ['Ramesh P', 'Kongu Sand & Aggregates', 'M-Sand, P-Sand, Aggregates', 'Cash on delivery'],
    ['Devi A', 'Amman Brick Works', 'Bricks, Hollow Blocks', 'Advance 50%'], ['Sathish V', 'Vetri Electricals', 'Electrical Materials', 'Net 15 days'], ['Irfan K', 'Royal Tiles & Sanitary', 'Tiles, Sanitary Items', 'Net 30 days'],
    ['Joseph R', 'Colourline Paints', 'Paint, Waterproofing', 'Net 30 days'], ['Mani T', 'Sakthi Timber Depot', 'Wood, Glass', 'Advance 30%'],
  ]
  suppliers.forEach(([name, company, categories, paymentTerms], i) => db.suppliers.push({ ...base(`sup-${i + 1}`, -300), name, company, phone: phone(i + 200), email: `sales${i + 1}@example.com`, address: `${int(5, 90)}, Market Road, Erode`, gstin: `33AAAPL${1000 + i}C1Z${i}`, categories, paymentTerms }))

  const materials: [string, string, string, string, string, number][] = [
    ['OPC 53 Cement', 'Cement', 'Bags', 'UltraTech', '53 Grade', 430], ['PPC Cement', 'Cement', 'Bags', 'Ramco', 'PPC', 400], ['TMT Steel 8mm', 'Steel', 'Kg', 'JSW', 'Fe 550D', 68], ['TMT Steel 12mm', 'Steel', 'Kg', 'Tata Tiscon', 'Fe 550D', 72], ['TMT Steel 16mm', 'Steel', 'Kg', 'Tata Tiscon', 'Fe 550D', 71],
    ['M-Sand', 'M-Sand', 'Cft', '', 'Zone II', 58], ['P-Sand', 'P-Sand', 'Cft', '', 'Plastering', 68], ['River Sand', 'River Sand', 'Cft', '', '', 110], ['20mm Aggregate', 'Aggregates', 'Cft', '', '20 mm', 42], ['40mm Aggregate', 'Aggregates', 'Cft', '', '40 mm', 40],
    ['Red Bricks', 'Bricks', 'Nos', '', 'Class A', 9], ['Solid Blocks 6in', 'Hollow Blocks', 'Nos', '', '6 inch', 36], ['AAC Blocks', 'AAC Blocks', 'Nos', 'Magicrete', '600x200x150', 68], ['Ready Mix Concrete M25', 'Concrete', 'Cum', 'RDC', 'M25', 5400], ['PVC Conduit Pipe', 'Electrical Materials', 'Metres', 'Finolex', '25 mm', 28],
    ['Copper Wire 2.5 sqmm', 'Electrical Materials', 'Metres', 'Havells', 'FR', 32], ['CPVC Pipe 1in', 'Plumbing Materials', 'Metres', 'Astral', 'SDR 11', 145], ['UPVC Drain Pipe 4in', 'Plumbing Materials', 'Metres', 'Supreme', '', 260], ['Vitrified Tiles 2x2', 'Tiles', 'Sqft', 'Kajaria', 'Premium', 62], ['Wall Tiles', 'Tiles', 'Sqft', 'Somany', '', 48],
    ['Interior Emulsion', 'Paint', 'Litres', 'Asian Paints', 'Royale', 420], ['Exterior Emulsion', 'Paint', 'Litres', 'Berger', 'WeatherCoat', 340], ['Wall Putty', 'Paint', 'Kg', 'Birla', 'White', 24], ['Teak Door Frame', 'Wood', 'Nos', '', '1st quality', 8500], ['UPVC Window', 'Glass', 'Sqft', 'Fenesta', '', 620],
    ['Wash Basin', 'Sanitary Items', 'Nos', 'Parryware', '', 2800], ['European Closet', 'Sanitary Items', 'Nos', 'Hindware', '', 6200], ['Binding Wire', 'Hardware', 'Kg', '', '18 gauge', 85], ['Waterproofing Compound', 'Waterproofing', 'Litres', 'Dr. Fixit', 'LW+', 190], ['Curing Compound', 'Other', 'Litres', 'Fosroc', '', 160],
  ]
  materials.forEach(([name, category, unit, brand, grade, unitPrice], i) => db.materials.push({ ...base(`mat-${i + 1}`, -300), name, category, unit, brand, grade, unitPrice }))

  const stockSites = ['prj-1', 'prj-2', 'prj-4', 'prj-5', 'prj-7']
  const stockMats = [1, 4, 6, 11, 9, 2, 15, 19]
  stockSites.forEach((projectId, s) => {
    for (let k = 0; k < 6; k++) {
      const materialId = `mat-${stockMats[(k + (s > 2 ? 2 : 0)) % stockMats.length]}`
      const price = db.materials.find((m) => m.id === materialId)!.unitPrice
      const opening = materialId === 'mat-11' ? 4000 : int(8, 25) * 10
      const low = (s + k) % 7 === 0
      db.stockItems.push({ ...base(`stk-${projectId}-${materialId}`, -60), projectId, materialId, minStock: Math.round(opening * 0.3) })
      const tx = (type: StockTxType, qty: number, offset: number) => db.stockTx.push({ ...base(`tx-${db.stockTx.length + 1}`, offset), projectId, materialId, type, qty, unitPrice: type === 'Opening' || type === 'Receipt' ? price : 0, date: d(offset) })
      tx('Opening', opening, -30)
      tx('Receipt', Math.round(opening * 0.5), -15 + k)
      tx('Consumption', Math.round(opening * (low ? 1.3 : 0.7)), -6 + k)
      if (k === 1) tx('Wastage', Math.max(1, Math.round(opening * 0.02)), -3)
    }
  })

  // Purchase orders, receipts, supplier payments
  const poStatus = ['Received', 'Received', 'Received', 'Partially Received', 'Ordered', 'Received', 'Ordered', 'Received', 'Partially Received', 'Received', 'Ordered', 'Draft', 'Received', 'Cancelled', 'Ordered'] as const
  const supplierMats = [[1, 4], [17, 28], [6, 9], [11, 12], [15, 16], [19, 26], [21, 29], [24, 25]]
  poStatus.forEach((status, i) => {
    const sup = i % 8
    const projectId = stockSites[i % stockSites.length]
    const items = supplierMats[sup].map((m, k) => {
      const mat = db.materials[m - 1]
      const qty = mat.unit === 'Nos' ? (mat.unitPrice > 1000 ? int(3, 8) : int(10, 30) * 100) : mat.unit === 'Bags' ? int(5, 20) * 10 : int(4, 20) * 25
      return { id: `po-${i + 1}-i${k + 1}`, materialId: mat.id, name: mat.name, unit: mat.unit, qty, rate: mat.unitPrice, taxPct: mat.category === 'Cement' ? 28 : 18 }
    })
    const off = -28 + i * 2
    const poId = `po-${i + 1}`
    db.purchaseOrders.push({ ...base(poId, off), number: `PO-${String(i + 1).padStart(4, '0')}`, supplierId: `sup-${sup + 1}`, projectId, date: d(off), items, discount: 0, delivery: 750, expectedDate: d(status === 'Ordered' ? (i % 3) + 1 : off + 5), status })
    if (status === 'Received' || status === 'Partially Received') {
      const got = items.map((it) => ({ itemId: it.id, materialId: it.materialId, qty: status === 'Received' ? it.qty : Math.floor(it.qty / 2) }))
      const value = Math.round(got.reduce((a, g) => { const it = items.find((x) => x.id === g.itemId)!; return a + g.qty * it.rate * (1 + it.taxPct / 100) }, 0) + 750)
      const grn = `grn-${i + 1}`
      db.goodsReceipts.push({ ...base(grn, off + 4), poId, projectId, date: d(off + 4), items: got, value })
      got.forEach((g) => db.stockTx.push({ ...base(`tx-${db.stockTx.length + 1}`, off + 4), projectId, materialId: g.materialId, type: 'Receipt', qty: g.qty, unitPrice: items.find((x) => x.id === g.itemId)!.rate, date: d(off + 4), refId: grn }))
      const n = db.expenses.length + 1
      db.expenses.push({ ...base(`exp-${n}`, off + 4), code: `EXP-${String(n).padStart(4, '0')}`, title: `Goods received - PO-${String(i + 1).padStart(4, '0')}`, projectId, category: 'Material Purchases', amount: value, date: d(off + 4), paidBy: 'Aravind Kumar', paidTo: db.suppliers[sup].company, mode: 'Credit', invoiceNo: `SB-${2200 + i}`, taxAmount: 0, status: 'Approved', refType: 'grn', refId: grn })
      if (i % 3 !== 2) db.supplierPayments.push({ ...base(`spay-${i + 1}`, off + 8), supplierId: `sup-${sup + 1}`, poId, date: d(Math.min(0, off + 8)), amount: i % 3 === 0 ? value : Math.round(value / 2), mode: 'Bank Transfer' })
    }
  })
  for (let i = 0; i < 14; i++) {
    const mat = [1, 4, 6, 11, 19][i % 5]
    db.supplierQuotes.push({ ...base(`sq-${i + 1}`, -int(2, 20)), supplierId: `sup-${(i % 3) + 1 + (mat === 19 ? 4 : mat === 11 ? 1 : 0)}`, materialId: `mat-${mat}`, rate: Math.round(db.materials[mat - 1].unitPrice * (0.95 + rand() * 0.12) * 10) / 10, leadDays: int(1, 7), validTill: d(int(5, 30)) })
  }

  const reqStatus = ['Requested', 'Requested', 'Approved', 'Approved', 'Ordered', 'Received', 'Issued', 'Closed', 'Rejected', 'Requested', 'Partially Received', 'Draft']
  for (let i = 0; i < 26; i++) {
    const m = db.materials[[0, 3, 5, 10, 14, 18, 20, 27, 11, 8][i % 10]]
    const qty = m.unit === 'Nos' ? int(5, 30) * 100 : int(2, 20) * 10
    const status = reqStatus[i % reqStatus.length] as DB['materialRequests'][number]['status']
    db.materialRequests.push({
      ...base(`mr-${i + 1}`, -int(1, 25)), projectId: stockSites[i % stockSites.length], requestedBy: i % 3 === 0 ? 'emp-1' : i % 3 === 1 ? 'emp-23' : 'emp-2', materialId: m.id, brand: m.brand, grade: m.grade, qty, approvedQty: ['Requested', 'Draft', 'Rejected'].includes(status) ? undefined : qty,
      unit: m.unit, currentStock: int(0, 60), requiredDate: d(int(-3, 10)), purpose: pick(['Slab concreting', 'Brickwork', 'Plastering', 'Flooring', 'Electrical works']), priority: pick(['Low', 'Medium', 'High', 'Urgent']), estimatedCost: qty * m.unitPrice,
      rejectReason: status === 'Rejected' ? 'Sufficient stock at site' : '', status,
    })
  }

  const equipment: [string, 'Owned' | 'Rented', number][] = [['Concrete Mixer 10/7', 'Owned', 0], ['Needle Vibrator', 'Owned', 0], ['Plate Compactor', 'Owned', 0], ['JCB 3DX', 'Rented', 9600], ['Tower Hoist', 'Rented', 1800], ['Scaffolding Set A', 'Owned', 0], ['Scaffolding Set B', 'Rented', 1250], ['Bar Bending Machine', 'Owned', 0], ['Bar Cutting Machine', 'Owned', 0], ['Dewatering Pump', 'Owned', 0], ['Generator 15 kVA', 'Rented', 1400], ['Welding Machine', 'Owned', 0], ['Tile Cutter', 'Owned', 0], ['Total Station', 'Rented', 2200], ['Tractor with Trailer', 'Rented', 3000], ['Centering Sheets (200)', 'Owned', 0]]
  equipment.forEach(([name, ownership, rentPerDay], i) => db.equipment.push({ ...base(`eq-${i + 1}`, -90), name, ownership, projectId: i % 5 === 4 ? undefined : stockSites[i % stockSites.length], rentPerDay, usageHours: int(20, 400), fuelLitres: ['JCB 3DX', 'Generator 15 kVA', 'Concrete Mixer 10/7', 'Tractor with Trailer', 'Dewatering Pump'].includes(name) ? int(30, 300) : 0, status: i % 5 === 4 ? 'Available' : i === 7 ? 'Maintenance' : 'In Use', returnDate: ownership === 'Rented' ? d(int(3, 30)) : undefined, logs: [{ date: d(-int(2, 20)), type: 'Usage', value: int(4, 9), cost: 0, note: 'Regular site use' }] }))

  const subs: [string, string, string, string, number][] = [['Murugan Centering Works', 'Centering', 'prj-1', 'Roof centering and shuttering', 320000], ['Anand Electricals', 'Electrical', 'prj-2', 'Complete electrical works', 640000], ['SVS Plumbing', 'Plumbing', 'prj-4', 'Plumbing and drainage', 980000], ['Kavi Painting Contractors', 'Painting', 'prj-8', 'Interior painting', 140000], ['Star Fabricators', 'Fabrication', 'prj-7', 'Steel roof trusses', 760000], ['Lakshmi Tiles Fixing', 'Tiling', 'prj-1', 'Floor and wall tiling', 210000]]
  subs.forEach(([name, trade, projectId, work, contractValue], i) => {
    const id = `sub-${i + 1}`
    db.subcontractors.push({ ...base(id, -80), name, company: name, phone: phone(i + 260), trade, projectId, work, contractValue, retentionPct: 5, progress: int(20, 70), bills: [{ id: `${id}-b1`, date: d(-35), measurement: 'Running bill 1', amount: contractValue * 0.3, status: 'Approved' }, { id: `${id}-b2`, date: d(-4), measurement: 'Running bill 2', amount: contractValue * 0.2, status: i % 2 ? 'Submitted' : 'Approved' }] })
    db.projects.find((p) => p.id === projectId)!.subcontractorIds.push(id)
    const n = db.expenses.length + 1
    db.expenses.push({ ...base(`exp-${n}`, -34), code: `EXP-${String(n).padStart(4, '0')}`, title: `Subcontract payment - ${name}`, projectId, category: 'Subcontractor Payments', amount: contractValue * 0.2, date: d(-34), paidBy: 'Aravind Kumar', paidTo: name, mode: 'Bank Transfer', taxAmount: 0, status: 'Approved', refType: 'subcontract', refId: id })
  })

  // Change orders
  const changes: [number, string, number, number, 'Requested' | 'Quoted' | 'Approved' | 'Rejected'][] = [[1, 'Extra wardrobe lofts in two bedrooms', 45000, 4, 'Approved'], [2, 'Add basement parking drain', 180000, 10, 'Approved'], [4, 'Upgrade lift shaft specification', 250000, 12, 'Approved'], [1, 'Granite kitchen platform instead of tile', 38000, 2, 'Quoted'], [3, 'Terrace pergola', 65000, 5, 'Approved'], [5, 'Delete compound wall from scope', -110000, -6, 'Approved'], [7, 'Additional loading dock', 320000, 15, 'Quoted'], [8, 'Glass partition for reception', 58000, 3, 'Requested'], [1, 'Outdoor seating area', 92000, 7, 'Rejected'], [2, 'Extra toilet block on second floor', 145000, 9, 'Requested'], [4, 'Solar water heating provision', 130000, 4, 'Quoted']]
  changes.forEach(([p, description, amount, days, status], i) => db.changeOrders.push({ ...base(`co-${i + 1}`, -40 + i * 3), number: `CO-${String(i + 1).padStart(3, '0')}`, projectId: `prj-${p}`, requestedBy: i % 3 === 1 ? 'Engineer' : 'Customer', description, materialCost: Math.round(amount * 0.65), labourCost: amount - Math.round(amount * 0.65), amount, scheduleDays: days, status, approvedAt: status === 'Approved' ? ts(-20 + i) : undefined, history: [{ at: ts(-40 + i * 3), by: 'System', text: 'Change order created' }] }))

  // Approvals (design selections)
  const sw = ['#C9A57B', '#8FA3AD', '#5B4636']
  const approvals: [number, string, string, string[], 'Pending' | 'Approved' | 'Rejected' | 'Alternatives Requested'][] = [[1, 'Tiles', 'Living room floor tiles', ['Ivory vitrified 4x2', 'Grey matte 2x2', 'Wood finish plank'], 'Pending'], [1, 'Paint Colours', 'Exterior colour scheme', ['Warm sand', 'Slate grey', 'Terracotta accent'], 'Pending'], [1, 'Doors', 'Main entrance door', ['Teak carved', 'Teak plain', 'Steel security'], 'Approved'], [1, 'Kitchen', 'Kitchen layout', ['L-shaped', 'Parallel', 'U-shaped'], 'Approved'], [2, 'Elevation', 'Front elevation', ['Contemporary', 'Traditional', 'Glass facade'], 'Pending'], [4, 'Windows', 'Window type', ['UPVC sliding', 'Aluminium', 'Wooden'], 'Approved'], [5, 'Floor Plan', 'Ground floor plan', ['Plan A', 'Plan B'], 'Approved'], [7, 'Electrical Fittings', 'Warehouse lighting', ['LED high bay', 'LED batten'], 'Pending'], [8, 'Interior Design', 'Reception theme', ['Minimal white', 'Warm wood'], 'Alternatives Requested'], [4, 'Bathroom Fittings', 'Bathroom fittings range', ['Jaquar Continental', 'Hindware Classic'], 'Pending'], [2, 'Tiles', 'Lobby flooring', ['Granite', 'Vitrified'], 'Rejected'], [1, 'Bathroom Fittings', 'Master bathroom set', ['Parryware Elite', 'Jaquar Premium'], 'Pending'], [6, 'Floor Plan', 'Farm house plan', ['Courtyard plan', 'Compact plan'], 'Pending']]
  approvals.forEach(([p, category, title, opts, status], i) => db.approvals.push({ ...base(`apr-${i + 1}`, -20 + i), projectId: `prj-${p}`, category, title, options: opts.map((name, k) => ({ id: `apr-${i + 1}-o${k + 1}`, name, description: `${name} option for ${category.toLowerCase()}`, priceDiff: k === 0 ? 0 : k === 1 ? -8000 : 18000, swatch: sw[k % 3] })), selectedOptionId: status === 'Approved' ? `apr-${i + 1}-o1` : undefined, status, history: [{ at: ts(-20 + i), by: 'Aravind Kumar', text: 'Options shared for approval' }] }))

  // Daily reports and gallery
  const reportSites = ['prj-1', 'prj-2', 'prj-4', 'prj-5', 'prj-8', 'prj-7']
  const works = ['Brickwork completed for first floor walls', 'Column concreting completed', 'Reinforcement tied for roof slab', 'Plastering of internal walls', 'Electrical conduit laying', 'Excavation and PCC for footings', 'Floor tile laying in hall', 'Curing of slab and columns']
  for (let i = 0; i < 42; i++) {
    const projectId = i < 8 ? 'prj-1' : reportSites[i % reportSites.length]
    const off = i < 8 ? -(i + 1) : -(1 + (i % 25))
    const status = i === 0 ? 'Submitted' : i === 9 ? 'Submitted' : i === 10 ? 'Draft' : i === 11 ? 'Approved' : i === 12 ? 'Returned' : 'Published'
    const p = db.projects.find((x) => x.id === projectId)!
    db.dailyReports.push({
      ...base(`dr-${i + 1}`, off, 'user-emp'), projectId, date: d(off), authorId: p.supervisorId ?? 'emp-1', weather: pick(['Sunny', 'Sunny', 'Cloudy', 'Light Rain']), workDone: works[i % works.length], ongoing: works[(i + 1) % works.length], pending: 'Curing and measurement', tomorrow: works[(i + 2) % works.length],
      workers: int(6, 18), materialsReceived: i % 3 === 0 ? 'Cement 100 bags, M-Sand 2 units' : '', materialsConsumed: `Cement ${int(10, 45)} bags`, equipment: 'Concrete mixer, needle vibrator', expenses: int(2, 20) * 500, problems: i % 6 === 0 ? 'Power cut for two hours' : '', delayReasons: '', requiredMaterials: i % 4 === 0 ? 'Binding wire 20 kg' : '',
      photos: [], supervisorRemarks: 'Work quality is good.', engineerRemarks: status === 'Published' ? 'Verified on site.' : status === 'Returned' ? 'Please add the worker count by trade.' : '', status, hideInternal: true, publishedAt: status === 'Published' ? ts(off, 18) : undefined,
    })
  }
  const galleryCaptions = ['Front elevation progress', 'Roof slab after concreting', 'Ground floor brickwork', 'Column reinforcement', 'Excavation for footing', 'Internal plastering', 'Staircase work', 'Site overview']
  for (let i = 0; i < 34; i++) {
    const p = db.projects[i < 12 ? 0 : [1, 3, 4, 2, 6, 7][i % 6]]
    const kind = artKindFor(p.type)
    const phase = i % 4 === 0 ? 'frame' : i % 4 === 1 ? 'build' : p.status === 'Completed' || i % 4 === 3 ? 'done' : 'build'
    const off = i < 12 ? -(12 - i) * 7 : -int(1, 80)
    db.gallery.push({ ...base(`gal-${i + 1}`, off), projectId: p.id, stage: ['Excavation', 'Foundation', 'Column Work', 'Brickwork', 'Roof Concreting', 'Plastering'][i < 12 ? Math.floor(i / 2) : i % 6], floor: pick(['Ground', 'First', 'Exterior']), date: d(off), caption: galleryCaptions[i % galleryCaptions.length], src: `art:${kind}:${i}:${phase}`, kind: 'image', customerVisible: i % 9 !== 8, comments: [] })
  }

  // Quotations and BOQ
  const packages = { Standard: 1850, Premium: 2250, Luxury: 2900 }
  const qStatus = ['Draft', 'Sent', 'Sent', 'Approved', 'Rejected', 'Converted'] as const
  for (let i = 0; i < 16; i++) {
    const pkg = (['Standard', 'Premium', 'Luxury'] as const)[i % 3]
    db.quotations.push({
      ...base(`qt-${i + 1}`, -60 + i * 3), number: `QT-${String(i + 1).padStart(4, '0')}`, customerId: `cus-${(i % 10) + 1}`, projectName: `${pick(['New House', 'First Floor Extension', 'Shop Building', 'Villa Construction'])} - ${db.customers[i % 10].city}`, package: pkg, areaSqft: int(8, 30) * 100, ratePerSqft: packages[pkg],
      items: [{ id: `qt-${i + 1}-1`, section: 'Material', description: 'Compound wall', unit: 'Rft', qty: int(60, 140), rate: 1450 }, { id: `qt-${i + 1}-2`, section: 'Labour', description: 'Water sump construction', unit: 'Nos', qty: 1, rate: 85000 }], discount: i % 4 === 0 ? 25000 : 0, taxPct: 18, marginPct: 0,
      terms: db.settings.company.quotationTerms, validTill: d(-60 + i * 3 + 45), status: qStatus[i % qStatus.length], revision: 1, history: [{ at: ts(-60 + i * 3), by: 'Aravind Kumar', text: 'Quotation prepared' }],
    })
  }
  const boqRows: [string, string, number, number][] = [['Earthwork excavation', 'Cum', 120, 420], ['PCC 1:4:8', 'Cum', 14, 5200], ['RCC M20 footing and columns', 'Cum', 38, 7800], ['Solid block masonry 6 inch', 'Sqft', 3200, 78], ['Internal plastering', 'Sqft', 6800, 42], ['Vitrified tile flooring', 'Sqft', 1900, 135], ['Painting - two coats', 'Sqft', 7200, 24]]
  ;['prj-1', 'prj-2', 'prj-5'].forEach((projectId, n) => db.boqs.push({ ...base(`boq-${n + 1}`, -60), projectId, title: 'Main civil works BOQ', items: boqRows.map(([description, unit, qty, rate], k) => ({ id: `boq-${n + 1}-${k + 1}`, section: 'Civil', description, unit, qty: Math.round(qty * (1 + n * 0.6)), rate })) }))

  // Inspections, safety, leads, complaints, visits, maintenance
  const insStatus = ['Passed', 'Verified', 'Scheduled', 'Failed', 'In Progress'] as const
  for (let i = 0; i < 16; i++) {
    const status = insStatus[i % insStatus.length]
    db.inspections.push({ ...base(`ins-${i + 1}`, -30 + i), projectId: reportSites[i % reportSites.length], type: i % 5 === 4 ? 'Safety' : 'Quality', title: ['Foundation concrete check', 'Column alignment', 'Roof slab inspection', 'Brickwork plumb check', 'Scaffold safety check', 'Waterproofing ponding test'][i % 6], date: d(status === 'Scheduled' ? (i % 4) + 1 : -20 + i), inspector: i % 2 ? 'Senthil Kumar' : 'Aravind Kumar', checklist: [{ text: 'Dimensions match drawing', done: status !== 'Scheduled' }, { text: 'Material quality acceptable', done: status === 'Passed' || status === 'Verified' }, { text: 'Curing / safety measures in place', done: status === 'Passed' || status === 'Verified' }], testResults: i % 3 === 0 ? '7-day cube strength 18.4 N/mm²' : '', defects: status === 'Failed' ? 'Honeycombing found near beam joint' : '', status })
  }
  const safety: [DB['safety'][number]['kind'], string, string, 'Low' | 'Medium' | 'High', 'Open' | 'In Progress' | 'Closed'][] = [['Checklist', 'Morning toolbox talk', 'PPE checked for 14 workers', 'Low', 'Closed'], ['Equipment', 'Helmets and safety shoes issued', '20 helmets, 14 pairs of shoes', 'Low', 'Closed'], ['Training', 'Working at height training', '12 workers attended', 'Medium', 'Closed'], ['Incident', 'Minor hand cut at bar bending yard', 'First aid given on site', 'Medium', 'In Progress'], ['Emergency Contact', 'Government Hospital Erode', 'Ambulance 108', 'High', 'Open'], ['Corrective Action', 'Barricade lift opening', 'Open shaft on second floor', 'High', 'Open'], ['Incident', 'Loose plank on scaffold', 'No injury; plank replaced', 'Low', 'Closed']]
  safety.forEach(([kind, title, details, severity, status], i) => db.safety.push({ ...base(`saf-${i + 1}`, -14 + i), projectId: reportSites[i % 3], kind, title, details, severity, status, date: d(-14 + i * 2), reportedBy: 'Prakash S' }))
  const leads: [string, string, string, DB['leads'][number]['status'], number][] = [['Sundaravel K', 'Erode', '3 BHK duplex house', 'New', 4500000], ['Revathi Ganesh', 'Bhavani', 'Ground floor shop', 'Site Visit', 1800000], ['Mohamed Faizal', 'Salem', 'Villa with car porch', 'Follow-up', 6200000], ['Kalaiselvi P', 'Coimbatore', '2 BHK individual house', 'Quotation', 2900000], ['Naveen Prasad', 'Tiruppur', 'Knitting unit shed', 'Negotiation', 7500000], ['Sumathi R', 'Karur', 'Terrace floor addition', 'Lost', 1200000], ['Jagadeesh B', 'Namakkal', 'Marriage hall', 'New', 14000000], ['Anitha Kumar', 'Erode', 'Interior and modular kitchen', 'Follow-up', 900000], ['Prabhu Deepan', 'Gobichettipalayam', 'Farm house', 'Site Visit', 3200000], ['Shanthi Mohan', 'Madurai', 'Clinic building', 'Quotation', 5400000], ['Vasanth Kumar', 'Perundurai', 'Rental house block', 'New', 5100000], ['Gayathri S', 'Erode', 'Renovation of old house', 'Negotiation', 1600000], ['Raja Sekar', 'Sathyamangalam', 'Godown', 'Won', 3800000]]
  leads.forEach(([name, location, requirement, status, budget], i) => db.leads.push({ ...base(`lead-${i + 1}`, -25 + i), name, phone: phone(i + 320), location, requirement, status, budget, source: pick(['Referral', 'Walk-in', 'Website', 'Social Media', 'Site Board']), followUpDate: d((i % 6) - 1), siteVisitDate: status === 'Site Visit' ? d(2) : undefined }))
  const complaints: [number, string, string, DB['complaints'][number]['status']][] = [[1, 'Damp patch on bedroom wall', 'Bedroom 1', 'Open'], [1, 'Switch board position needs change', 'Kitchen', 'In Progress'], [3, 'Hairline crack near window', 'Hall', 'Work Done'], [3, 'Bathroom tap leaking', 'Bathroom', 'Closed'], [10, 'Paint peeling on balcony', 'Balcony', 'Assigned'], [2, 'Debris left near entrance', 'Portico', 'Closed'], [4, 'Water stagnation in stilt area', 'Stilt parking', 'Verified'], [7, 'Roller shutter alignment', 'Loading bay', 'Open'], [8, 'Partition height incorrect', 'Reception', 'Reopened'], [5, 'Marking does not match plan', 'Portico', 'Closed']]
  complaints.forEach(([p, title, area, status], i) => db.complaints.push({ ...base(`cmp-${i + 1}`, -18 + i), projectId: `prj-${p}`, customerId: db.projects[p - 1].customerId, title, area, description: `${title}. Please inspect and rectify.`, status, assigneeId: status === 'Open' ? undefined : 'emp-1', response: status === 'Open' ? '' : 'Our team has noted this and scheduled the work.', history: [{ at: ts(-18 + i), by: 'Customer', text: 'Complaint raised' }] }))
  db.siteVisits.push(
    { ...base('sv-1', -3), projectId: 'prj-1', customerId: 'cus-1', date: d(2), time: '10:30', purpose: 'Review tile selection on site', status: 'Confirmed' },
    { ...base('sv-2', -1), projectId: 'prj-4', customerId: 'cus-4', date: d(4), time: '16:00', purpose: 'Progress review', status: 'Requested' },
    { ...base('sv-3', -20), projectId: 'prj-1', customerId: 'cus-1', date: d(-14), time: '11:00', purpose: 'Roof concreting', status: 'Completed' },
    { ...base('sv-4', -2), projectId: 'prj-2', customerId: 'cus-2', date: d(0), time: '15:00', purpose: 'Elevation discussion', status: 'Confirmed' },
  )
  const mnt: [number, string, DB['maintenance'][number]['status'], 'Free' | 'Paid', number][] = [[3, 'Terrace waterproofing touch-up', 'Scheduled', 'Free', 0], [3, 'Motor starter replacement', 'Resolved', 'Paid', 1800], [10, 'Door hinge adjustment', 'Confirmed', 'Free', 0], [10, 'Drain block clearing', 'Open', 'Paid', 900], [3, 'Window glass replacement', 'In Repair', 'Paid', 2400], [10, 'Wall seepage check', 'Open', 'Free', 0], [3, 'Gate repainting', 'Confirmed', 'Paid', 3500], [3, 'Sump cleaning', 'Scheduled', 'Paid', 1500], [10, 'Switch replacement', 'Resolved', 'Free', 0], [3, 'Compound wall crack sealing', 'Open', 'Free', 0], [10, 'Bathroom tile re-grouting', 'Scheduled', 'Free', 0]]
  mnt.forEach(([p, title, status, chargeType, charge], i) => db.maintenance.push({ ...base(`mnt-${i + 1}`, -22 + i), projectId: `prj-${p}`, customerId: db.projects[p - 1].customerId, title, description: title, warrantyTill: d(330), status, chargeType, charge, technicianId: status === 'Open' ? undefined : 'emp-14', appointmentDate: status === 'Scheduled' ? d(3) : undefined, history: [{ at: ts(-22 + i), by: 'Customer', text: 'Service requested' }] }))
  db.handovers.push({ ...base('ho-1', -20), projectId: 'prj-3', checklist: ['Final inspection cleared', 'Pending defects closed', 'Final settlement received', 'Keys handed over', 'Warranty documents shared', 'Completion certificate issued'].map((text) => ({ text, done: true })), warrantyStart: d(-20), warrantyMonths: 12, acknowledgedAt: ts(-19), status: 'Handed Over' })
  db.family.push({ ...base('fam-1', -30, 'user-cus'), customerId: 'cus-1', name: 'Sangeetha Karthikeyan', phone: '9842755555', relation: 'Spouse', canView: true, canSeePayments: true })

  // Documents
  const docs: [string, string, string, boolean, boolean][] = [['prj-1', 'Agreements', 'Construction agreement.txt', true, false], ['prj-1', 'Drawings', 'Floor plan - approved.txt', true, true], ['prj-1', 'Drawings', 'Structural drawing notes.txt', false, true], ['prj-1', 'Approvals', 'Building plan approval.txt', true, false], ['prj-2', 'Agreements', 'Construction agreement.txt', true, false], ['prj-4', 'Drawings', 'Working drawings index.txt', true, true], ['prj-3', 'Warranty', 'Warranty certificate.txt', true, false], ['prj-3', 'Handover', 'Handover checklist.txt', true, false], ['prj-1', 'Quality', 'Cube test report.txt', true, false]]
  docs.forEach(([projectId, folder, name, customerVisible, employeeVisible], i) => db.documents.push({ ...base(`doc-${i + 1}`, -90 + i * 4), projectId, folder, name, content: `${name.replace('.txt', '')}\n\nProject: ${db.projects.find((p) => p.id === projectId)!.name}\nThis is a sample demonstration document created with the demo data. It has no legal effect.`, versions: [], customerVisible, employeeVisible, expiryDate: folder === 'Approvals' ? d(20) : undefined }))

  // Calendar events
  db.events.push(
    { ...base('ev-1'), title: 'Weekly supervisors meeting', date: d(1), time: '09:30', type: 'Meeting' },
    { ...base('ev-2'), title: 'Soil test site visit', date: d(5), time: '11:00', type: 'Site Visit', projectId: 'prj-6' },
    { ...base('ev-3'), title: 'Renew building approval', date: d(18), type: 'Reminder', projectId: 'prj-1' },
  )

  // Conversations & messages
  const convs: [string, 'Direct' | 'Project' | 'Announcement', string[], string | undefined, [string, string][]][] = [
    ['Prakash S', 'Direct', ['user-eng', 'emp-1'], undefined, [['user-eng', 'Prakash, please confirm the cement stock at the villa.'], ['emp-1', 'Sir, I will update after the evening count.']]],
    ['Karthikeyan R', 'Direct', ['user-eng', 'cus-1'], 'prj-1', [['cus-1', 'Can we see the tile samples this week?'], ['user-eng', 'Sure sir. I have shared three options for approval.']]],
    ['Villa site team', 'Project', ['user-eng', 'emp-1', 'emp-4', 'emp-12'], 'prj-1', [['user-eng', 'Roof curing must continue for 7 more days.'], ['emp-1', 'Noted sir. Curing is being done twice a day.']]],
    ['Company announcements', 'Announcement', ['user-eng', 'emp-1', 'emp-2', 'emp-4'], undefined, [['user-eng', 'Safety helmets are compulsory on all sites from tomorrow.']]],
    ['Murugesan P', 'Direct', ['user-eng', 'cus-2'], 'prj-2', [['cus-2', 'When will the second floor slab be cast?']]],
    ['Senthil Kumar', 'Direct', ['user-eng', 'emp-2'], undefined, [['emp-2', 'Apartment footing levels are recorded.']]],
    ['Venkatesh Subramaniam', 'Direct', ['user-eng', 'cus-4'], 'prj-4', [['user-eng', 'Monthly progress report will be shared on Friday.']]],
    ['Kavitha Murugan', 'Direct', ['user-eng', 'emp-21'], undefined, [['emp-21', 'Supplier statements are ready for review.']]],
    ['Apartment project team', 'Project', ['user-eng', 'emp-2', 'emp-1'], 'prj-4', [['emp-2', 'JCB work will finish tomorrow.']]],
    ['Rajesh Kanna', 'Direct', ['user-eng', 'cus-5'], 'prj-5', [['cus-5', 'Please share the excavation photos.']]],
  ]
  convs.forEach(([title, type, participantIds, projectId, msgs], i) => {
    const id = `conv-${i + 1}`
    db.conversations.push({ ...base(id, -10 + i), title, type, participantIds, projectId })
    msgs.forEach(([senderId, text], k) => db.messages.push({ ...base(`${id}-m${k + 1}`, -3 + k, senderId), createdAt: ts(-2, 9 + k), conversationId: id, senderId, text, attachments: [], readBy: k === msgs.length - 1 ? [senderId] : participantIds, important: type === 'Announcement' }))
  })

  const notes: [string, string, string, string, string][] = [
    ['user-eng', 'Material requested', 'Prakash S requested OPC 53 Cement for Karthikeyan Residential Villa', '/engineer/material-requests', 'Materials'], ['user-eng', 'Daily report submitted', 'Karthikeyan Residential Villa report awaits review', '/engineer/daily-reports', 'Reports'],
    ['user-eng', 'Leave requested', 'Arunachalam V requested sick leave', '/engineer/leaves', 'Employees'], ['user-eng', 'Complaint raised', 'Damp patch on bedroom wall', '/engineer/complaints', 'Customer'], ['user-eng', 'Site visit requested', 'Green Valley Apartments progress review', '/engineer/site-visits', 'Customer'],
    ['user-eng', 'Low stock', 'Some site materials are at or below minimum stock', '/engineer/inventory', 'Materials'], ['user-eng', 'Expense submitted', 'Tea and snacks for site crew', '/engineer/expenses', 'Finance'], ['user-eng', 'Advance requested', 'Ramasamy G requested a festival advance', '/engineer/payroll', 'Employees'],
    ['user-eng', 'Task submitted', 'A task is waiting for your review', '/engineer/tasks', 'Tasks'], ['user-eng', 'Payment overdue', 'A customer payment request is past its due date', '/engineer/payments', 'Finance'], ['user-eng', 'Customer approval received', 'Kitchen layout approved', '/engineer/approvals', 'Customer'],
    ['emp-1', 'Task assigned', 'Cure roof slab at Karthikeyan Residential Villa', '/employee/tasks', 'Tasks'], ['emp-1', 'Salary paid', 'Your last month salary has been recorded', '/employee/salary', 'Employees'], ['emp-1', 'Material approved', 'Your material request was approved', '/employee/materials', 'Materials'], ['emp-1', 'Announcement', 'Safety helmets are compulsory on all sites', '/employee/messages', 'General'],
    ['cus-1', 'Payment requested', 'Brickwork milestone payment is due soon', '/customer/payments', 'Finance'], ['cus-1', 'Construction update published', 'New update for Karthikeyan Residential Villa', '/customer/updates', 'Reports'], ['cus-1', 'Approval needed', 'Please choose living room floor tiles', '/customer/approvals', 'Customer'], ['cus-1', 'Site visit scheduled', 'Your site visit is confirmed', '/customer/visits', 'Customer'], ['cus-1', 'Quotation ready', 'Granite kitchen platform quotation is ready', '/customer/changes', 'Customer'], ['cus-1', 'Message received', 'Aravind Kumar replied to your question', '/customer/messages', 'General'],
  ]
  notes.forEach(([userId, title, body, link, category], i) => db.notifications.push({ ...base(`ntf-${i + 1}`, -(i % 5)), userId, title, body, link, category, read: i % 3 === 2 }))

  const acts: [string, string, string, string, string][] = [['Prakash S', 'Daily report submitted', 'Karthikeyan Residential Villa', '/engineer/daily-reports', 'prj-1'], ['Aravind Kumar', 'Payment received', 'Partial brickwork payment from Karthikeyan R', '/engineer/payments', 'prj-1'], ['Aravind Kumar', 'Purchase order created', 'PO-0015 for Royal Tiles & Sanitary', '/engineer/purchase-orders', 'prj-7'], ['Senthil Kumar', 'Inspection completed', 'Column alignment passed', '/engineer/inspections', 'prj-2'], ['Aravind Kumar', 'Task assigned', 'Cure roof slab assigned to Prakash S', '/engineer/tasks', 'prj-1']]
  acts.forEach(([actor, action, detail, link, projectId], i) => db.activity.push({ ...base(`act-${i + 1}`, -i), actor, action, detail, link, projectId }))

  db.cashEntries.push(
    { ...base('cash-1', -400), account: 'Cash', type: 'Opening', date: d(-400), amount: 4500000, note: 'Opening balance' },
    { ...base('cash-2', -30), account: 'Petty Cash', type: 'In', date: d(-30), amount: 50000, note: 'Petty cash top-up' },
  )
  return db
}

