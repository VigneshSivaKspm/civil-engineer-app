import { describe, expect, it } from 'vitest'
import { createTask, moveComplaint, publishReport, raiseComplaint, reviewReport, reviewTask, saveReport, startTask, submitTask } from '@/store/actions'
import { DB_KEY, getDb, useDb } from '@/store/db'
import { useSession } from '@/store/session'
import { canAccessProject, customerView, hasPermission, visibleProjects } from '@/services/permissions'
import { createBackup, parseBackup } from '@/services/backup'
import { as, newProject } from './helpers'

const user = (id: string) => getDb().users.find((u) => u.id === id)!

describe('access rules', () => {
  it('shows each role only its own projects', () => {
    const other = newProject(100_000, 'cus-2')
    const all = getDb().projects.filter((p) => !p.archived)
    expect(visibleProjects(getDb(), user('user-eng'))).toHaveLength(all.length)
    const mine = visibleProjects(getDb(), user('user-cus'))
    expect(mine.length).toBeGreaterThan(0)
    expect(mine.every((p) => p.customerId === 'cus-1')).toBe(true)
    expect(canAccessProject(getDb(), user('user-cus'), other.id)).toBe(false)
    expect(canAccessProject(getDb(), user('user-emp'), other.id)).toBe(false)
    expect(visibleProjects(getDb(), user('user-emp')).length).toBeLessThan(all.length)
  })

  it('keeps unpublished and private records out of the customer view', () => {
    const view = customerView(getDb(), 'cus-1')
    const ids = new Set(view.projects.map((p) => p.id))
    expect(view.reports.every((r) => r.status === 'Published' && ids.has(r.projectId))).toBe(true)
    expect(view.gallery.every((g) => g.customerVisible)).toBe(true)
    expect(view.documents.every((d) => d.customerVisible)).toBe(true)
    expect(view.requests.every((r) => r.customerId === 'cus-1' && r.state !== 'Draft')).toBe(true)
    expect(view.payments.every((p) => p.customerId === 'cus-1')).toBe(true)
    expect(view.tasks.every((t) => t.customerVisible)).toBe(true)
    expect(Object.keys(view)).not.toContain('expenses')
    expect(Object.keys(view)).not.toContain('payrolls')
  })

  it('applies employee permission presets and denies customers', () => {
    const emp = user('user-emp')
    const presets = getDb().settings.presets
    const name = getDb().employees.find((e) => e.id === 'emp-1')!.permissionPreset
    useDb.getState().setSettings({ presets: { ...presets, [name]: [] } })
    expect(hasPermission(getDb(), emp, 'recordExpenses' as never)).toBe(false)
    useDb.getState().setSettings({ presets })
    expect(presets[name].length).toBeGreaterThan(0)
    expect(hasPermission(getDb(), emp, presets[name][0] as never)).toBe(true)
    expect(hasPermission(getDb(), user('user-cus'), presets[name][0] as never)).toBe(false)
    expect(hasPermission(getDb(), user('user-eng'), presets[name][0] as never)).toBe(true)
  })

  it('accepts only the demo credentials', () => {
    useSession.getState().logout()
    expect(useSession.getState().login('engineer@demo.com', 'wrong', true)).toBeNull()
    expect(useSession.getState().login('ENGINEER@demo.com ', 'demo123', true)?.role).toBe('engineer')
    expect(useSession.getState().login('9842710003', 'demo123', false)?.role).toBe('customer')
  })
})

describe('cross-role workflows', () => {
  it('task: assign → start → submit → approve → visible to the owner', () => {
    const p = newProject()
    const t = createTask({ projectId: p.id, title: 'Cure the slab', description: '', assigneeId: 'emp-1', teamIds: [], startDate: '2026-03-01', dueDate: '2026-03-05', priority: 'High', checklist: [], attachments: [], customerVisible: true } as never)
    expect(getDb().notifications.some((n) => n.userId === 'emp-1' && n.title === 'Task assigned')).toBe(true)
    as('emp')
    startTask(t.id)
    submitTask(t.id, 'Done twice a day')
    as('eng')
    reviewTask(t.id, true)
    expect(getDb().tasks.find((x) => x.id === t.id)!.status).toBe('Completed')
    expect(customerView(getDb(), 'cus-1').tasks.some((x) => x.id === t.id)).toBe(true)
    expect(getDb().notifications.some((n) => n.userId === 'cus-1' && n.body.includes('Cure the slab'))).toBe(true)
  })

  it('daily report: submit → approve → publish updates the owner’s progress', () => {
    const p = newProject()
    const stage = getDb().stages.find((s) => s.projectId === p.id && s.order === 1)!
    useDb.getState().update('stages', stage.id, { completion: 60, status: 'In Progress' })
    as('emp')
    const r = saveReport({ projectId: p.id, date: '2026-03-02', authorId: 'emp-1', stageId: stage.id, weather: 'Sunny', workDone: 'Levels marked', ongoing: '', pending: '', tomorrow: '', labourCount: 4, photos: [], status: 'Submitted', hideInternal: false } as never)
    expect(customerView(getDb(), 'cus-1').reports.some((x) => x.id === r.id)).toBe(false)
    as('eng')
    expect(publishReport(r.id, true)).not.toBeNull()
    reviewReport(r.id, true, 'Good')
    expect(publishReport(r.id, true)).toBeNull()
    expect(customerView(getDb(), 'cus-1').reports.some((x) => x.id === r.id)).toBe(true)
    expect(getDb().stages.find((s) => s.id === stage.id)!.publishedCompletion).toBe(60)
  })

  it('complaint: raise → assign → work → verify → closed, with each side notified', () => {
    const p = newProject()
    as('cus')
    raiseComplaint({ projectId: p.id, title: 'Leaking tap', area: 'Kitchen', description: 'Drips at night' })
    const id = getDb().complaints[0].id
    as('eng')
    moveComplaint(id, 'Assigned', '', 'emp-1')
    as('emp')
    moveComplaint(id, 'Work Done', 'Washer replaced')
    as('eng')
    moveComplaint(id, 'Verified')
    as('cus')
    moveComplaint(id, 'Closed')
    const c = getDb().complaints.find((x) => x.id === id)!
    expect(c.status).toBe('Closed')
    expect(c.history.length).toBe(5)
    for (const who of ['emp-1', 'cus-1', 'user-eng']) expect(getDb().notifications.some((n) => n.userId === who && n.body.includes('Leaking tap'))).toBe(true)
  })
})

describe('persistence and backup', () => {
  it('writes changes to localStorage and reads them back', async () => {
    newProject()
    const saved = JSON.parse(localStorage.getItem(DB_KEY)!)
    expect(saved.state.db.projects.some((p: { name: string }) => p.name === 'Test House')).toBe(true)
    useDb.setState({ db: { ...getDb(), projects: [] } })
    localStorage.setItem(DB_KEY, JSON.stringify(saved))
    await useDb.persist.rehydrate()
    expect(getDb().projects.some((p) => p.name === 'Test House')).toBe(true)
  })

  it('keeps a copy of unreadable data instead of crashing', async () => {
    localStorage.setItem(DB_KEY, '{broken')
    await useDb.persist.rehydrate()
    expect(localStorage.getItem(`${DB_KEY}.corrupt`)).toBe('{broken')
    expect(getDb().projects.length).toBeGreaterThan(0)
  })

  it('validates backups before they replace anything', () => {
    const good = JSON.stringify(createBackup(getDb()))
    const parsed = parseBackup(good)
    expect('backup' in parsed && parsed.backup.db.projects.length).toBe(getDb().projects.length)
    expect(parseBackup('not json')).toHaveProperty('error')
    expect(parseBackup('{"app":"Other"}')).toHaveProperty('error')
    expect(parseBackup(JSON.stringify({ ...createBackup(getDb()), version: 99 }))).toHaveProperty('error')
    expect(parseBackup(JSON.stringify(createBackup({ ...getDb(), users: [] })))).toHaveProperty('error')
  })
})
