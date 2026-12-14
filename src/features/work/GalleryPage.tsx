import { useEffect, useState } from 'react'
import { ChevronLeft, ChevronRight, Columns2, Download, Eye, EyeOff, Pause, Play, Search, Trash2, Upload, X, ZoomIn, ZoomOut } from 'lucide-react'
import * as Dialog from '@radix-ui/react-dialog'
import { toast } from 'sonner'
import type { FileRef, GalleryItem } from '@/types'
import { Button, Card, EmptyState, IconButton, Media, PageHeader } from '@/components/ui'
import { Modal } from '@/components/ui/Modal'
import { modalStack } from '@/components/ui/modalStack'
import { askConfirm, openForm } from '@/components/ui/dialogs'
import { useT } from '@/i18n'
import { useDb } from '@/store/db'
import { artUrl } from '@/data/art'
import { downloadBlob, getFile } from '@/services/storage/files'
import { fmtDate, today } from '@/utils/format'
import { useScope, type PageProps } from '../scope'
import { projectOptions } from '../forms'

async function download(item: GalleryItem) {
  const name = `${item.caption}-${item.date}`.replace(/[^\p{L}\p{N}]+/gu, '-')
  if (item.src.startsWith('file:')) {
    const f = await getFile(item.src.slice(5))
    if (!f) return toast.error('This file is no longer stored on this device')
    downloadBlob(f.blob, f.name)
  } else {
    const blob = await (await fetch(artUrl(item.src))).blob()
    downloadBlob(blob, `${name}.svg`)
  }
}

function Lightbox({ items, start, onClose, slideshow, canEdit }: { items: GalleryItem[]; start: number; onClose: () => void; slideshow: boolean; canEdit: boolean }) {
  const t = useT()
  const { db, user, projectName } = useScope()
  const [index, setIndex] = useState(start)
  const [zoom, setZoom] = useState(1)
  const [playing, setPlaying] = useState(slideshow)
  const [comment, setComment] = useState('')
  const item = items[Math.min(index, items.length - 1)]
  const live = db.gallery.find((g) => g.id === item?.id)
  const go = (d: number) => { setZoom(1); setIndex((i) => (i + d + items.length) % items.length) }

  useEffect(() => modalStack.push(onClose), [onClose])
  useEffect(() => {
    if (!playing) return
    const id = setInterval(() => setIndex((i) => (i + 1) % items.length), 2500)
    return () => clearInterval(id)
  }, [playing, items.length])

  if (!live) return null
  return (
    <Dialog.Root open onOpenChange={(o) => !o && onClose()}>
      <Dialog.Portal>
        <Dialog.Content className="safe-top fixed inset-0 z-50 flex flex-col bg-[#06111d] text-white" onKeyDown={(e) => { if (e.key === 'ArrowLeft') go(-1); if (e.key === 'ArrowRight') go(1) }}>
          <div className="flex items-center gap-1 p-2">
            <div className="min-w-0 flex-1 px-2">
              <Dialog.Title className="truncate text-sm font-semibold">{live.caption}</Dialog.Title>
              <Dialog.Description className="truncate text-xs text-white/70">{projectName(live.projectId)} · {t(live.stage)} · {fmtDate(live.date)} · {index + 1}/{items.length}</Dialog.Description>
            </div>
            <IconButton label={playing ? 'Pause slideshow' : 'Play slideshow'} className="hover:!bg-white/10" onClick={() => setPlaying(!playing)}>{playing ? <Pause size={18} /> : <Play size={18} />}</IconButton>
            <IconButton label="Zoom out" className="hover:!bg-white/10" onClick={() => setZoom((z) => Math.max(1, z - 0.5))}><ZoomOut size={18} /></IconButton>
            <IconButton label="Zoom in" className="hover:!bg-white/10" onClick={() => setZoom((z) => Math.min(4, z + 0.5))}><ZoomIn size={18} /></IconButton>
            <IconButton label="Download" className="hover:!bg-white/10" onClick={() => void download(live)}><Download size={18} /></IconButton>
            <IconButton label="Close" className="hover:!bg-white/10" onClick={onClose}><X size={20} /></IconButton>
          </div>
          <div className="relative min-h-0 flex-1 overflow-auto">
            <div className="flex h-full items-center justify-center" style={{ width: `${zoom * 100}%`, height: `${zoom * 100}%` }}>
              <Media key={live.id} src={live.src} video={live.kind === 'video'} alt={live.caption} className="h-full w-full object-contain" />
            </div>
          </div>
          <div className="flex items-center justify-between px-2">
            <IconButton label="Previous" className="hover:!bg-white/10" onClick={() => go(-1)}><ChevronLeft size={24} /></IconButton>
            {canEdit && (
              <div className="flex gap-2">
                <Button size="sm" onClick={() => useDb.getState().update('gallery', live.id, { customerVisible: !live.customerVisible })}>
                  {live.customerVisible ? <Eye size={14} /> : <EyeOff size={14} />}{t(live.customerVisible ? 'Visible to customer' : 'Private')}
                </Button>
                <Button size="sm" variant="danger" aria-label={t('Delete')} onClick={() => askConfirm({ title: 'Delete this photograph?', body: 'It will be removed from the gallery.', danger: true, confirmLabel: 'Delete', onConfirm: () => { onClose(); useDb.getState().remove('gallery', live.id) } })}><Trash2 size={14} /></Button>
              </div>
            )}
            <IconButton label="Next" className="hover:!bg-white/10" onClick={() => go(1)}><ChevronRight size={24} /></IconButton>
          </div>
          <div className="max-h-32 overflow-y-auto px-4 pb-[calc(12px+env(safe-area-inset-bottom))]">
            {live.comments.map((c, i) => <p key={i} className="text-sm"><b>{c.by}:</b> {c.text}</p>)}
            <form className="mt-1 flex gap-2" onSubmit={(e) => { e.preventDefault(); if (!comment.trim()) return; useDb.getState().update('gallery', live.id, { comments: [...live.comments, { at: new Date().toISOString(), by: user.name, text: comment.trim() }] }); setComment('') }}>
              <input className="field !min-h-10" value={comment} onChange={(e) => setComment(e.target.value)} placeholder={t('Write a comment')} aria-label={t('Write a comment')} />
              <Button size="sm" type="submit">{t('Send')}</Button>
            </form>
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  )
}

function Compare({ items, onClose }: { items: GalleryItem[]; onClose: () => void }) {
  const t = useT()
  const sorted = [...items].sort((a, b) => a.date.localeCompare(b.date))
  const [before, setBefore] = useState(sorted[0]?.id)
  const [after, setAfter] = useState(sorted[sorted.length - 1]?.id)
  const [split, setSplit] = useState(50)
  const a = sorted.find((x) => x.id === before)
  const b = sorted.find((x) => x.id === after)
  return (
    <Modal open onClose={onClose} title="Before and after" variant="full" wide>
      <div className="mb-3 grid grid-cols-2 gap-2">
        {([['Before', before, setBefore], ['After', after, setAfter]] as const).map(([label, value, set]) => (
          <label key={label} className="text-[13px] font-semibold">{t(label)}
            <select className="field mt-1" value={value} onChange={(e) => set(e.target.value)}>
              {sorted.map((x) => <option key={x.id} value={x.id}>{fmtDate(x.date)} · {x.caption}</option>)}
            </select>
          </label>
        ))}
      </div>
      {a && b && (
        <>
          <div className="relative aspect-video w-full overflow-hidden rounded-xl">
            <Media src={b.src} alt={`After: ${b.caption}`} className="absolute inset-0 h-full w-full object-cover" />
            <div className="absolute inset-0" style={{ clipPath: `inset(0 ${100 - split}% 0 0)` }}><Media src={a.src} alt={`Before: ${a.caption}`} className="h-full w-full object-cover" /></div>
            <div className="absolute inset-y-0 w-0.5 bg-accent" style={{ left: `${split}%` }} />
          </div>
          <input type="range" min="0" max="100" value={split} onChange={(e) => setSplit(Number(e.target.value))} aria-label={t('Comparison slider')} className="mt-3 h-11 w-full accent-[#c2410c]" />
        </>
      )}
    </Modal>
  )
}

export default function GalleryPage({ projectId }: PageProps) {
  const t = useT()
  const { db, user, inScope, projects, projectName } = useScope(projectId)
  const customer = user.role === 'customer'
  const canEdit = !customer
  const [f, setF] = useState({ project: '', stage: '', floor: '', q: '', visibility: '' })
  const [viewer, setViewer] = useState<{ index: number; slideshow: boolean } | null>(null)
  const [compare, setCompare] = useState(false)
  const [limit, setLimit] = useState(24)

  const all = db.gallery.filter((g) => inScope(g) && !g.archived && (!customer || g.customerVisible))
  const items = all
    .filter((g) => (!f.project || g.projectId === f.project) && (!f.stage || g.stage === f.stage) && (!f.floor || g.floor === f.floor) && (!f.visibility || (f.visibility === 'private') === !g.customerVisible) && `${g.caption} ${g.stage} ${projectName(g.projectId)}`.toLowerCase().includes(f.q.toLowerCase()))
    .sort((a, b) => b.date.localeCompare(a.date))
  const dates = [...new Set(items.slice(0, limit).map((g) => g.date))]
  const chronological = [...items].reverse()

  const upload = () =>
    openForm({
      title: 'Upload photos and videos',
      fields: [
        { name: 'projectId', label: 'Building', type: 'select', options: () => projectOptions(), required: true, full: true, showIf: () => !projectId },
        { name: 'files', label: 'Photographs and videos', type: 'media', required: true },
        { name: 'caption', label: 'Caption', required: true, full: true },
        { name: 'stage', label: 'Construction stage', type: 'select', options: () => db.settings.stageTemplate.map((s) => ({ value: s.title, label: s.title })), required: true },
        { name: 'floor', label: 'Floor', type: 'select', options: ['Ground', 'First', 'Second', 'Terrace', 'Exterior', 'Site'], required: true },
        { name: 'date', label: 'Date', type: 'date', required: true },
        { name: 'customerVisible', label: 'Visible to customer', type: 'checkbox' },
      ],
      initial: { date: today(), floor: 'Ground', customerVisible: user.role === 'engineer' },
      submitLabel: 'Upload',
      success: 'Uploaded',
      onSubmit: (v) => {
        const files = v.files as FileRef[]
        useDb.getState().addMany('gallery', files.map((file) => ({ projectId: projectId ?? String(v.projectId), stage: String(v.stage), floor: String(v.floor), date: String(v.date), caption: String(v.caption), src: `file:${file.id}`, kind: file.mime.startsWith('video') ? ('video' as const) : ('image' as const), customerVisible: user.role === 'engineer' && !!v.customerVisible, comments: [] })))
      },
    })

  const select = (key: 'project' | 'stage' | 'floor', label: string, values: string[], name = (v: string) => v) => (
    <select className="field !w-auto max-w-48" aria-label={t(label)} value={f[key]} onChange={(e) => setF({ ...f, [key]: e.target.value })}>
      <option value="">{t(label)}: {t('All')}</option>
      {values.map((v) => <option key={v} value={v}>{t(name(v))}</option>)}
    </select>
  )

  return (
    <div className="page-in">
      {!projectId && <PageHeader title={customer ? 'Gallery' : 'Site Gallery'} actions={canEdit && <Button variant="primary" onClick={upload}><Upload size={17} />{t('Upload')}</Button>} />}
      <div className="mb-3 flex flex-wrap gap-2">
        <div className="relative min-w-40 flex-1">
          <Search size={16} className="absolute top-1/2 left-3 -translate-y-1/2 text-muted" />
          <input type="search" className="field !pl-9" value={f.q} onChange={(e) => setF({ ...f, q: e.target.value })} placeholder={t('Search')} aria-label={t('Search')} />
        </div>
        {!projectId && projects.length > 1 && select('project', 'Building', projects.map((p) => p.id), projectName)}
        {select('stage', 'Stage', [...new Set(all.map((g) => g.stage))])}
        {select('floor', 'Floor', [...new Set(all.map((g) => g.floor))])}
        {user.role === 'engineer' && (
          <select className="field !w-auto" aria-label={t('Album')} value={f.visibility} onChange={(e) => setF({ ...f, visibility: e.target.value })}>
            <option value="">{t('All albums')}</option><option value="shared">{t('Shared with customer')}</option><option value="private">{t('Private')}</option>
          </select>
        )}
        <Button disabled={items.length < 2} onClick={() => setCompare(true)}><Columns2 size={16} />{t('Compare')}</Button>
        <Button disabled={items.length < 2} onClick={() => setViewer({ index: 0, slideshow: true })}><Play size={16} />{t('Slideshow')}</Button>
        {projectId && canEdit && <Button variant="primary" onClick={upload}><Upload size={16} />{t('Upload')}</Button>}
      </div>
      {items.length === 0 ? <Card><EmptyState title="No records found" hint="Try a different search or filter." /></Card> : (
        <div className="space-y-4">
          {dates.map((d) => (
            <section key={d}>
              <h2 className="mb-1.5 text-sm font-bold text-muted">{fmtDate(d)}</h2>
              <ul className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-4 2xl:grid-cols-6">
                {items.slice(0, limit).filter((g) => g.date === d).map((g) => (
                  <li key={g.id} className="min-w-0">
                    <button type="button" onClick={() => setViewer({ index: chronological.indexOf(g), slideshow: false })} className="card block w-full overflow-hidden text-left">
                      <span className="relative block">
                        {g.kind === 'video' ? <span className="flex aspect-[4/3] items-center justify-center bg-navy text-white"><Play size={30} /></span> : <Media src={g.src} alt={g.caption} className="aspect-[4/3] w-full object-cover" />}
                        {canEdit && !g.customerVisible && <span className="absolute top-1.5 right-1.5 rounded-md bg-[#06111d]/70 p-1 text-white"><EyeOff size={13} /><span className="sr-only">{t('Private')}</span></span>}
                      </span>
                      <span className="block p-2"><span className="block truncate text-[13px] font-semibold">{g.caption}</span><span className="block truncate text-xs text-muted">{projectId ? `${t(g.stage)} · ${g.floor}` : projectName(g.projectId)}</span></span>
                    </button>
                  </li>
                ))}
              </ul>
            </section>
          ))}
          {items.length > limit && <Button className="w-full" onClick={() => setLimit(limit + 24)}>{t('Load more')}</Button>}
        </div>
      )}
      {viewer && <Lightbox items={chronological} start={viewer.index} slideshow={viewer.slideshow} canEdit={user.role === 'engineer'} onClose={() => setViewer(null)} />}
      {compare && <Compare items={items} onClose={() => setCompare(false)} />}
    </div>
  )
}
