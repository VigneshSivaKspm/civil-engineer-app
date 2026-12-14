import { describe, expect, it } from 'vitest'
import { approveAttendance, approvePayroll, approveRequest, checkIn, checkOut, convertRequestToPO, createMaterialRequest, decideAdvance, markAttendance, paySalary, receiveGoods, recordStock, requestAdvance, savePayroll } from '@/store/actions'
import { getDb } from '@/store/db'
import { payrollGross, payrollNet, payrollOutstanding, payrollRecovery, projectExpenses } from '@/services/finance'
import { stockLevel } from '@/services/inventory'
import { weightedProgress, weightsValid } from '@/services/progress'
import { DEFAULT_STAGES } from '@/data/constants'
import { as, newEmployee, newProject } from './helpers'

describe('weighted progress', () => {
  it('is the sum of weight times completion divided by 100', () => {
    expect(weightsValid(DEFAULT_STAGES)).toBe(true)
    const stages = [{ weight: 60, completion: 50, publishedCompletion: 0 }, { weight: 40, completion: 100, publishedCompletion: 100 }]
    expect(weightedProgress(stages as never)).toBe(70)
    expect(weightedProgress(stages as never, true)).toBe(40)
  })
})

describe('attendance, salary and advances', () => {
  const day = (employeeId: string, projectId: string, date: string, extra = {}) => markAttendance({ employeeId, projectId, date, status: 'Present', ...extra })

  it('rejects duplicate and overlapping attendance', () => {
    const a = newProject()
    const b = newProject()
    const e = newEmployee()
    expect(checkIn(e.id, a.id)).toBeNull()
    expect(checkIn(e.id, b.id)).toMatch(/open check-in/)
    expect(checkIn(e.id, a.id)).not.toBeNull()
    expect(day(e.id, a.id, '2026-03-02', { checkIn: '09:00', checkOut: '13:00' })).toBeNull()
    expect(day(e.id, b.id, '2026-03-02', { checkIn: '12:00', checkOut: '17:00' })).toMatch(/overlaps/)
    expect(day(e.id, b.id, '2026-03-02', { checkIn: '14:00', checkOut: '18:00' })).toBeNull()
    expect(day(e.id, a.id, '2026-03-03', { checkIn: '18:00', checkOut: '09:00' })).toMatch(/after check-in/)
  })

  it('calculates gross, net and outstanding salary from approved attendance', () => {
    const p = newProject()
    const e = newEmployee('Daily', 800, 150)
    day(e.id, p.id, '2026-03-02')
    day(e.id, p.id, '2026-03-03', { overtimeHours: 2 })
    day(e.id, p.id, '2026-03-04', { status: 'Half Day' })
    day(e.id, p.id, '2026-03-05', { approval: 'Pending' })
    expect(savePayroll(e.id, '2026-03', { bonus: 500, deductions: 100 })).toBeNull()
    const slip = getDb().payrolls.find((x) => x.employeeId === e.id)!
    expect(slip.daysPayable).toBe(2.5)
    expect(payrollGross(slip)).toBe(800 * 2.5 + 300 + 500)
    expect(payrollNet(slip)).toBe(2700)
    expect(paySalary(slip.id, 100, 'Cash')).toMatch(/Approve/)
    approvePayroll(slip.id)
    expect(paySalary(slip.id, 1000, 'UPI')).toBeNull()
    expect(payrollOutstanding(getDb(), getDb().payrolls.find((x) => x.id === slip.id)!)).toBe(1700)
    expect(paySalary(slip.id, 1701, 'UPI')).not.toBeNull()
  })

  it('recovers an advance once and never more than the earnings', () => {
    const p = newProject()
    const e = newEmployee('Daily', 1000)
    requestAdvance(e.id, 2500, 'Medical')
    const adv = getDb().advances[0]
    decideAdvance(adv.id, 'Approved')
    decideAdvance(adv.id, 'Paid')
    day(e.id, p.id, '2026-03-02')
    day(e.id, p.id, '2026-04-02')
    day(e.id, p.id, '2026-04-03')
    savePayroll(e.id, '2026-03', {})
    savePayroll(e.id, '2026-04', {})
    savePayroll(e.id, '2026-04', {})
    const [march, april] = ['2026-03', '2026-04'].map((m) => getDb().payrolls.find((x) => x.employeeId === e.id && x.month === m)!)
    expect(payrollRecovery(march)).toBe(1000)
    expect(payrollRecovery(april)).toBe(1500)
    expect(payrollNet(april)).toBe(500)
  })

  it('turns a check-in and check-out into approved, payable time', () => {
    const p = newProject()
    const e = newEmployee()
    checkIn(e.id, p.id)
    const record = getDb().attendance.find((a) => a.employeeId === e.id)!
    expect(record.approval).toBe('Pending')
    expect(checkOut(record.id, '23:59')).toBeNull()
    expect(checkOut(record.id, '23:59')).not.toBeNull()
    approveAttendance([record.id])
    expect(getDb().attendance.find((a) => a.id === record.id)!.approval).toBe('Approved')
  })
})

describe('materials and stock', () => {
  const cement = () => getDb().materials[0]
  const level = (projectId: string) => stockLevel(getDb(), projectId, cement().id).available

  it('runs request → approval → purchase order → receipt, booking the cost once', () => {
    const p = newProject()
    as('emp')
    const request = createMaterialRequest({ projectId: p.id, requestedBy: 'emp-1', materialId: cement().id, qty: 100, requiredDate: '2026-06-01', purpose: 'Slab', priority: 'High' })
    as('eng')
    expect(approveRequest(request.id, 100)).toBeNull()
    expect(convertRequestToPO(request.id, getDb().suppliers[0].id, 400, 0, '2026-06-01')).toBeNull()
    expect(convertRequestToPO(request.id, getDb().suppliers[0].id, 400, 0, '2026-06-01')).not.toBeNull()
    const po = getDb().purchaseOrders[0]
    expect(level(p.id)).toBe(0)
    expect(receiveGoods(po.id, { [po.items[0].id]: 60 })).toBeNull()
    expect(getDb().purchaseOrders[0].status).toBe('Partially Received')
    expect(receiveGoods(po.id, { [po.items[0].id]: 41 })).toMatch(/pending/)
    expect(receiveGoods(po.id, { [po.items[0].id]: 40 })).toBeNull()
    expect(receiveGoods(po.id, { [po.items[0].id]: 1 })).not.toBeNull()
    expect(level(p.id)).toBe(100)
    expect(projectExpenses(getDb(), p.id)).toBe(40_000)
    expect(getDb().materialRequests.find((r) => r.id === request.id)!.status).toBe('Received')
  })

  it('reduces stock on consumption and wastage and never goes negative', () => {
    const p = newProject()
    const materialId = cement().id
    expect(recordStock({ projectId: p.id, materialId, type: 'Opening', qty: 50 })).toBeNull()
    expect(recordStock({ projectId: p.id, materialId, type: 'Consumption', qty: 20 })).toBeNull()
    expect(recordStock({ projectId: p.id, materialId, type: 'Wastage', qty: 5 })).toBeNull()
    expect(level(p.id)).toBe(25)
    expect(recordStock({ projectId: p.id, materialId, type: 'Consumption', qty: 26 })).toMatch(/in stock/)
    expect(recordStock({ projectId: p.id, materialId, type: 'Adjustment', qty: -1 })).toMatch(/reason/)
    expect(level(p.id)).toBe(25)
  })

  it('moves stock between sites without creating or losing any', () => {
    const a = newProject()
    const b = newProject()
    const materialId = cement().id
    recordStock({ projectId: a.id, materialId, type: 'Opening', qty: 30 })
    expect(recordStock({ projectId: a.id, materialId, type: 'Transfer Out', qty: 10 })).toMatch(/destination/)
    expect(recordStock({ projectId: a.id, materialId, type: 'Transfer Out', qty: 10, toProjectId: b.id })).toBeNull()
    expect(level(a.id)).toBe(20)
    expect(level(b.id)).toBe(10)
  })
})
