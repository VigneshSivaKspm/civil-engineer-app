import { useEffect, useRef, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { ArrowLeft, CheckCheck, Check, Megaphone, Paperclip, Plus, Reply, Search, Send, Users, X } from 'lucide-react'
import { toast } from 'sonner'
import type { Conversation, FileRef, Message } from '@/types'
import { Avatar, Badge, Button, Card, EmptyState, IconButton, PageHeader } from '@/components/ui'
import { FileList } from '@/components/ui/fields'
import { openForm } from '@/components/ui/dialogs'
import { useT } from '@/i18n'
import { markConversationRead, sendMessage } from '@/store/actions'
import { useDb } from '@/store/db'
import { partyOf } from '@/store/session'
import { saveFile, validateFile } from '@/services/storage/files'
import { visibleProjects } from '@/services/permissions'
import { cn, fmtDateTime } from '@/utils/format'
import { useScope } from '../scope'
import { openDirectChat, partyName } from './chat'

export default function MessagesPage() {
  const t = useT()
  const { db, user, eng } = useScope()
  const me = partyOf(user)
  const [params, setParams] = useSearchParams()
  const [q, setQ] = useState('')
  const mine = db.conversations.filter((c) => c.participantIds.includes(me))
  const messagesOf = (id: string) => db.messages.filter((m) => m.conversationId === id).sort((a, b) => a.createdAt.localeCompare(b.createdAt))
  const nameOf = (c: Conversation) => (c.type === 'Direct' ? partyName(db, c.participantIds.find((p) => p !== me) ?? me) : c.title)
  const list = mine
    .map((c) => { const m = messagesOf(c.id); return { c, last: m.at(-1), unread: m.filter((x) => !x.readBy.includes(me)).length } })
    .filter(({ c, last }) => !q || `${nameOf(c)} ${last?.text ?? ''}`.toLowerCase().includes(q.toLowerCase()))
    .sort((a, b) => (b.last?.createdAt ?? b.c.createdAt).localeCompare(a.last?.createdAt ?? a.c.createdAt))
  const active = mine.find((c) => c.id === params.get('c'))
  const open = (id: string | null) => setParams(id ? { c: id } : {}, { replace: true })

  const start = () => {
    const projects = visibleProjects(db, user)
    const options = eng
      ? [...db.employees.filter((e) => !e.archived).map((e) => ({ value: e.id, label: `${e.name} · ${e.designation}` })), ...db.customers.filter((c) => !c.archived).map((c) => ({ value: c.id, label: `${c.name} · Customer` }))]
      : [{ value: 'user-eng', label: `${partyName(db, 'user-eng')} · Engineer` }]
    openForm({
      title: 'New message',
      fields: [
        { name: 'kind', label: 'Send to', type: 'select', options: eng ? ['Person', 'Project group', 'Announcement'] : ['Person', 'Project group'], required: true },
        { name: 'to', label: 'Person', type: 'select', options, required: true, full: true, showIf: (v) => v.kind === 'Person' },
        { name: 'projectId', label: 'Building', type: 'select', options: projects.map((p) => ({ value: p.id, label: p.name })), required: true, full: true, showIf: (v) => v.kind === 'Project group' },
        { name: 'text', label: 'Message', type: 'textarea', required: true },
      ],
      initial: { kind: 'Person', to: eng ? '' : 'user-eng' },
      submitLabel: 'Send',
      success: 'Message sent',
      onSubmit: (v) => {
        const add = useDb.getState().add
        let id: string
        if (v.kind === 'Person') id = openDirectChat(me, String(v.to), partyName(db, String(v.to)))
        else if (v.kind === 'Project group') {
          const p = projects.find((x) => x.id === v.projectId)!
          // Project groups are for the site team and the engineer; customers have their own direct thread.
          const members = user.role === 'customer' ? ['user-eng', me] : ['user-eng', ...p.employeeIds]
          const found = db.conversations.find((c) => c.type === 'Project' && c.projectId === p.id && c.participantIds.includes(me))
          id = found?.id ?? add('conversations', { title: `${p.name} team`, type: 'Project', projectId: p.id, participantIds: [...new Set(members)] }, me).id
        } else {
          id = add('conversations', { title: 'Announcement', type: 'Announcement', participantIds: ['user-eng', ...db.employees.filter((e) => !e.archived).map((e) => e.id)] }, me).id
        }
        sendMessage(id, String(v.text))
        open(id)
      },
    })
  }

  return (
    <div className="page-in">
      <div className={cn(active && 'hidden md:block')}>
        <PageHeader title="Messages" actions={<Button variant="primary" onClick={start}><Plus size={17} />{t('New message')}</Button>} />
      </div>
      <div className="grid gap-3 md:grid-cols-[320px_minmax(0,1fr)]">
        <div className={cn('card h-fit overflow-hidden md:max-h-[75dvh] md:overflow-y-auto', active && 'hidden md:block')}>
          <div className="relative border-b border-line p-2">
            <Search size={15} className="absolute top-1/2 left-5 -translate-y-1/2 text-muted" />
            <input type="search" className="field !pl-9" value={q} onChange={(e) => setQ(e.target.value)} placeholder={t('Search')} aria-label={t('Search')} />
          </div>
          {list.length === 0 && <EmptyState title="No conversations" />}
          <ul className="divide-y divide-line">
            {list.map(({ c, last, unread }) => (
              <li key={c.id}>
                <button type="button" onClick={() => open(c.id)} aria-current={active?.id === c.id} className={cn('flex w-full items-center gap-3 p-3 text-left hover:bg-surface2', active?.id === c.id && 'bg-surface2')}>
                  {c.type === 'Direct' ? <Avatar name={nameOf(c)} /> : <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-accent/12 text-accent-dark">{c.type === 'Project' ? <Users size={18} /> : <Megaphone size={18} />}</span>}
                  <span className="min-w-0 flex-1">
                    <span className={cn('block truncate text-sm', unread ? 'font-bold' : 'font-semibold')}>{nameOf(c)}</span>
                    <span className="block truncate text-xs text-muted">{last?.text || (last?.attachments.length ? t('Attachment') : '—')}</span>
                  </span>
                  {unread > 0 && <span className="num rounded-full bg-accent-dark px-1.5 text-[11px] font-bold text-white">{unread}</span>}
                </button>
              </li>
            ))}
          </ul>
        </div>
        {active ? (
          <Thread key={active.id} conversation={active} title={nameOf(active)} me={me} messages={messagesOf(active.id)} onBack={() => open(null)} />
        ) : (
          <Card className="hidden md:block"><EmptyState title="Select a conversation" /></Card>
        )}
      </div>
      <p className="mt-2 text-xs text-muted">{t('Messages are stored on this device only. They are not sent over the internet.')}</p>
    </div>
  )
}

function Thread({ conversation, title, me, messages, onBack }: { conversation: Conversation; title: string; me: string; messages: Message[]; onBack: () => void }) {
  const t = useT()
  const { db } = useScope()
  const [text, setText] = useState('')
  const [files, setFiles] = useState<FileRef[]>([])
  const [replyTo, setReplyTo] = useState<Message | null>(null)
  const end = useRef<HTMLDivElement>(null)
  const unread = messages.filter((m) => !m.readBy.includes(me)).length
  useEffect(() => { if (unread) markConversationRead(conversation.id, me) }, [unread, conversation.id, me])
  useEffect(() => { end.current?.scrollIntoView({ block: 'nearest' }) }, [messages.length])
  const readOnly = conversation.type === 'Announcement' && me !== 'user-eng'

  const attach = async (list: FileList | null) => {
    for (const file of Array.from(list ?? [])) {
      const error = validateFile(file, 'any')
      if (error) { toast.error(error); continue }
      try {
        const ref = await saveFile(file)
        setFiles((f) => [...f, ref])
      } catch (e) {
        console.error(e)
        toast.error(`${file.name}: could not be stored`)
      }
    }
  }
  const send = () => {
    if (!text.trim() && !files.length) return
    sendMessage(conversation.id, text, files, replyTo?.id)
    setText('')
    setFiles([])
    setReplyTo(null)
  }

  return (
    <div className="card flex h-[calc(100dvh-190px)] min-h-96 flex-col overflow-hidden md:h-[75dvh]">
      <div className="flex items-center gap-2 border-b border-line p-2">
        <IconButton label="Back" className="md:hidden" onClick={onBack}><ArrowLeft size={19} /></IconButton>
        <div className="min-w-0 flex-1 px-1">
          <p className="truncate font-semibold">{title}</p>
          <p className="truncate text-xs text-muted">{conversation.type === 'Direct' ? t('Direct message') : `${conversation.participantIds.length} ${t('participants')}`}</p>
        </div>
      </div>
      <div className="min-h-0 flex-1 space-y-2 overflow-y-auto bg-bg p-3" role="log" aria-label={title}>
        {messages.length === 0 && <EmptyState title="Nothing here yet" />}
        {messages.map((m) => {
          const own = m.senderId === me
          const quoted = messages.find((x) => x.id === m.replyToId)
          const readByOthers = m.readBy.some((p) => p !== m.senderId)
          return (
            <div key={m.id} className={cn('flex', own ? 'justify-end' : 'justify-start')}>
              <div className={cn('max-w-[85%] rounded-2xl px-3 py-2 text-sm md:max-w-[70%]', own ? 'rounded-br-md bg-navy text-white dark:bg-navy2' : 'rounded-bl-md border border-line bg-surface')}>
                {!own && conversation.type !== 'Direct' && <p className="text-xs font-bold text-accent">{partyName(db, m.senderId)}</p>}
                {m.important && <Badge tone="amber">{t('Important')}</Badge>}
                {quoted && <p className="mb-1 truncate border-l-2 border-accent pl-2 text-xs opacity-75">{quoted.text || t('Attachment')}</p>}
                {m.text && <p className="break-words whitespace-pre-wrap">{m.text}</p>}
                {m.attachments.length > 0 && <div className="mt-1 rounded-xl bg-surface text-ink"><FileList files={m.attachments} /></div>}
                <p className="mt-0.5 flex items-center justify-end gap-1 text-[10.5px] opacity-70">
                  {fmtDateTime(m.createdAt)}
                  {own && (readByOthers ? <CheckCheck size={13} aria-label={t('Read')} /> : <Check size={13} aria-label={t('Sent')} />)}
                  <button type="button" onClick={() => setReplyTo(m)} aria-label={t('Reply')} className="-my-1 p-1"><Reply size={13} /></button>
                </p>
              </div>
            </div>
          )
        })}
        <div ref={end} />
      </div>
      {readOnly ? <p className="border-t border-line p-3 text-center text-sm text-muted">{t('Only the engineer can post announcements.')}</p> : (
        <form className="border-t border-line p-2" onSubmit={(e) => { e.preventDefault(); send() }}>
          {replyTo && <p className="mb-1 flex items-center gap-2 text-xs text-muted"><span className="min-w-0 flex-1 truncate border-l-2 border-accent pl-2">{replyTo.text || t('Attachment')}</span><IconButton label="Cancel reply" className="!size-9" onClick={() => setReplyTo(null)}><X size={14} /></IconButton></p>}
          {files.length > 0 && <div className="mb-1.5"><FileList files={files} onRemove={(id) => setFiles(files.filter((f) => f.id !== id))} /></div>}
          <div className="flex items-center gap-1.5">
            <label className="inline-flex size-11 shrink-0 cursor-pointer items-center justify-center rounded-xl hover:bg-surface2 has-focus-visible:outline-2 has-focus-visible:outline-accent">
              <Paperclip size={19} /><span className="sr-only">{t('Attach file')}</span>
              <input type="file" multiple className="sr-only" accept="image/*,.pdf,.txt,.csv,.doc,.docx,.xls,.xlsx" onChange={(e) => { void attach(e.target.files); e.target.value = '' }} />
            </label>
            <input className="field min-w-0 flex-1" value={text} onChange={(e) => setText(e.target.value)} placeholder={t('Write a message')} aria-label={t('Write a message')} />
            <Button type="submit" variant="primary" aria-label={t('Send')} disabled={!text.trim() && !files.length}><Send size={17} /></Button>
          </div>
        </form>
      )}
    </div>
  )
}
