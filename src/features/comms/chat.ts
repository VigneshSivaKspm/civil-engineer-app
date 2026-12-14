import { useDb } from '@/store/db'
import type { DB } from '@/types'

/** Returns the id of the one-to-one conversation between two parties, creating it on first use. */
export function openDirectChat(me: string, other: string, title: string): string {
  const { db, add } = useDb.getState()
  const found = db.conversations.find((c) => c.type === 'Direct' && c.participantIds.includes(me) && c.participantIds.includes(other))
  return found?.id ?? add('conversations', { title, type: 'Direct', participantIds: [me, other] }, me).id
}

export function partyName(db: DB, id: string) {
  if (id === 'user-eng') return db.users.find((u) => u.id === id)?.name ?? 'Engineer'
  return db.employees.find((e) => e.id === id)?.name ?? db.customers.find((c) => c.id === id)?.name ?? '—'
}
