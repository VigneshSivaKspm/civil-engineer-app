/** Conversion factors to a base unit per dimension: metre, square metre, cubic metre, kilogram. */
export const UNITS = {
  length: { m: 1, ft: 0.3048, cm: 0.01, mm: 0.001 },
  area: { sqm: 1, sqft: 0.09290304, cents: 40.468564224, grounds: 222.967296, acres: 4046.8564224 },
  volume: { cum: 1, cft: 0.028316846592, litres: 0.001 },
  weight: { kg: 1, tonnes: 1000, bags: 50 },
} as const

export type Dimension = keyof typeof UNITS
export const unitsOf = (d: Dimension) => Object.keys(UNITS[d])

export function convert(value: number, dimension: Dimension, from: string, to: string): number {
  const table = UNITS[dimension] as Record<string, number>
  if (!(from in table) || !(to in table)) throw new Error(`Unknown ${dimension} unit`)
  return (value * table[from]) / table[to]
}
export const metres = (v: number, unit: string) => convert(v, 'length', unit, 'm')
