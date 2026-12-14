/**
 * A deterministic command reader over local records. It matches keywords (English, Tamil and
 * Tanglish); it is not an AI model and nothing is sent anywhere.
 */
import type { DB, Project, User } from '@/types'
import { daysFromToday, fmtDate, inr, num, pct, today } from '@/utils/format'
import { portfolioFinance, projectFinance, requestBalance, requestStatus, sumBy, payrollNet, payrollOutstanding, isActiveRequest } from './finance'
import { currentStage, weightedProgress } from './progress'
import { siteStock } from './inventory'
import { visibleProjects } from './permissions'

export interface Answer {
  text: string
  rows?: { label: string; value: string; to?: string }[]
  link?: { to: string; label: string }
}

export const EXAMPLES: Record<'engineer' | 'employee', string[]> = {
  engineer: ['Show ongoing projects', 'Who is absent today?', 'How much money is pending?', 'Which projects are delayed?', "Today's expenses", 'Cement stock', 'Overdue customers', 'My pending tasks', 'Salary expenses this month', 'Weekly progress summary', 'Karthikeyan building details', 'Innaiku evlo expense?', 'Pending payment evlo?'],
  employee: ['My pending tasks', 'My attendance this month', 'My salary', 'Cement stock evlo?', 'Show my buildings'],
}

const has = (q: string, ...words: string[]) => words.some((w) => q.includes(w))
const none = (text: string): Answer => ({ text })
const NOT_ALLOWED = 'That information is available to the engineer only.'

function projectRows(db: DB, list: Project[], base: string) {
  return list.map((p) => {
    const stages = db.stages.filter((s) => s.projectId === p.id)
    return { label: p.name, value: `${pct(weightedProgress(stages))} · ${currentStage(stages)?.title ?? ''}`, to: base === '/engineer' ? `${base}/buildings/${p.id}` : `${base}/buildings?id=${p.id}` }
  })
}

export function answer(db: DB, user: User, question: string): Answer {
  const q = question.toLowerCase().trim()
  if (!q) return none('Type a question or pick one of the examples.')
  const eng = user.role === 'engineer'
  const base = `/${user.role}`
  const projects = visibleProjects(db, user)
  const ids = new Set(projects.map((p) => p.id))
  const nameOf = (id?: string) => db.projects.find((p) => p.id === id)?.name ?? 'Office'
  const month = today().slice(0, 7)

  // Stock: "<material> stock", "cement evlo", "இருப்பு"
  const material = db.materials.find((m) => {
    const name = m.name.toLowerCase()
    return q.includes(name) || q.includes(m.category.toLowerCase()) || (m.category === 'Cement' && q.includes('சிமெண்ட்'))
  })
  if (has(q, 'stock', 'இருப்பு', 'irukku') || (material && has(q, 'evlo', 'எவ்வளவு', 'how much'))) {
    const levels = siteStock(db).filter((s) => ids.has(s.projectId) && (material ? db.materials.find((m) => m.id === s.materialId)?.category === material.category : s.low))
    if (!levels.length) return none(material ? `No ${material.category} stock is recorded at your sites.` : 'No item is below its minimum stock level.')
    return {
      text: material ? `${material.category} stock across your sites:` : 'Items below minimum stock:',
      rows: levels.map((s) => { const m = db.materials.find((x) => x.id === s.materialId)!; return { label: `${nameOf(s.projectId)} · ${m.name}`, value: `${num(s.available)} ${m.unit}${s.low ? ' (low)' : ''}` } }),
      link: eng ? { to: '/engineer/inventory', label: 'Open inventory' } : undefined,
    }
  }

  if (has(q, 'task', 'velai', 'வேலை', 'பணி')) {
    const open = db.tasks.filter((t) => !['Completed', 'Cancelled'].includes(t.status) && ids.has(t.projectId) && (eng || t.assigneeId === user.employeeId))
    const list = has(q, 'overdue', 'late') ? open.filter((t) => t.dueDate < today()) : open
    return { text: `${list.length} pending task(s).`, rows: list.sort((a, b) => a.dueDate.localeCompare(b.dueDate)).slice(0, 8).map((t) => ({ label: t.title, value: `${fmtDate(t.dueDate)} · ${t.status}`, to: `${base}/tasks?id=${t.id}` })), link: { to: `${base}/tasks`, label: 'Open tasks' } }
  }

  if (has(q, 'salary', 'sambalam', 'சம்பளம்', 'payroll')) {
    if (!eng) {
      const own = db.payrolls.filter((p) => p.employeeId === user.employeeId).sort((a, b) => b.month.localeCompare(a.month))
      return { text: own.length ? 'Your recent payslips:' : 'No payslip has been prepared yet.', rows: own.slice(0, 3).map((p) => ({ label: p.month, value: `${inr(payrollNet(p))} · pending ${inr(payrollOutstanding(db, p))}` })), link: { to: '/employee/salary', label: 'Open my salary' } }
    }
    const paid = sumBy(db.salaryPayments.filter((p) => p.date.startsWith(month)), (p) => p.amount)
    const pending = sumBy(db.payrolls.filter((p) => p.status === 'Approved'), (p) => payrollOutstanding(db, p))
    return { text: `Salary paid this month: ${inr(paid)}. Approved salary still to pay: ${inr(pending)}.`, link: { to: '/engineer/payroll', label: 'Open payroll' } }
  }

  if (has(q, 'absent', 'varala', 'வரல', 'விடுப்பு') || has(q, 'attendance', 'present', 'வருகை')) {
    if (!eng) {
      const records = db.attendance.filter((a) => a.employeeId === user.employeeId && a.date.startsWith(month))
      return { text: `This month: ${records.filter((r) => r.status === 'Present' || r.status === 'Overtime').length} present, ${records.filter((r) => r.status === 'Half Day').length} half day, ${records.filter((r) => r.status === 'Absent').length} absent.`, link: { to: '/employee/attendance', label: 'Open attendance' } }
    }
    const records = db.attendance.filter((a) => a.date === today())
    const presentOnly = has(q, 'present') && !has(q, 'absent')
    const list = records.filter((r) => (presentOnly ? ['Present', 'Half Day', 'Overtime'].includes(r.status) : ['Absent', 'Paid Leave', 'Unpaid Leave'].includes(r.status)))
    const unmarked = db.employees.filter((e) => e.status === 'Active' && !e.archived && !records.some((r) => r.employeeId === e.id)).length
    return { text: `${list.length} employee(s) ${presentOnly ? 'present' : 'absent or on leave'} today. ${unmarked} not yet marked.`, rows: list.map((r) => ({ label: db.employees.find((e) => e.id === r.employeeId)?.name ?? '', value: r.status, to: `/engineer/employees/${r.employeeId}` })), link: { to: '/engineer/attendance', label: 'Open attendance' } }
  }

  if (has(q, 'expense', 'selavu', 'செலவு', 'spent')) {
    if (!eng) return none(NOT_ALLOWED)
    const monthly = has(q, 'month', 'maasam', 'மாதம்')
    const list = db.expenses.filter((e) => e.status !== 'Rejected' && !e.archived && (monthly ? e.date.startsWith(month) : e.date === today()))
    return { text: `${monthly ? "This month's" : "Today's"} expenses: ${inr(sumBy(list, (e) => e.amount))} in ${list.length} entries.`, rows: list.slice(0, 8).map((e) => ({ label: e.title, value: `${inr(e.amount)} · ${nameOf(e.projectId)}` })), link: { to: '/engineer/expenses', label: 'Open expenses' } }
  }

  if (has(q, 'overdue')) {
    if (!eng) return none(NOT_ALLOWED)
    const list = db.paymentRequests.filter((r) => requestStatus(db, r) === 'Overdue')
    return { text: list.length ? `${list.length} overdue payment request(s), ${inr(sumBy(list, (r) => requestBalance(db, r)))} in total.` : 'No customer payment is overdue.', rows: list.map((r) => ({ label: db.customers.find((c) => c.id === r.customerId)?.name ?? '', value: `${inr(requestBalance(db, r))} · due ${fmtDate(r.dueDate)}`, to: `/engineer/payments?id=${r.id}` })) }
  }

  if (has(q, 'pending', 'outstanding', 'balance', 'money', 'payment', 'baaki', 'பாக்கி', 'நிலுவை', 'panam', 'பணம்')) {
    if (!eng) return none(NOT_ALLOWED)
    const f = portfolioFinance(db, projects)
    const open = db.paymentRequests.filter((r) => isActiveRequest(r) && requestBalance(db, r) > 0)
    return { text: `Balance on all contracts: ${inr(f.outstanding)}. Open payment requests: ${inr(sumBy(open, (r) => requestBalance(db, r)))}.`, rows: projects.map((p) => ({ p, f: projectFinance(db, p) })).filter((x) => x.f.balance > 0).sort((a, b) => b.f.balance - a.f.balance).slice(0, 6).map(({ p, f }) => ({ label: p.name, value: inr(f.balance), to: `/engineer/buildings/${p.id}?tab=payments` })), link: { to: '/engineer/payments', label: 'Open payments' } }
  }

  if (has(q, 'delay', 'thamadham', 'தாமதம்')) {
    const list = projects.filter((p) => p.status === 'Delayed' || (p.status === 'Ongoing' && p.endDate < today()))
    return { text: list.length ? `${list.length} delayed project(s):` : 'No project is marked delayed.', rows: projectRows(db, list, base) }
  }
  if (has(q, 'ongoing', 'running', 'nadakkum', 'நடக்கும்', 'my building')) {
    const list = has(q, 'my building') ? projects : projects.filter((p) => p.status === 'Ongoing')
    return { text: `${list.length} project(s):`, rows: projectRows(db, list, base) }
  }
  if (has(q, 'weekly', 'progress', 'summary', 'munnetram', 'முன்னேற்றம்')) {
    const since = daysFromToday(-7)
    const active = projects.filter((p) => p.status === 'Ongoing' || p.status === 'Delayed')
    const reports = db.dailyReports.filter((r) => r.date >= since && ids.has(r.projectId) && (eng || r.authorId === user.employeeId))
    const done = db.tasks.filter((t) => t.status === 'Completed' && t.updatedAt.slice(0, 10) >= since && ids.has(t.projectId))
    return { text: `Last 7 days: ${reports.length} site report(s), ${done.length} task(s) completed.`, rows: projectRows(db, active, base) }
  }

  // "<name> building details": match a building or a customer by any distinctive word.
  const words = q.split(/[^\p{L}\p{M}]+/u).filter((w) => w.length > 3 && !['building', 'details', 'house', 'show', 'about', 'project'].includes(w))
  const matches = projects.filter((p) => {
    const hay = `${p.name} ${eng ? db.customers.find((c) => c.id === p.customerId)?.name ?? '' : ''} ${p.city}`.toLowerCase()
    return words.some((w) => hay.includes(w))
  })
  if (matches.length) {
    if (matches.length === 1) {
      const p = matches[0]
      const stages = db.stages.filter((s) => s.projectId === p.id)
      const rows = [
        { label: 'Status', value: p.status }, { label: 'Progress', value: pct(weightedProgress(stages)) }, { label: 'Current stage', value: currentStage(stages)?.title ?? '—' }, { label: 'Expected completion', value: fmtDate(p.endDate) },
        ...(eng ? (() => { const f = projectFinance(db, p); return [{ label: 'Contract value', value: inr(f.revised) }, { label: 'Received', value: inr(f.received) }, { label: 'Balance', value: inr(f.balance) }] })() : []),
      ]
      return { text: p.name, rows, link: { to: eng ? `/engineer/buildings/${p.id}` : `/employee/buildings?id=${p.id}`, label: 'Open building' } }
    }
    return { text: `${matches.length} matching buildings:`, rows: projectRows(db, matches, base) }
  }
  return none('I did not understand that. Try one of the example questions below.')
}
