import { describe, expect, it } from 'vitest'
import { createPaymentRequest, decideChange, quoteChange, recordPayment, requestChange, reversePayment, submitPayment, verifyPayment } from '@/store/actions'
import { getDb } from '@/store/db'
import { confirmedPayments, projectFinance, requestBalance, requestStatus, sum } from '@/services/finance'
import { inr } from '@/utils/format'
import { as, newProject } from './helpers'

const finance = (id: string) => projectFinance(getDb(), getDb().projects.find((p) => p.id === id)!)
const lastRequest = () => getDb().paymentRequests[0]

describe('currency and money arithmetic', () => {
  it('formats rupees with Indian digit grouping', () => {
    expect(inr(12345678)).toBe('₹1,23,45,678')
    expect(inr(-150000)).toBe('-₹1,50,000')
    expect(inr(12500000, true)).toBe('₹1.25 Cr')
    expect(inr(Number.NaN)).toBe('₹0')
  })
  it('adds decimals without floating point drift', () => {
    expect(sum([0.1, 0.2])).toBe(0.3)
    expect(sum([1000.45, -0.45])).toBe(1000)
  })
})

describe('contract value and change orders', () => {
  it('adds only approved changes to the contract, once', () => {
    const p = newProject(2_000_000)
    const extra = requestChange({ projectId: p.id, description: 'Add a balcony' })
    const dropped = requestChange({ projectId: p.id, description: 'Extra room' })
    expect(finance(p.id).revised).toBe(2_000_000)

    expect(quoteChange(extra.id, 50_000, 25_000, 10)).toBeNull()
    expect(quoteChange(dropped.id, 90_000, 0, 0)).toBeNull()
    expect(finance(p.id).revised).toBe(2_000_000)

    as('cus')
    expect(decideChange(extra.id, true)).toBeNull()
    expect(decideChange(dropped.id, false)).toBeNull()
    expect(decideChange(extra.id, true)).not.toBeNull()
    expect(finance(p.id).revised).toBe(2_075_000)
    expect(finance(p.id).original).toBe(2_000_000)
    expect(getDb().projects.find((x) => x.id === p.id)!.endDate).toBe('2027-01-10')
  })
  it('lets a negative change reduce the contract', () => {
    const p = newProject(500_000)
    const c = requestChange({ projectId: p.id, description: 'Remove compound wall' })
    quoteChange(c.id, -40_000, -10_000, 0)
    decideChange(c.id, true)
    expect(finance(p.id).revised).toBe(450_000)
  })
})

describe('customer payments', () => {
  it('tracks partial payments and the outstanding balance', () => {
    const p = newProject(1_000_000)
    expect(createPaymentRequest({ projectId: p.id, purpose: 'Foundation', amount: 100_000, dueDate: '2099-01-01' })).toBeNull()
    const r = lastRequest()
    expect(recordPayment({ projectId: p.id, requestId: r.id, amount: 40_000, method: 'UPI', reference: 'A1' })).toBeNull()
    expect(requestBalance(getDb(), r)).toBe(60_000)
    expect(requestStatus(getDb(), r)).toBe('Partially Paid')
    expect(finance(p.id).balance).toBe(960_000)
    expect(recordPayment({ projectId: p.id, requestId: r.id, amount: 60_001, method: 'UPI', reference: 'A2' })).toMatch(/more than the balance/)
  })
  it('counts a customer submission only after the engineer verifies it', () => {
    const p = newProject()
    createPaymentRequest({ projectId: p.id, purpose: 'Advance', amount: 75_000, dueDate: '2099-01-01' })
    const r = lastRequest()
    as('cus')
    expect(submitPayment({ projectId: p.id, requestId: r.id, amount: 75_000, method: 'Demo Online Payment', reference: 'D1' })).toBeNull()
    expect(confirmedPayments(getDb(), p.id)).toBe(0)
    expect(requestStatus(getDb(), r)).toBe('Under Verification')
    as('eng')
    const pay = getDb().payments[0]
    expect(verifyPayment(pay.id, true)).toBeNull()
    expect(verifyPayment(pay.id, true)).not.toBeNull()
    expect(confirmedPayments(getDb(), p.id)).toBe(75_000)
    expect(getDb().payments[0].receiptNo).toBeTruthy()
    expect(requestStatus(getDb(), r)).toBe('Paid')
  })
  it('removes a reversed payment from the totals', () => {
    const p = newProject()
    recordPayment({ projectId: p.id, amount: 30_000, method: 'Cash' })
    const pay = getDb().payments[0]
    expect(reversePayment(pay.id, '')).not.toBeNull()
    expect(reversePayment(pay.id, 'Cheque bounced')).toBeNull()
    expect(reversePayment(pay.id, 'again')).not.toBeNull()
    expect(confirmedPayments(getDb(), p.id)).toBe(0)
  })
  it('blocks duplicate transaction ids and references', () => {
    const p = newProject()
    const input = { projectId: p.id, amount: 1000, method: 'UPI', reference: 'UPI-9', txnId: 'TXN-1' }
    expect(recordPayment(input)).toBeNull()
    expect(recordPayment(input)).not.toBeNull()
    expect(recordPayment({ ...input, txnId: 'TXN-2', reference: ' upi-9 ' })).not.toBeNull()
    expect(confirmedPayments(getDb(), p.id)).toBe(1000)
  })
  it('refuses a second request for the same milestone', () => {
    const p = newProject()
    const m = getDb().milestones.find((x) => x.projectId === p.id)!
    const data = { projectId: p.id, purpose: m.title, amount: 100_000, dueDate: '2099-01-01', milestoneId: m.id }
    expect(createPaymentRequest(data)).toBeNull()
    expect(createPaymentRequest(data)).not.toBeNull()
  })
})
