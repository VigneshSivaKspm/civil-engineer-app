import { DEFAULT_STAGES } from '@/data/constants'
import { createProject } from '@/store/actions'
import { useDb, getDb } from '@/store/db'
import { useSession } from '@/store/session'

export const as = (role: 'eng' | 'emp' | 'cus') => useSession.getState().loginAs(`user-${role}`)

/** A clean building with no money, stock or attendance history. */
export function newProject(contractValue = 1_000_000, customerId = 'cus-1') {
  return createProject(
    {
      name: 'Test House', customerId, type: 'Independent House', contractType: 'Full Construction', description: '', address: 'Test Street', city: 'Salem', district: 'Salem',
      landArea: 1500, builtUpArea: 1000, areaUnit: 'Sqft', floors: 1, rooms: 3, ratePerSqft: 1000, contractValue, materialBudget: 0, labourBudget: 0, machineryBudget: 0,
      otherBudget: 0, advance: 0, estimatedCost: contractValue * 0.8, startDate: '2026-01-01', endDate: '2026-12-31', employeeIds: [], subcontractorIds: [], workingDays: ['Monday'], status: 'Ongoing',
    },
    DEFAULT_STAGES,
  )
}

export function newEmployee(salaryType: 'Daily' | 'Monthly' = 'Daily', salaryAmount = 800, overtimeRate = 150) {
  const template = getDb().employees[0]
  const { id: _id, ...rest } = template
  return useDb.getState().add('employees', { ...rest, code: 'EMP-T', name: 'Test Worker', salaryType, salaryAmount, overtimeRate, leaveBalance: 10 })
}
