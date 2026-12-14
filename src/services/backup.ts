/** JSON backup of records (and uploaded files) with validation before anything is replaced. */
import { z } from 'zod'
import type { DB } from '@/types'
import { COLLECTION_NAMES, DB_VERSION } from '@/store/db'

const record = z.object({ id: z.string().min(1) }).passthrough()
const file = z.object({ id: z.string(), name: z.string(), mime: z.string(), data: z.string().startsWith('data:') })

const backupSchema = z.object({
  app: z.literal('BuildOne'),
  version: z.number().int().max(DB_VERSION, 'This backup was made by a newer version of BuildOne'),
  exportedAt: z.string(),
  db: z.object({
    settings: z.object({ company: z.object({ name: z.string() }).passthrough(), app: z.object({}).passthrough(), work: z.object({}).passthrough() }).passthrough(),
    ...Object.fromEntries(COLLECTION_NAMES.map((n) => [n, z.array(record).optional()])),
    users: z.array(record.extend({ email: z.string(), password: z.string(), role: z.enum(['engineer', 'employee', 'customer', 'family']) })).min(1),
    projects: z.array(record.extend({ name: z.string(), customerId: z.string(), contractValue: z.number() })),
    customers: z.array(record.extend({ name: z.string() })),
  }).passthrough(),
  files: z.array(file).optional(),
})

export interface Backup {
  app: 'BuildOne'
  version: number
  exportedAt: string
  db: DB
  files?: z.infer<typeof file>[]
}

export const createBackup = (db: DB, files?: Backup['files']): Backup => ({ app: 'BuildOne', version: DB_VERSION, exportedAt: new Date().toISOString(), db, files })

/** Returns the parsed backup, or a message explaining why it cannot be imported. */
export function parseBackup(text: string): { backup: Backup } | { error: string } {
  let json: unknown
  try {
    json = JSON.parse(text)
  } catch {
    return { error: 'This file is not valid JSON.' }
  }
  const result = backupSchema.safeParse(json)
  if (!result.success) {
    const issue = result.error.issues[0]
    return { error: `This is not a usable BuildOne backup (${issue.path.join('.') || 'file'}: ${issue.message}).` }
  }
  const backup = result.data as unknown as Backup
  if (!backup.db.users.some((u) => u.role === 'engineer')) return { error: 'The backup has no engineer account.' }
  return { backup }
}
