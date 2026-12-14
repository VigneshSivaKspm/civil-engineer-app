import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { Bot, ChevronRight, Mic, MicOff, Send } from 'lucide-react'
import { toast } from 'sonner'
import { Button, IconButton, PageHeader } from '@/components/ui'
import { useT } from '@/i18n'
import { answer, EXAMPLES, type Answer } from '@/services/assistant'
import { useUI } from '@/store/ui'
import { cn } from '@/utils/format'
import { useScope } from '../scope'

interface Recognition {
  lang: string
  interimResults: boolean
  onresult: (e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void
  onerror: (e: { error: string }) => void
  onend: () => void
  start: () => void
  stop: () => void
}
const speechApi = () => {
  const w = window as unknown as { SpeechRecognition?: new () => Recognition; webkitSpeechRecognition?: new () => Recognition }
  return w.SpeechRecognition ?? w.webkitSpeechRecognition
}

export default function AssistantPage() {
  const t = useT()
  const { db, user } = useScope()
  const lang = useUI((s) => s.lang)
  const [log, setLog] = useState<{ q: string; a: Answer }[]>([])
  const [text, setText] = useState('')
  const [listening, setListening] = useState(false)
  const rec = useRef<Recognition | null>(null)
  const end = useRef<HTMLDivElement>(null)
  const role = user.role === 'engineer' ? 'engineer' : 'employee'
  const ask = (q: string) => {
    if (!q.trim()) return
    setLog((l) => [...l, { q, a: answer(db, user, q) }])
    setText('')
  }
  useEffect(() => { if (log.length) end.current?.scrollIntoView({ block: 'nearest' }) }, [log.length])
  useEffect(() => () => rec.current?.stop(), [])

  const voice = () => {
    if (listening) return rec.current?.stop()
    const Api = speechApi()
    if (!Api) return void toast.info(t('Voice input is not available in this browser. Type your question instead.'))
    const r = new Api()
    r.lang = lang === 'ta' ? 'ta-IN' : 'en-IN'
    r.interimResults = false
    r.onresult = (e) => ask(e.results[0][0].transcript)
    r.onerror = (e) => toast.info(e.error === 'not-allowed' ? t('Microphone permission was not given. Type your question instead.') : t('Voice input did not work. Type your question instead.'))
    r.onend = () => setListening(false)
    rec.current = r
    setListening(true)
    r.start()
  }

  return (
    <div className="page-in mx-auto max-w-3xl">
      <PageHeader title="Smart Assistant" subtitle={t('Answers come from records on this device using fixed commands. It is not an AI service.')} />
      <div className="space-y-3 pb-3" role="log">
        {log.length === 0 && (
          <div className="card flex flex-col items-center gap-2 p-8 text-center">
            <span className="flex size-14 items-center justify-center rounded-2xl bg-accent/12 text-accent-dark"><Bot size={28} /></span>
            <p className="font-semibold">{t('Ask about your projects')}</p>
            <p className="text-sm text-muted">{t('English, Tamil and Tanglish keywords work.')}</p>
          </div>
        )}
        {log.map((m, i) => (
          <div key={i} className="space-y-2">
            <p className="ml-auto w-fit max-w-[85%] rounded-2xl rounded-br-md bg-navy px-3 py-2 text-sm break-words text-white dark:bg-navy2">{m.q}</p>
            <div className="card max-w-[95%] p-3">
              <p className="text-sm font-semibold">{m.a.text}</p>
              {!!m.a.rows?.length && (
                <ul className="mt-2 divide-y divide-line">
                  {m.a.rows.map((r, k) => {
                    const body = <><span className="min-w-0 flex-1 text-sm break-words">{r.label}</span><span className="num text-right text-sm font-semibold">{r.value}</span>{r.to && <ChevronRight size={14} className="shrink-0 text-muted" />}</>
                    return <li key={k}>{r.to ? <Link to={r.to} className="flex min-h-11 items-center gap-3 py-1.5">{body}</Link> : <div className="flex items-center gap-3 py-1.5">{body}</div>}</li>
                  })}
                </ul>
              )}
              {m.a.link && <Link to={m.a.link.to} className="mt-2 inline-flex min-h-9 items-center text-sm font-semibold text-info">{t(m.a.link.label)}<ChevronRight size={15} /></Link>}
            </div>
          </div>
        ))}
        <div ref={end} />
      </div>
      <div className="sticky bottom-16 border-t border-line bg-bg py-2 md:bottom-0">
        <div className="no-scrollbar mb-2 flex gap-1.5 overflow-x-auto">
          {EXAMPLES[role].map((e) => <button key={e} type="button" onClick={() => ask(e)} className="min-h-10 shrink-0 rounded-full border border-line bg-surface px-3 text-[13px] font-medium hover:border-accent">{e}</button>)}
        </div>
        <form className="flex gap-1.5" onSubmit={(e) => { e.preventDefault(); ask(text) }}>
          <IconButton label={listening ? 'Stop listening' : 'Voice input'} className={cn('border border-line bg-surface', listening && 'text-danger')} onClick={voice}>{listening ? <MicOff size={19} /> : <Mic size={19} />}</IconButton>
          <input className="field min-w-0 flex-1" value={text} onChange={(e) => setText(e.target.value)} placeholder={listening ? t('Listening…') : t('Ask a question')} aria-label={t('Ask a question')} />
          <Button type="submit" variant="primary" aria-label={t('Send')} disabled={!text.trim()}><Send size={17} /></Button>
        </form>
        <p className="mt-1 text-[11px] text-muted">{t('Voice input uses your browser’s speech service, which may need an internet connection.')}</p>
      </div>
    </div>
  )
}
