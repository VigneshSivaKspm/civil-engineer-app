/** Click-through checks of the cross-role workflows, exports and preferences, using only the UI. */
import { statSync } from 'node:fs'

const VILLA = 'Karthikeyan Residential Villa'
const PEOPLE = { eng: 'Aravind Kumar', emp: 'Prakash S', cus: 'Karthikeyan R' }

export async function flows({ open, signIn, visit, report, BASE }) {
  const page = await open({ width: 1366, height: 768 })
  page.setDefaultTimeout(8000)

  const dialog = () => page.getByRole('dialog').last()
  const button = (name, scope = page) => scope.getByRole('button', { name, exact: true })
  const field = (label) => dialog().getByLabel(new RegExp(`^${label.replace(/[()₹?.]/g, '\\$&')}`)).first()
  const choose = async (label, option) => {
    const el = field(label)
    if ((await el.evaluate((n) => n.tagName)) === 'SELECT') {
      const value = await el.locator('option', { hasText: option }).first().getAttribute('value')
      await el.selectOption(value)
    } else {
      await el.click()
      await dialog().getByRole('option').filter({ hasText: option }).first().getByRole('button').click()
    }
  }
  const submit = async (label) => {
    const form = await dialog().elementHandle()
    await button(label, dialog()).click()
    await form.waitForElementState('hidden')
  }
  const as = async (who) => {
    await page.evaluate(() => {
      localStorage.removeItem('buildone.session')
      sessionStorage.removeItem('buildone.session')
    })
    await signIn(page, PEOPLE[who])
  }
  const record = async (text) => {
    await page.locator('main button:visible').filter({ hasText: text }).first().click()
    await page.getByRole('dialog').waitFor()
  }
  const act = async (label) => button(label, dialog()).click()
  const closeDrawer = async () => {
    while (await page.getByRole('dialog').count()) {
      await page.keyboard.press('Escape')
      await page.waitForTimeout(120)
    }
  }
  const db = () => page.evaluate(() => JSON.parse(localStorage.getItem('buildone.db')).state.db)
  const check = (ok, message) => {
    if (!ok) throw new Error(message)
  }
  const download = async (go) => {
    const [file] = await Promise.all([page.waitForEvent('download', { timeout: 20000 }), go()])
    const size = statSync(await file.path()).size
    check(size > 200, `${file.suggestedFilename()} is only ${size} bytes`)
    return `${file.suggestedFilename()} (${size} bytes)`
  }
  const step = async (name, run) => {
    try {
      const detail = await run()
      report(name, true, detail ?? '')
    } catch (error) {
      report(name, false, error.message.split('\n').slice(0, 3).join(' '))
      await page.screenshot({ path: `e2e/screenshots/fail-${name.replace(/\W+/g, '-')}.png` })
      await closeDrawer()
    }
  }

  await page.goto(`${BASE}/login`)

  await step('payment: request → customer demo payment → verify → receipt', async () => {
    await as('eng')
    await visit(page, '/engineer/payments')
    await button('Request Payment', page.locator('main')).click()
    await choose('Building', VILLA)
    await field('Purpose').fill('Browser test instalment')
    await field('Amount').fill('12345')
    await submit('Request Payment')

    await as('cus')
    await visit(page, '/customer/payments')
    await page.locator('main li').filter({ hasText: 'Browser test instalment' }).getByRole('button', { name: 'Pay (demo)' }).click()
    await submit('Submit payment')
    await page.locator('main li').filter({ hasText: 'Browser test instalment' }).getByText('Under Verification').waitFor()

    await as('eng')
    await visit(page, '/engineer/payments?view=transactions')
    await record('₹12,345')
    await act('Verify and confirm')
    await button('Confirm payment', dialog()).click()
    await closeDrawer()

    await as('cus')
    await visit(page, '/customer/payments')
    const row = page.locator('main li').filter({ hasText: '₹12,345' }).filter({ hasText: 'Confirmed' })
    return download(() => row.getByRole('button', { name: 'Receipt' }).click())
  })

  await step('task: assign → employee submits → engineer approves', async () => {
    await as('eng')
    await visit(page, '/engineer/tasks')
    await button('Assign Task', page.locator('main')).click()
    await field('Title').fill('Browser test curing')
    await choose('Building', VILLA)
    await choose('Assigned employee', 'Prakash S')
    await submit('Assign Task')

    await as('emp')
    await visit(page, '/employee/tasks')
    await page.getByRole('searchbox').fill('Browser test curing')
    await record('Browser test curing')
    await act('Start')
    await act('Submit for review')
    await field('Work details').fill('Cured twice today')
    await submit('Submit')
    await closeDrawer()

    await as('eng')
    await visit(page, '/engineer/tasks')
    await page.getByRole('searchbox').fill('Browser test curing')
    await record('Browser test curing')
    await act('Approve')
    await closeDrawer()
    const t = (await db()).tasks.find((x) => x.title === 'Browser test curing')
    check(t.status === 'Completed', `task is ${t.status}`)
  })

  await step('change order: customer asks → quote ₹75,000 → approve once', async () => {
    const revisedShown = async () => {
      await as('cus')
      await visit(page, '/customer')
      const text = await page.locator('dt', { hasText: 'Approved additional work' }).locator('xpath=following-sibling::dd').innerText()
      return Number(text.replace(/[^\d]/g, ''))
    }
    const before = await revisedShown()
    await visit(page, '/customer/changes')
    await button('Request Changes', page.locator('main')).click()
    if (await dialog().getByLabel(/^Building/).count()) await choose('Building', VILLA)
    await field('Description of the additional work').fill('Browser test balcony')
    await submit('Submit')

    await as('eng')
    await visit(page, '/engineer/change-orders')
    await record('Browser test balcony')
    await act('Prepare quotation')
    await field('Additional material cost').fill('50000')
    await field('Additional labour cost').fill('25000')
    await submit('Share quotation')
    await closeDrawer()

    await as('cus')
    await visit(page, '/customer/changes')
    await record('Browser test balcony')
    await act('Approve cost')
    await submit('Approve')
    check((await button('Approve cost', dialog()).count()) === 0, 'approval can be repeated')
    await closeDrawer()
    const after = await revisedShown()
    check(after - before === 75000, `additional work moved by ${after - before}`)
  })

  await step('materials: request → approve → purchase order → receive → cost once', async () => {
    await as('emp')
    await visit(page, '/employee/materials')
    await button('Request Materials', page.locator('main')).click()
    await choose('Building', VILLA)
    await choose('Material', 'Cement')
    await field('Quantity').fill('37')
    await field('Purpose').fill('Browser test slab')
    await submit('Submit')

    await as('eng')
    await visit(page, '/engineer/material-requests')
    await record('37 ')
    await act('Approve')
    await submit('Approve')
    await act('Convert to purchase order')
    await field('Supplier').click()
    const first = dialog().getByRole('option').first()
    if (await first.count()) await first.getByRole('button').click()
    else await field('Supplier').selectOption({ index: 1 })
    await submit('Create order')
    await closeDrawer()

    const requested = (await db()).materialRequests.find((r) => r.purpose === 'Browser test slab')
    const po = (await db()).purchaseOrders.find((p) => p.id === requested.poId)
    await visit(page, '/engineer/purchase-orders')
    await record(po.number)
    await act('Receive goods')
    await submit('Confirm receipt')
    check((await button('Receive goods', dialog()).count()) === 0, 'goods can be received twice')
    const pdf = await download(() => act('PDF'))
    await closeDrawer()
    const data = await db()
    const receipts = data.goodsReceipts.filter((g) => g.poId === po.id)
    check(receipts.length === 1, `${receipts.length} goods receipts`)
    check(data.expenses.filter((e) => e.refId === receipts[0].id).length === 1, 'purchase cost not recorded exactly once')
    return pdf
  })

  await step('daily update: employee submits → approve → publish → customer sees it', async () => {
    await as('emp')
    await visit(page, '/employee/updates')
    await button('Daily Update', page.locator('main')).click()
    await choose('Building', VILLA)
    await field('Work completed').fill('Browser test plastering of the east wall')
    await submit('Submit')

    await as('eng')
    await visit(page, '/engineer/daily-reports')
    await page.getByRole('searchbox').fill('Browser test plastering')
    await record(VILLA)
    await act('Approve')
    await submit('Approve')
    await act('Publish to customer')
    await submit('Publish')
    await closeDrawer()

    await as('cus')
    await visit(page, '/customer/updates')
    await page.getByText('Browser test plastering of the east wall').first().waitFor()
  })

  await step('attendance → payroll → salary payment → payslip', async () => {
    await as('emp')
    await visit(page, '/employee')
    await button('Check In', page.locator('main')).click()
    await button('Check Out', page.locator('main')).click()

    await as('eng')
    await visit(page, '/engineer/attendance')
    await button(/^Approve all pending/, page.locator('main')).click()
    await visit(page, '/engineer/payroll')
    await page.getByRole('searchbox').fill('Prakash S')
    await record('Prakash S')
    await act('Calculate')
    await submit('Calculate and save')
    await act('Approve')
    await act('Pay salary')
    await submit('Save')
    await closeDrawer()

    await as('emp')
    await visit(page, '/employee/salary')
    return download(() => page.locator('main').getByRole('button', { name: /Payslip|PDF/ }).first().click())
  })

  await step('complaint: raise → assign → repair → verify → customer closes', async () => {
    await as('cus')
    await visit(page, '/customer/complaints')
    await button('Raise complaint', page.locator('main')).click()
    if (await dialog().getByLabel(/^Building/).count()) await choose('Building', VILLA)
    await field('Title').fill('Browser test leaking tap')
    await field('Room or area').fill('Kitchen')
    await field('Description').fill('Drips at night')
    await submit('Submit')

    await as('eng')
    await visit(page, '/engineer/complaints')
    await record('Browser test leaking tap')
    await act('Assign')
    await choose('Assigned employee', 'Prakash S')
    await submit('Save')
    await closeDrawer()

    await as('emp')
    await visit(page, '/employee/issues')
    await record('Browser test leaking tap')
    await act('Start work')
    await act('Mark work done')
    await field('Comments').fill('Washer replaced')
    await submit('Submit')
    await closeDrawer()

    await as('eng')
    await visit(page, '/engineer/complaints')
    await record('Browser test leaking tap')
    await act('Verify')
    await button('Confirm', dialog()).click()
    await closeDrawer()

    await as('cus')
    await visit(page, '/customer/complaints')
    await record('Browser test leaking tap')
    await act('Confirm resolved')
    await button('Confirm', dialog()).click()
    await closeDrawer()
    const c = (await db()).complaints.find((x) => x.title === 'Browser test leaking tap')
    check(c.status === 'Closed', `complaint is ${c.status}`)
  })

  await step('reports download as PDF, Excel and CSV', async () => {
    await as('eng')
    await visit(page, '/engineer/reports')
    const files = []
    for (const format of ['PDF', 'Excel (XLSX)', 'CSV']) {
      files.push(
        await download(async () => {
          await page.locator('main').getByRole('button', { name: 'Export' }).click()
          await button(format, dialog()).click()
        }),
      )
    }
    return files.join(', ')
  })

  await step('dark theme and Tamil apply at once and survive a reload', async () => {
    await visit(page, '/engineer/settings')
    await page.getByRole('tab', { name: 'Application' }).click()
    await page.getByRole('tab', { name: 'Dark' }).click()
    await page.getByRole('tab', { name: 'தமிழ்' }).click()
    await page.reload()
    await page.locator('main h1').first().waitFor()
    const state = await page.evaluate(() => ({ dark: document.documentElement.classList.contains('dark'), lang: document.documentElement.lang }))
    check(state.dark && state.lang === 'ta', JSON.stringify(state))
    await page.setViewportSize({ width: 360, height: 800 })
    for (const path of ['/engineer', '/engineer/buildings/prj-1', '/engineer/payments', '/engineer/settings', '/engineer/more']) {
      await visit(page, path)
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)
      check(overflow <= 1, `${path} in Tamil scrolls sideways by ${overflow}px`)
    }
    await page.screenshot({ path: 'e2e/screenshots/tamil-dark-360.png' })
    await visit(page, '/engineer')
    await page.screenshot({ path: 'e2e/screenshots/tamil-dark-home-360.png' })
    await page.evaluate(() => localStorage.removeItem('buildone.ui'))
    await page.setViewportSize({ width: 1366, height: 768 })
  })

  await step('backup exports, a broken import is refused and data stays', async () => {
    await visit(page, '/engineer/settings')
    await page.getByRole('tab', { name: 'Demo Data' }).click()
    const before = (await db()).projects.length
    const name = await download(() => page.locator('main').getByRole('button', { name: 'Export records (JSON)' }).first().click())
    await page.locator('main input[type="file"]').setInputFiles({ name: 'broken.json', mimeType: 'application/json', buffer: Buffer.from('{"app":"Other"}') })
    await page.getByText(/not a usable BuildOne backup/).first().waitFor()
    check((await db()).projects.length === before, 'data changed after a refused import')
    return name
  })

  await step('two tabs: a change in one appears in the other without reloading', async () => {
    await as('eng')
    await visit(page, '/engineer/customers')
    const other = await page.context().newPage()
    await other.goto(`${BASE}/engineer/customers`)
    await other.locator('main h1').first().waitFor()
    await button('Add Customer', page.locator('main')).click()
    await field('Full name').fill('Aaa Tab Sync Check')
    await field('Mobile number').fill('9000011111')
    await field('Address').fill('1 Test Street')
    await field('City').fill('Salem')
    await field('District').fill('Salem')
    await submit('Save')
    await other.getByRole('searchbox').fill('Aaa Tab Sync Check')
    await other.locator('main').getByText('Aaa Tab Sync Check').first().waitFor()
    await other.close()
  })

  await step('family preview hides payments when that permission is off', async () => {
    await as('cus')
    await visit(page, '/customer/family')
    await button('Edit', page.locator('main')).first().click()
    await dialog().getByLabel('Can see payment information').uncheck()
    await submit('Save')
    await button('Preview', page.locator('main')).first().click()
    await page.getByText('Previewing as').waitFor()
    check((await page.getByRole('region', { name: 'Financial summary' }).count()) === 0, 'money summary is still visible')
    // Move inside the app: a preview deliberately ends on reload.
    await page.getByRole('navigation', { name: 'Main' }).getByRole('link', { name: 'Payments' }).click()
    await page.getByText('Payments are hidden').waitFor()
    await button('Exit preview').click()
  })

  await step('new building: five-step wizard creates stages and milestones', async () => {
    await as('eng')
    await visit(page, '/engineer/buildings/new')
    const main = page.locator('main')
    const label = (text) => main.getByLabel(new RegExp(`^${text}`)).first()
    const next = () => button('Next', main).click()
    const combo = async (text) => {
      await label(text).click()
      await main.getByRole('option').first().getByRole('button').click()
    }
    await label('Building name').fill('Browser test house')
    await combo('Customer')
    await next()
    await label('Site address').fill('12 Test Street')
    await label('City').fill('Salem')
    await label('District').fill('Salem')
    await label('Land area').fill('2400')
    await label('Built-up area').fill('1200')
    await next()
    await label('Contract value').fill('2400000')
    await next()
    await combo('Site supervisor')
    await next()
    await button('Save building', main).click()
    await page.waitForURL(/\/engineer\/buildings\/(?!new)/)
    const data = await db()
    const p = data.projects.find((x) => x.name === 'Browser test house')
    const stages = data.stages.filter((x) => x.projectId === p.id)
    check(p.contractValue === 2400000, `contract ${p.contractValue}`)
    check(stages.length === 34 && stages.reduce((a, x) => a + x.weight, 0) === 100, `${stages.length} stages`)
    check(data.milestones.filter((x) => x.projectId === p.id).length === 8, 'milestones missing')
  })

  await step('quotation: create → PDF → sent → approved → becomes a project once', async () => {
    await visit(page, '/engineer/quotations/new')
    const main = page.locator('main')
    await main.getByRole('button', { name: 'Customer', exact: true }).click()
    await main.getByRole('option').first().getByRole('button').click()
    await main.getByLabel('Project name').fill('Browser test quotation')
    await button('Save quotation', main).click()
    await page.waitForURL(/\/engineer\/quotations\/(?!new)/)
    const pdf = await download(() => button('PDF', main).click())
    await button('Mark sent', main).click()
    await button('Customer approved', main).click()
    await button('Convert to project', main).click()
    await button('Confirm', dialog()).click()
    await page.waitForURL(/\/engineer\/buildings\//)
    const data = await db()
    const quote = data.quotations.find((x) => x.projectName === 'Browser test quotation')
    check(quote.status === 'Converted' && !!quote.projectId, `quotation is ${quote.status}`)
    check(data.projects.filter((x) => x.name === 'Browser test quotation').length === 1, 'converted more than once')
    return pdf
  })

  await step('keyboard: Ctrl+K opens search and Enter goes to the result', async () => {
    await as('eng')
    await page.keyboard.press('Control+k')
    await dialog().getByRole('textbox').fill('Payroll')
    await page.keyboard.press('Enter')
    await page.waitForURL(/\/engineer\/payroll/)
  })

  await page.context().close()
}
