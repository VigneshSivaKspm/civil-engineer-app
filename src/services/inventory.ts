import type { DB, StockTx, StockTxType } from '@/types'

const SIGN: Record<StockTxType, number> = {
  Opening: 1, Receipt: 1, Return: 1, 'Transfer In': 1, 'Customer Supplied': 1, Adjustment: 1,
  Consumption: -1, 'Transfer Out': -1, Wastage: -1, Damaged: -1, 'Supplier Return': -1,
  Issue: 0, // issue is tracked on its own so nothing is deducted twice
}
const round = (n: number) => Math.round(n * 1000) / 1000

export interface StockLevel {
  projectId: string
  materialId: string
  available: number
  issuedPending: number
  free: number
  received: number
  consumed: number
  wasted: number
  minStock: number
  low: boolean
  unitPrice: number
  value: number
}

export function stockLevel(db: DB, projectId: string, materialId: string): StockLevel {
  const txs = db.stockTx.filter((t) => t.projectId === projectId && t.materialId === materialId)
  const total = (...types: StockTxType[]) => round(txs.filter((t) => types.includes(t.type)).reduce((a, t) => a + t.qty, 0))
  const available = round(txs.reduce((a, t) => a + SIGN[t.type] * t.qty, 0))
  const issuedPending = round(Math.max(0, Math.min(available, total('Issue') - total('Consumption'))))
  const priced = [...txs].reverse().find((t) => t.unitPrice > 0)
  const unitPrice = priced?.unitPrice ?? db.materials.find((m) => m.id === materialId)?.unitPrice ?? 0
  const minStock = db.stockItems.find((s) => s.projectId === projectId && s.materialId === materialId)?.minStock ?? 0
  return {
    projectId, materialId, available, issuedPending,
    free: round(available - issuedPending),
    received: total('Receipt'), consumed: total('Consumption'), wasted: total('Wastage', 'Damaged'),
    minStock, low: available <= minStock && minStock > 0, unitPrice,
    value: Math.round(available * unitPrice * 100) / 100,
  }
}

export function siteStock(db: DB, projectId?: string): StockLevel[] {
  const keys = new Set<string>()
  for (const t of db.stockTx) if (!projectId || t.projectId === projectId) keys.add(`${t.projectId}|${t.materialId}`)
  for (const s of db.stockItems) if (!projectId || s.projectId === projectId) keys.add(`${s.projectId}|${s.materialId}`)
  return [...keys].map((k) => {
    const [p, m] = k.split('|')
    return stockLevel(db, p, m)
  })
}

/** Returns an error message when a movement is not allowed. */
export function validateMovement(db: DB, m: { projectId: string; materialId: string; type: StockTxType; qty: number; note?: string }): string | null {
  if (!Number.isFinite(m.qty) || m.qty === 0) return 'Enter a quantity'
  if (m.type === 'Adjustment') return m.note?.trim() ? null : 'An adjustment needs a written reason'
  if (m.qty < 0) return 'Quantity must be positive'
  const level = stockLevel(db, m.projectId, m.materialId)
  if (m.type === 'Issue' && m.qty > level.free) return `Only ${level.free} is free to issue`
  if (SIGN[m.type] < 0 && m.qty > level.available) return `Only ${level.available} is in stock`
  return null
}

export function movementHistory(db: DB, projectId: string, materialId: string): StockTx[] {
  return db.stockTx.filter((t) => t.projectId === projectId && t.materialId === materialId).sort((a, b) => b.date.localeCompare(a.date))
}
