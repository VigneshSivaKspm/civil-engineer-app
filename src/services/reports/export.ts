import regularUrl from '@expo-google-fonts/noto-sans/400Regular/NotoSans_400Regular.ttf?url'
import boldUrl from '@expo-google-fonts/noto-sans/700Bold/NotoSans_700Bold.ttf?url'
import { getDb } from '@/store/db'
import { downloadBlob, getFile } from '@/services/storage/files'
import { fmtDateTime, nowISO, today } from '@/utils/format'

export type Cell = string | number
export interface TableData { heading?: string; columns: string[]; rows: Cell[][]; totals?: Cell[] }
export interface DocumentSpec {
  title: string
  filename: string
  meta?: [string, string][]
  filters?: string
  tables: TableData[]
  notes?: string[]
  signature?: boolean
  /** Adds a DEMO watermark for simulated financial documents. */
  demo?: boolean
}

const TAMIL = /[\u0B80-\u0BFF]/
export const hasTamil = (spec: DocumentSpec) => TAMIL.test(JSON.stringify(spec))
export const fileSlug = (s: string) => s.replace(/[^\p{L}\p{N}]+/gu, '-').replace(/^-|-$/g, '').toLowerCase() || 'buildone'
const money = (v: Cell) => (typeof v === 'number' ? v.toLocaleString('en-IN', { maximumFractionDigits: 2 }) : v)

let fonts: Promise<[string, string]> | null = null
const toBase64 = async (url: string) => {
  const res = await fetch(url)
  if (!res.ok) throw new Error('The PDF font could not be loaded')
  const bytes = new Uint8Array(await res.arrayBuffer())
  let binary = ''
  for (let i = 0; i < bytes.length; i += 0x8000) binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000))
  return btoa(binary)
}
const loadFonts = () => (fonts ??= Promise.all([toBase64(regularUrl), toBase64(boldUrl)]).catch((e) => { fonts = null; throw e }))

/** The uploaded company logo as a data URL; null when none is set or it is not a PNG or JPEG. */
async function companyLogo(): Promise<{ data: string; type: 'PNG' | 'JPEG' } | null> {
  const ref = getDb().settings.company.logo?.[0]
  if (!ref || !/^image\/(png|jpe?g)$/.test(ref.mime)) return null
  const stored = await getFile(ref.id)
  if (!stored) return null
  const data = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(String(reader.result))
    reader.onerror = () => reject(reader.error)
    reader.readAsDataURL(stored.blob)
  })
  return { data, type: ref.mime === 'image/png' ? 'PNG' : 'JPEG' }
}

export async function buildPdf(spec: DocumentSpec, fontData?: [string, string]) {
  const [{ jsPDF }, { default: autoTable }, [regular, bold]] = await Promise.all([import('jspdf'), import('jspdf-autotable'), fontData ? Promise.resolve(fontData) : loadFonts()])
  const landscape = spec.tables.some((t) => t.columns.length > 6)
  const doc = new jsPDF({ unit: 'mm', format: 'a4', orientation: landscape ? 'landscape' : 'portrait' })
  doc.addFileToVFS('n.ttf', regular)
  doc.addFont('n.ttf', 'Noto', 'normal')
  doc.addFileToVFS('nb.ttf', bold)
  doc.addFont('nb.ttf', 'Noto', 'bold')
  const W = doc.internal.pageSize.getWidth()
  const H = doc.internal.pageSize.getHeight()
  const c = getDb().settings.company

  // Letterhead: the company logo when one is uploaded, otherwise the BuildOne mark
  const logo = await companyLogo()
  if (logo) doc.addImage(logo.data, logo.type, 14, 10, 14, 14)
  else {
    doc.setFillColor(16, 42, 67).roundedRect(14, 10, 14, 14, 3, 3, 'F')
    doc.setFillColor(255, 255, 255).rect(17, 17, 2.5, 4.5, 'F').rect(20.5, 14, 3, 7.5, 'F')
    doc.setFillColor(249, 115, 22).rect(24.5, 17, 1.8, 4.5, 'F').rect(16.5, 21.5, 10, 0.8, 'F')
  }
  doc.setFont('Noto', 'bold').setFontSize(14).setTextColor(16, 42, 67).text(c.name, 32, 16)
  doc.setFont('Noto', 'normal').setFontSize(8).setTextColor(100).text(c.address, 32, 20.5)
  doc.text(`${c.phone}  ·  ${c.email}${c.gstin ? `  ·  GSTIN ${c.gstin}` : ''}`, 32, 24.5)
  doc.setDrawColor(249, 115, 22).setLineWidth(0.8).line(14, 28, W - 14, 28)

  doc.setFont('Noto', 'bold').setFontSize(13).setTextColor(16, 24, 40).text(spec.title, 14, 36)
  doc.setFont('Noto', 'normal').setFontSize(8).setTextColor(100).text(`Generated ${fmtDateTime(nowISO())}`, W - 14, 36, { align: 'right' })
  let y = 41
  if (spec.filters) { doc.text(`Filters: ${spec.filters}`, 14, y); y += 5 }
  if (spec.meta?.length) {
    autoTable(doc, { startY: y - 1, body: spec.meta, theme: 'plain', styles: { font: 'Noto', fontSize: 9, cellPadding: 0.8 }, columnStyles: { 0: { textColor: 110, cellWidth: 42 }, 1: { fontStyle: 'bold' } }, margin: { left: 14, right: 14 } })
    y = (doc as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable.finalY + 4
  }
  for (const table of spec.tables) {
    if (table.heading) {
      if (y > H - 40) { doc.addPage(); y = 18 }
      doc.setFont('Noto', 'bold').setFontSize(10.5).setTextColor(16, 42, 67).text(table.heading, 14, y + 3)
      y += 6
    }
    const numeric = table.columns.map((_, i) => table.rows.length > 0 && table.rows.every((r) => typeof r[i] === 'number' || r[i] === ''))
    autoTable(doc, {
      startY: y,
      head: [table.columns],
      body: table.rows.length ? table.rows.map((r) => r.map(money)) : [[{ content: 'No records', colSpan: table.columns.length }]],
      foot: table.totals ? [table.totals.map(money)] : undefined,
      showFoot: 'lastPage',
      margin: { left: 14, right: 14, top: 16, bottom: 18 },
      styles: { font: 'Noto', fontSize: 8.5, cellPadding: 2, lineColor: [228, 231, 236], lineWidth: 0.1, overflow: 'linebreak' },
      headStyles: { fillColor: [16, 42, 67], textColor: 255, fontStyle: 'bold' },
      footStyles: { fillColor: [240, 242, 245], textColor: [16, 24, 40], fontStyle: 'bold' },
      alternateRowStyles: { fillColor: [249, 250, 251] },
      didParseCell: (d) => { if (numeric[d.column.index]) d.cell.styles.halign = 'right' },
    })
    y = (doc as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable.finalY + 6
  }
  for (const n of spec.notes ?? []) {
    const lines = doc.setFont('Noto', 'normal').setFontSize(9).splitTextToSize(n, W - 28) as string[]
    if (y + lines.length * 4.4 > H - 20) { doc.addPage(); y = 18 }
    doc.setTextColor(60).text(lines, 14, y)
    y += lines.length * 4.4 + 3
  }
  if (spec.signature) {
    if (y > H - 45) { doc.addPage(); y = 18 }
    doc.setDrawColor(150).setLineWidth(0.2).line(W - 74, y + 20, W - 14, y + 20)
    doc.setFontSize(9).setTextColor(80).text(`Authorised signatory · ${c.name}`, W - 74, y + 25)
  }
  const pages = doc.getNumberOfPages()
  for (let p = 1; p <= pages; p++) {
    doc.setPage(p)
    if (spec.demo) {
      doc.saveGraphicsState()
      doc.setGState(doc.GState({ opacity: 0.08 }))
      doc.setFont('Noto', 'bold').setFontSize(80).setTextColor(16, 42, 67).text('DEMO', W / 2, H / 2, { align: 'center', angle: 35 })
      doc.restoreGraphicsState()
    }
    doc.setFont('Noto', 'normal').setFontSize(7.5).setTextColor(130)
    doc.text(c.invoiceFooter, 14, H - 8)
    doc.text(`Page ${p} of ${pages}`, W - 14, H - 8, { align: 'right' })
  }
  return doc
}

const esc = (v: unknown) => String(v ?? '').replace(/[&<>"]/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[ch]!)

/** Browser print layout. Used for printing, and for Tamil text which the PDF engine cannot shape. */
export function printDocument(spec: DocumentSpec) {
  const c = getDb().settings.company
  const frame = document.createElement('iframe')
  frame.title = 'Print preview'
  frame.style.cssText = 'position:fixed;right:0;bottom:0;width:0;height:0;border:0'
  document.body.appendChild(frame)
  const table = (t: TableData) => `${t.heading ? `<h3>${esc(t.heading)}</h3>` : ''}<table><thead><tr>${t.columns.map((x) => `<th>${esc(x)}</th>`).join('')}</tr></thead><tbody>${t.rows.map((r) => `<tr>${r.map((x) => `<td class="${typeof x === 'number' ? 'n' : ''}">${esc(money(x))}</td>`).join('')}</tr>`).join('')}${t.totals ? `<tr class="t">${t.totals.map((x) => `<td class="${typeof x === 'number' ? 'n' : ''}">${esc(money(x))}</td>`).join('')}</tr>` : ''}</tbody></table>`
  const html = `<!doctype html><html><head><meta charset="utf-8"><title>${esc(spec.title)}</title><style>
@page{size:A4;margin:14mm}body{font:12px 'Noto Sans Tamil',Inter,'Nirmala UI',sans-serif;color:#101828;margin:0}
header{border-bottom:2px solid #f97316;padding-bottom:8px;margin-bottom:10px}h1{font-size:17px;margin:0;color:#102a43}h2{font-size:15px;margin:10px 0 4px}h3{font-size:13px;margin:12px 0 4px}
small{color:#667085}table{width:100%;border-collapse:collapse}th,td{border:1px solid #e4e7ec;padding:4px 6px;text-align:left;vertical-align:top}th{background:#102a43;color:#fff;-webkit-print-color-adjust:exact;print-color-adjust:exact}
td.n{text-align:right}tr.t td{font-weight:700}thead{display:table-header-group}tr{break-inside:avoid}.sig{margin-top:44px;text-align:right}.wm{position:fixed;top:40%;left:20%;font-size:120px;color:rgba(16,42,67,.07);transform:rotate(-30deg)}footer{margin-top:14px;color:#667085;font-size:10px}
</style></head><body>${spec.demo ? '<div class="wm">DEMO</div>' : ''}<header><h1>${esc(c.name)}</h1><small>${esc(c.address)} · ${esc(c.phone)} · ${esc(c.email)}</small></header>
<h2>${esc(spec.title)}</h2><small>Generated ${esc(fmtDateTime(nowISO()))}${spec.filters ? ` · ${esc(spec.filters)}` : ''}</small>
${spec.meta ? `<table style="margin:8px 0">${spec.meta.map(([k, v]) => `<tr><td style="width:30%">${esc(k)}</td><td><b>${esc(v)}</b></td></tr>`).join('')}</table>` : ''}
${spec.tables.map(table).join('')}${(spec.notes ?? []).map((n) => `<p>${esc(n).replace(/\n/g, '<br>')}</p>`).join('')}
${spec.signature ? `<div class="sig">______________________<br>Authorised signatory</div>` : ''}<footer>${esc(c.invoiceFooter)}</footer></body></html>`
  const win = frame.contentWindow!
  win.document.open()
  win.document.write(html)
  win.document.close()
  setTimeout(() => {
    win.focus()
    win.print()
    setTimeout(() => frame.remove(), 60_000)
  }, 250)
}

export async function downloadPdf(spec: DocumentSpec): Promise<'pdf' | 'print'> {
  if (hasTamil(spec)) {
    printDocument(spec)
    return 'print'
  }
  const doc = await buildPdf(spec)
  doc.save(`${fileSlug(spec.filename)}.pdf`)
  return 'pdf'
}

export function toCsv(t: TableData): string {
  const q = (v: Cell) => {
    let s = String(v ?? '')
    // Stop spreadsheet programs from treating stored text as a formula.
    if (typeof v === 'string' && /^[=+\-@]/.test(s)) s = `'${s}`
    return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s
  }
  return [t.columns, ...t.rows, ...(t.totals ? [t.totals] : [])].map((r) => r.map(q).join(',')).join('\r\n')
}
export function downloadCsv(spec: DocumentSpec) {
  const body = spec.tables.map(toCsv).join('\r\n\r\n')
  downloadBlob(new Blob(['\ufeff', body], { type: 'text/csv;charset=utf-8' }), `${fileSlug(spec.filename)}.csv`)
}

export async function downloadXlsx(spec: DocumentSpec) {
  const { default: writeXlsxFile } = await import('write-excel-file/browser')
  const cell = (v: Cell, extra: object = {}) =>
    typeof v === 'number' ? { value: v, type: Number, format: '#,##0.##', ...extra } : { value: String(v ?? ''), type: String, ...extra }
  const sheets = spec.tables.map((t, i) => ({
    sheet: (t.heading ?? spec.title).replace(/[\\/?*:[\]]/g, ' ').slice(0, 28) + (spec.tables.length > 1 ? ` ${i + 1}` : ''),
    data: [
      t.columns.map((x) => cell(x, { fontWeight: 'bold', backgroundColor: '#102A43', textColor: '#FFFFFF' })),
      ...t.rows.map((r) => r.map((v) => cell(v))),
      ...(t.totals ? [t.totals.map((v) => cell(v, { fontWeight: 'bold' }))] : []),
    ],
    columns: t.columns.map((col, k) => ({ width: Math.min(48, Math.max(col.length, ...t.rows.map((r) => String(r[k] ?? '').length)) + 3) })),
    stickyRowsCount: 1,
  }))
  await writeXlsxFile(sheets).toFile(`${fileSlug(spec.filename)}.xlsx`)
}

export async function shareDocument(spec: DocumentSpec): Promise<string | null> {
  const doc = await buildPdf(spec)
  const file = new File([doc.output('blob')], `${fileSlug(spec.filename)}-${today()}.pdf`, { type: 'application/pdf' })
  if (!navigator.canShare?.({ files: [file] })) return 'Sharing files is not supported by this browser. Download the PDF instead.'
  try {
    await navigator.share({ files: [file], title: spec.title })
  } catch (error) {
    if ((error as Error).name !== 'AbortError') throw error
  }
  return null
}
