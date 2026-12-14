/**
 * Generic pass over every module: open each "add" button, fill the required fields and save;
 * then open the first record and try each of its actions. Catches dead buttons and crashing forms.
 */
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64')
const HANDOFF = ['Call', 'WhatsApp']
const PEOPLE = { engineer: 'Aravind Kumar', employee: 'Prakash S', customer: 'Karthikeyan R' }

const ADD = [
  ['engineer', 'customers', 'Add Customer'], ['engineer', 'employees', 'Add Employee'], ['engineer', 'tasks', 'Assign Task'], ['engineer', 'daily-reports', 'Daily Update'],
  ['engineer', 'gallery', /Upload/], ['engineer', 'documents', /Upload/], ['engineer', 'inspections', /New inspection/], ['engineer', 'safety', /Safety|Report|Record|Add/],
  ['engineer', 'handover', /Prepare handover/], ['engineer', 'leaves', /leave/i], ['engineer', 'subcontractors', 'Add Subcontractor'], ['engineer', 'material-requests', 'Request Materials'],
  ['engineer', 'inventory', /Stock Movement|Record movement/i], ['engineer', 'suppliers', /Add supplier/i], ['engineer', 'equipment', 'Add Equipment'], ['engineer', 'payments', 'Request Payment'],
  ['engineer', 'expenses', 'Add Expense'], ['engineer', 'accounts', /Cash entry|Add entry|Petty/i], ['engineer', 'change-orders', 'New change order'], ['engineer', 'leads', 'Add Lead'],
  ['engineer', 'approvals', /New approval/], ['engineer', 'boq', /New BOQ/], ['engineer', 'calendar', /Add Event/], ['engineer', 'messages', /New message|New conversation/i],
  ['engineer', 'complaints', 'Raise complaint'], ['engineer', 'site-visits', /Visit/], ['engineer', 'maintenance', /service|ticket/i],
  ['employee', 'expenses', 'Submit Expense'], ['employee', 'leave', /Apply leave/], ['employee', 'salary', /Advance Request/], ['employee', 'safety', /Safety|Report|Add/],
  ['customer', 'visits', /Book Site Visit|Visit/], ['customer', 'family', /Add family member/], ['customer', 'warranty', /Request service/],
]

const RECORDS = {
  engineer: ['tasks', 'daily-reports', 'inspections', 'safety', 'customers', 'leaves', 'subcontractors', 'material-requests', 'inventory', 'suppliers', 'purchase-orders', 'equipment', 'payments', 'expenses', 'quotations', 'boq', 'change-orders', 'leads', 'approvals', 'documents', 'complaints', 'site-visits', 'maintenance', 'payroll'],
  employee: ['tasks', 'updates', 'expenses', 'leave', 'salary', 'issues', 'materials'],
  customer: ['approvals', 'changes', 'complaints', 'visits', 'documents', 'warranty'],
}

async function fill(page, dialog, counter) {
  // Several passes, because choosing one value can reveal further required fields.
  for (let pass = 0; pass < 2; pass++) {
    const groups = dialog.locator('form div.min-w-0:has(> label)')
    for (let i = 0; i < (await groups.count()); i++) {
      const group = groups.nth(i)
      const label = group.locator(':scope > label')
      const text = await label.innerText()
      // Amounts and option lists are optional on screen but needed for a meaningful record.
      if (!text.includes('*') && !/^(Amount|Options)/.test(text)) continue
      const combo = group.locator('button[aria-haspopup="listbox"]')
      if (await combo.count()) {
        if (!/^Select/.test((await combo.first().innerText()).trim())) continue
        await combo.first().click()
        await group.getByRole('option').first().getByRole('button').click()
        continue
      }
      const select = group.locator('select')
      if (await select.count()) {
        if (!(await select.first().inputValue())) await select.first().selectOption({ index: 1 })
        continue
      }
      const file = group.locator('input[type=file]')
      if (await file.count()) {
        if (!(await group.getByText(/sample\.txt/).count())) {
          const media = (await file.first().getAttribute('accept'))?.includes('image')
          await file.first().setInputFiles(media ? { name: 'sample.txt.png', mimeType: 'image/png', buffer: PNG } : { name: 'sample.txt', mimeType: 'text/plain', buffer: Buffer.from('sample') })
          await page.waitForTimeout(200)
        }
        continue
      }
      const input = group.locator('input:not([type=checkbox]), textarea').first()
      if (!(await input.count()) || (await input.inputValue())) continue
      const type = await input.getAttribute('type')
      const tag = await input.evaluate((el) => el.tagName)
      if (tag === 'TEXTAREA' && text.startsWith('Options')) { await input.fill('Option A | 0\nOption B | 500'); continue }
      const value = { number: text.startsWith('Amount') ? '500' : '5', date: '2026-12-21', time: '10:00', tel: `98765${String(10000 + counter)}`, email: `t${counter}@example.com`, password: 'demo123' }[type] ?? `Form check ${counter}`
      await input.fill(value)
    }
  }
}

export async function forms({ open, signIn, visit, report }) {
  const page = await open({ width: 1366, height: 900 })
  page.setDefaultTimeout(5000)
  let who = ''
  const as = async (role) => {
    if (who === role) return
    if (who) await page.evaluate(() => { localStorage.removeItem('buildone.session'); sessionStorage.removeItem('buildone.session') })
    await signIn(page, PEOPLE[role])
    who = role
  }
  const closeAll = async () => {
    for (let i = 0; i < 6 && (await page.getByRole('dialog').count()); i++) {
      await page.keyboard.press('Escape')
      await page.waitForTimeout(120)
      const discard = page.getByRole('button', { name: 'Discard', exact: true })
      if (await discard.count()) await discard.click()
      await page.waitForTimeout(80)
    }
  }
  const path = (role, route) => `/${role}/${route}`

  let added = 0
  const addIssues = []
  let n = 0
  for (const [role, route, name] of ADD) {
    n++
    try {
      await as(role)
      await visit(page, path(role, route))
      const trigger = page.locator('main').getByRole('button', { name }).first()
      if (!(await trigger.count())) { addIssues.push(`${role}/${route}: no button matching ${name}`); continue }
      await trigger.click()
      const dialog = page.getByRole('dialog').last()
      await dialog.waitFor()
      if (!(await dialog.locator('form[id^="form-"]').count())) { added++; await closeAll(); continue } // a custom screen opened
      const handle = await dialog.elementHandle()
      await fill(page, dialog, n)
      await dialog.locator('button[type=submit]').click()
      try {
        await handle.waitForElementState('hidden', { timeout: 3000 })
        added++
      } catch {
        const why = await page.locator('[role=alert], [data-sonner-toast]').allInnerTexts()
        addIssues.push(`${role}/${route}: form stayed open: ${why.join(' / ').slice(0, 160)}`)
      }
      await closeAll()
    } catch (error) {
      addIssues.push(`${role}/${route}: ${error.message.split('\n')[0]}`)
      await closeAll()
    }
  }
  report(`add forms (${added}/${ADD.length} saved or opened)`, addIssues.length === 0, addIssues.length ? `\n      ${addIssues.join('\n      ')}` : '')

  let tried = 0
  const actionIssues = []
  const withoutActions = []
  const ROWS = 'main table tbody tr td:first-child button, main ul > li.card > button'
  const shown = (locator) => locator.waitFor({ timeout: 2000 }).then(() => true, () => false)
  /** Opens the n-th record of the current list; false when there is no such record or it has no panel. */
  const openRecord = async (n) => {
    const row = page.locator(ROWS).filter({ visible: true }).nth(n)
    if (!(await shown(row))) return false
    await row.click()
    return shown(page.getByRole('dialog').last())
  }
  for (const [role, routes] of Object.entries(RECORDS)) {
    for (const route of routes) {
      const done = new Set()
      try {
        await as(role)
        await visit(page, path(role, route))
        const url = page.url()
        // Several records, because each status offers different actions.
        for (let n = 0; n < 4; n++) {
          await closeAll()
          await visit(page, path(role, route))
          if (!(await openRecord(n))) {
            break
          }
          const footer = page.getByRole('dialog').last().locator(':scope > div.border-t button')
          const labels = (await footer.allInnerTexts()).map((x) => x.trim()).filter((x) => x && !done.has(x) && !HANDOFF.includes(x))
          for (const label of labels) {
            await closeAll()
            await page.goto(url)
            if (!(await openRecord(n))) break
            const button = page.getByRole('dialog').last().getByRole('button', { name: label, exact: true }).first()
            if (!(await shown(button))) continue // an earlier action changed this record
            await button.click()
            await page.waitForTimeout(250)
            done.add(label)
            tried++
            if (process.env.E2E_VERBOSE) console.log(`      ${role}/${route}: ${label}`)
            if (await page.getByText('Something went wrong').count()) actionIssues.push(`${role}/${route}: "${label}" crashed`)
          }
        }
        await closeAll()
      } catch (error) {
        actionIssues.push(`${role}/${route}: ${error.message.split('\n')[0]}`)
        await closeAll()
      }
      if (!done.size) withoutActions.push(`${role}/${route}`)
    }
  }
  report(`record actions clicked (${tried})`, actionIssues.length === 0, actionIssues.length ? `\n      ${actionIssues.join('\n      ')}` : '')
  console.log(`      no action button found on: ${withoutActions.join(', ') || 'none'}`)
  await page.context().close()
}
