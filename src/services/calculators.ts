/**
 * Quantity planning estimates. Every assumption is an editable field. These are not structural
 * designs: sizes, grades and reinforcement must come from a qualified engineer.
 */
import { convert, metres, unitsOf } from './units'

export interface CalcField {
  key: string
  label: string
  type?: 'number' | 'select'
  options?: string[]
  default: string
  /** zero is a meaningful value for this field */
  zeroOk?: boolean
  assumption?: boolean
}
export interface CalcResult { label: string; value: number; unit: string; money?: boolean }
export interface Calculator {
  id: string
  name: string
  formula: string
  fields: CalcField[]
  compute: (n: (key: string) => number, s: (key: string) => string) => CalcResult[]
}

const num = (key: string, label: string, def = '', extra: Partial<CalcField> = {}): CalcField => ({ key, label, default: def, ...extra })
const pick = (key: string, label: string, options: string[], def = options[0]): CalcField => ({ key, label, type: 'select', options, default: def })
const assume = (key: string, label: string, def: string, zeroOk = false): CalcField => ({ key, label, default: def, assumption: true, zeroOk })
const lengthUnit = (def = 'ft') => pick('unit', 'Length unit', unitsOf('length'), def)
const r = (label: string, value: number, unit: string, money = false): CalcResult => ({ label, value, unit, money })
const volumes = (cum: number, label = 'Volume') => [r(label, cum, 'cum'), r(`${label} (cft)`, convert(cum, 'volume', 'cum', 'cft'), 'cft')]

const MIXES: Record<string, [number, number, number]> = { 'M15 (1:2:4)': [1, 2, 4], 'M20 (1:1.5:3)': [1, 1.5, 3], 'M25 (1:1:2)': [1, 1, 2] }
const MORTARS = ['1:3', '1:4', '1:5', '1:6']
const BAG_CUM = 50 / 1440 // one 50 kg bag of cement in cubic metres

function mortar(wetCum: number, ratio: string, dry: number) {
  const sandParts = Number(ratio.split(':')[1])
  const cement = (wetCum * dry) / (1 + sandParts)
  return { bags: cement / BAG_CUM, sand: cement * sandParts }
}

export const CALCULATORS: Calculator[] = [
  {
    id: 'construction-cost', name: 'Construction Cost', formula: 'Cost = built-up area × rate per sq.ft × (1 + contingency%) + additional cost',
    fields: [num('area', 'Built-up area'), pick('unit', 'Area unit', ['sqft', 'sqm']), num('rate', 'Rate per sq.ft (₹)', '2000'), num('extra', 'Additional cost (₹)', '0', { zeroOk: true }), assume('contingency', 'Contingency %', '5', true)],
    compute: (n, s) => {
      const sqft = convert(n('area'), 'area', s('unit'), 'sqft')
      const base = sqft * n('rate')
      const contingency = (base * n('contingency')) / 100
      return [r('Area in sq.ft', sqft, 'sqft'), r('Base cost', base, '', true), r('Contingency', contingency, '', true), r('Estimated total', base + contingency + n('extra'), '', true)]
    },
  },
  {
    id: 'square-feet', name: 'Square Feet', formula: 'Area = length × width × number of similar spaces',
    fields: [num('length', 'Length'), num('width', 'Width'), lengthUnit(), num('count', 'Number of spaces', '1')],
    compute: (n, s) => {
      const sqm = metres(n('length'), s('unit')) * metres(n('width'), s('unit')) * n('count')
      return [r('Area', convert(sqm, 'area', 'sqm', 'sqft'), 'sqft'), r('Area (sq.m)', sqm, 'sqm')]
    },
  },
  {
    id: 'land-area', name: 'Land Area', formula: 'Area ≈ average of the two length sides × average of the two width sides. 1 cent = 435.6 sqft, 1 ground = 2400 sqft, 1 acre = 100 cents',
    fields: [num('a', 'North side'), num('b', 'East side'), num('c', 'South side'), num('d', 'West side'), lengthUnit()],
    compute: (n, s) => {
      const u = s('unit')
      const sqm = ((metres(n('a'), u) + metres(n('c'), u)) / 2) * ((metres(n('b'), u) + metres(n('d'), u)) / 2)
      return [r('Area', convert(sqm, 'area', 'sqm', 'sqft'), 'sqft'), r('Area (sq.m)', sqm, 'sqm'), r('Cents', convert(sqm, 'area', 'sqm', 'cents'), 'cents'), r('Grounds', convert(sqm, 'area', 'sqm', 'grounds'), 'grounds'), r('Acres', convert(sqm, 'area', 'sqm', 'acres'), 'acres')]
    },
  },
  {
    id: 'concrete', name: 'Concrete Volume', formula: 'Volume = length × width × depth × quantity × (1 + wastage%)',
    fields: [num('length', 'Length'), num('width', 'Width'), num('depth', 'Depth or thickness'), lengthUnit(), num('count', 'Quantity', '1'), assume('wastage', 'Wastage %', '3', true)],
    compute: (n, s) => volumes(metres(n('length'), s('unit')) * metres(n('width'), s('unit')) * metres(n('depth'), s('unit')) * n('count') * (1 + n('wastage') / 100)),
  },
  {
    id: 'cement', name: 'Cement', formula: 'Dry volume = wet volume × dry factor. Each material = dry volume × its share of the mix. 1 bag = 50 kg = 0.0347 cum',
    fields: [num('volume', 'Concrete volume'), pick('unit', 'Volume unit', ['cum', 'cft']), pick('mix', 'Nominal mix', Object.keys(MIXES), 'M20 (1:1.5:3)'), assume('dry', 'Dry volume factor', '1.54')],
    compute: (n, s) => {
      const dry = convert(n('volume'), 'volume', s('unit'), 'cum') * n('dry')
      const [c, sand, agg] = MIXES[s('mix')]
      const total = c + sand + agg
      return [r('Cement', (dry * c) / total / BAG_CUM, 'bags'), r('Sand', convert((dry * sand) / total, 'volume', 'cum', 'cft'), 'cft'), r('Aggregate', convert((dry * agg) / total, 'volume', 'cum', 'cft'), 'cft')]
    },
  },
  {
    id: 'sand', name: 'Sand', formula: 'Volume = length × width × depth × (1 + bulking and wastage%). Weight = volume × density',
    fields: [num('length', 'Length'), num('width', 'Width'), num('depth', 'Filling depth'), lengthUnit(), assume('wastage', 'Bulking and wastage %', '10', true), assume('density', 'Density (kg per cum)', '1600')],
    compute: (n, s) => {
      const cum = metres(n('length'), s('unit')) * metres(n('width'), s('unit')) * metres(n('depth'), s('unit')) * (1 + n('wastage') / 100)
      return [...volumes(cum, 'Sand'), r('Weight', (cum * n('density')) / 1000, 'tonnes')]
    },
  },
  {
    id: 'brick', name: 'Brick', formula: 'Bricks = (wall area − openings) × wall thickness ÷ volume of one brick with mortar joint × (1 + wastage%)',
    fields: [
      num('length', 'Wall length'), num('height', 'Wall height'), lengthUnit(), pick('wall', 'Wall thickness (mm)', ['230', '115']), num('openings', 'Door and window area (sq.m)', '0', { zeroOk: true }),
      assume('bl', 'Brick length (mm)', '230'), assume('bw', 'Brick width (mm)', '110'), assume('bh', 'Brick height (mm)', '75'), assume('joint', 'Mortar joint (mm)', '10'), pick('ratio', 'Mortar mix', MORTARS, '1:5'), assume('wastage', 'Wastage %', '5', true),
    ],
    compute: (n, s) => {
      const area = Math.max(0, metres(n('length'), s('unit')) * metres(n('height'), s('unit')) - n('openings'))
      const wall = area * (Number(s('wall')) / 1000)
      const j = n('joint')
      const withJoint = ((n('bl') + j) / 1000) * ((n('bw') + j) / 1000) * ((n('bh') + j) / 1000)
      const bricks = wall / withJoint
      const net = (bricks * n('bl') * n('bw') * n('bh')) / 1e9
      const m = mortar(Math.max(0, wall - net), s('ratio'), 1.33)
      return [r('Bricks', Math.ceil(bricks * (1 + n('wastage') / 100)), 'nos'), r('Mortar cement', m.bags, 'bags'), r('Mortar sand', convert(m.sand, 'volume', 'cum', 'cft'), 'cft')]
    },
  },
  {
    id: 'steel', name: 'Steel Weight', formula: 'Weight per metre = diameter² ÷ 162 (kg). Total = weight per metre × length × bars',
    fields: [pick('dia', 'Bar diameter (mm)', ['6', '8', '10', '12', '16', '20', '25', '32'], '12'), num('length', 'Length of one bar'), lengthUnit('m'), num('count', 'Number of bars', '1'), assume('wastage', 'Cutting wastage %', '3', true), num('price', 'Price per kg (₹)', '65', { zeroOk: true })],
    compute: (n, s) => {
      const perMetre = Number(s('dia')) ** 2 / 162
      const kg = perMetre * metres(n('length'), s('unit')) * n('count') * (1 + n('wastage') / 100)
      return [r('Weight per metre', perMetre, 'kg'), r('Total weight', kg, 'kg'), r('Total weight (tonnes)', kg / 1000, 'tonnes'), r('Estimated cost', kg * n('price'), '', true)]
    },
  },
  {
    id: 'tile', name: 'Tile', formula: 'Tiles = floor area ÷ tile area × (1 + wastage%), rounded up',
    fields: [num('length', 'Room length'), num('width', 'Room width'), lengthUnit(), num('tl', 'Tile length (mm)', '600'), num('tw', 'Tile width (mm)', '600'), assume('box', 'Tiles per box', '4'), assume('wastage', 'Wastage %', '7', true)],
    compute: (n, s) => {
      const area = metres(n('length'), s('unit')) * metres(n('width'), s('unit'))
      const tiles = Math.ceil((area / ((n('tl') / 1000) * (n('tw') / 1000))) * (1 + n('wastage') / 100))
      return [r('Floor area', convert(area, 'area', 'sqm', 'sqft'), 'sqft'), r('Tiles', tiles, 'nos'), r('Boxes', Math.ceil(tiles / n('box')), 'boxes')]
    },
  },
  {
    id: 'paint', name: 'Paint', formula: 'Litres = (area − openings) × coats ÷ coverage per litre',
    fields: [num('area', 'Wall area'), pick('unit', 'Area unit', ['sqft', 'sqm']), num('openings', 'Openings (same unit)', '0', { zeroOk: true }), num('coats', 'Number of coats', '2'), assume('coverage', 'Coverage (sq.ft per litre, one coat)', '120'), num('price', 'Price per litre (₹)', '350', { zeroOk: true })],
    compute: (n, s) => {
      const sqft = Math.max(0, convert(n('area') - n('openings'), 'area', s('unit'), 'sqft'))
      const litres = (sqft * n('coats')) / n('coverage')
      return [r('Painted area', sqft, 'sqft'), r('Paint required', litres, 'litres'), r('Estimated paint cost', litres * n('price'), '', true)]
    },
  },
  {
    id: 'plastering', name: 'Plastering', formula: 'Wet mortar = area × thickness. Dry mortar = wet × 1.33, split by the mix ratio',
    fields: [num('area', 'Plaster area'), pick('unit', 'Area unit', ['sqft', 'sqm']), num('thickness', 'Thickness (mm)', '12'), pick('ratio', 'Mortar mix', MORTARS, '1:4'), assume('dry', 'Dry volume factor', '1.33')],
    compute: (n, s) => {
      const wet = convert(n('area'), 'area', s('unit'), 'sqm') * (n('thickness') / 1000)
      const m = mortar(wet, s('ratio'), n('dry'))
      return [r('Cement', m.bags, 'bags'), r('Sand', convert(m.sand, 'volume', 'cum', 'cft'), 'cft'), r('Wet mortar', wet, 'cum')]
    },
  },
  {
    id: 'excavation', name: 'Excavation', formula: 'Volume = length × width × depth. Loose soil = volume × (1 + swell%)',
    fields: [num('length', 'Length'), num('width', 'Width'), num('depth', 'Depth'), lengthUnit(), num('count', 'Number of pits', '1'), assume('swell', 'Soil swell %', '25', true), assume('truck', 'Truck capacity (cum)', '6')],
    compute: (n, s) => {
      const cum = metres(n('length'), s('unit')) * metres(n('width'), s('unit')) * metres(n('depth'), s('unit')) * n('count')
      const loose = cum * (1 + n('swell') / 100)
      return [...volumes(cum, 'Excavated volume'), r('Loose soil', loose, 'cum'), r('Truck loads', Math.ceil(loose / n('truck')), 'loads')]
    },
  },
  {
    id: 'water-tank', name: 'Water Tank', formula: 'Rectangular: length × width × water depth. Circular: π × (diameter ÷ 2)² × water depth. 1 cum = 1000 litres',
    fields: [pick('shape', 'Shape', ['Rectangular', 'Circular']), num('length', 'Length or diameter'), num('width', 'Width (rectangular only)', '1'), num('depth', 'Water depth'), lengthUnit()],
    compute: (n, s) => {
      const u = s('unit')
      const l = metres(n('length'), u)
      const cum = s('shape') === 'Circular' ? Math.PI * (l / 2) ** 2 * metres(n('depth'), u) : l * metres(n('width'), u) * metres(n('depth'), u)
      return [r('Capacity', convert(cum, 'volume', 'cum', 'litres'), 'litres'), ...volumes(cum)]
    },
  },
  {
    id: 'labour', name: 'Labour Cost', formula: 'Cost = (masons × mason wage + helpers × helper wage) × days + overtime hours × overtime rate',
    fields: [num('masons', 'Skilled workers', '2'), num('mw', 'Skilled wage per day (₹)', '1000'), num('helpers', 'Helpers', '3', { zeroOk: true }), num('hw', 'Helper wage per day (₹)', '650'), num('days', 'Days', '6'), num('ot', 'Total overtime hours', '0', { zeroOk: true }), num('otr', 'Overtime rate per hour (₹)', '120', { zeroOk: true })],
    compute: (n) => {
      const skilled = n('masons') * n('mw') * n('days')
      const helpers = n('helpers') * n('hw') * n('days')
      const overtime = n('ot') * n('otr')
      return [r('Skilled labour', skilled, '', true), r('Helpers', helpers, '', true), r('Overtime', overtime, '', true), r('Total labour cost', skilled + helpers + overtime, '', true)]
    },
  },
  {
    id: 'units', name: 'Unit Conversion', formula: 'Converted value = value × (size of source unit ÷ size of target unit). 1 bag = 50 kg',
    fields: [num('value', 'Value'), pick('dimension', 'Measure', ['length', 'area', 'volume', 'weight']), pick('from', 'From unit', unitsOf('length'), 'ft')],
    compute: (n, s) => {
      const d = s('dimension') as 'length'
      return unitsOf(d).filter((u) => u !== s('from')).map((u) => r(u, convert(n('value'), d, s('from'), u), u))
    },
  },
]

/** Returns an error message for the first unusable input, or null. */
export function validateInputs(calc: Calculator, values: Record<string, string>): string | null {
  for (const f of calc.fields) {
    if (f.type === 'select') continue
    const raw = values[f.key]
    if (raw === undefined || raw.trim() === '') return `Enter: ${f.label}`
    const n = Number(raw)
    if (!Number.isFinite(n) || n < 0 || (n === 0 && !f.zeroOk)) return `${f.label} must be ${f.zeroOk ? 'zero or more' : 'greater than zero'}`
  }
  return null
}

export function runCalculator(calc: Calculator, values: Record<string, string>): CalcResult[] {
  return calc.compute((k) => Number(values[k]), (k) => values[k])
}
export const defaultValues = (calc: Calculator) => Object.fromEntries(calc.fields.map((f) => [f.key, f.default]))
