import * as Dialog from '@radix-ui/react-dialog'
import { useEffect, useRef, type ReactNode } from 'react'
import { X } from 'lucide-react'
import { cn } from '@/utils/format'
import { useT } from '@/i18n'
import { modalStack } from './modalStack'

export type ModalVariant = 'center' | 'sheet' | 'drawer' | 'full'

/**
 * Radix handles focus trapping, Escape and focus return. The modal also registers with the
 * back-button guard so Android "back" closes it instead of leaving the page.
 */
export function Modal({ open, onClose, title, description, children, footer, variant = 'center', wide }: {
  open: boolean
  onClose: () => void
  title: string
  description?: string
  children: ReactNode
  footer?: ReactNode
  variant?: ModalVariant
  wide?: boolean
}) {
  const t = useT()
  const closeRef = useRef(onClose)
  useEffect(() => {
    closeRef.current = onClose
  })
  useEffect(() => (open ? modalStack.push(() => closeRef.current()) : undefined), [open])

  return (
    <Dialog.Root open={open} onOpenChange={(o) => !o && onClose()}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-50 bg-[#06111d]/55" />
        <Dialog.Content
          onPointerDownOutside={(e) => e.preventDefault()}
          className={cn(
            'sheet-in fixed z-50 flex flex-col bg-surface text-ink shadow-2xl outline-none',
            variant === 'full' && 'inset-0 md:inset-auto md:top-1/2 md:left-1/2 md:max-h-[90dvh] md:w-[92vw] md:-translate-x-1/2 md:-translate-y-1/2 md:rounded-2xl',
            variant === 'sheet' && 'inset-x-0 bottom-0 max-h-[88dvh] rounded-t-3xl md:inset-auto md:top-1/2 md:left-1/2 md:w-[92vw] md:-translate-x-1/2 md:-translate-y-1/2 md:rounded-2xl',
            variant === 'center' && 'top-1/2 left-1/2 max-h-[90dvh] w-[calc(100vw-24px)] -translate-x-1/2 -translate-y-1/2 rounded-2xl',
            variant === 'drawer' && 'inset-0 md:left-auto md:w-[560px] md:max-w-[92vw]',
            variant !== 'drawer' && (wide ? 'md:max-w-4xl' : 'md:max-w-xl'),
          )}
        >
          <div className="safe-top flex items-start justify-between gap-3 border-b border-line px-4 py-3 md:px-5">
            <div className="min-w-0 pt-1.5">
              <Dialog.Title className="text-lg leading-tight font-bold break-words">{t(title)}</Dialog.Title>
              {description ? <Dialog.Description className="mt-0.5 text-sm text-muted">{description}</Dialog.Description> : <Dialog.Description className="sr-only">{t(title)}</Dialog.Description>}
            </div>
            <Dialog.Close aria-label={t('Close')} className="inline-flex size-11 shrink-0 items-center justify-center rounded-xl hover:bg-surface2">
              <X size={20} />
            </Dialog.Close>
          </div>
          <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 py-4 md:px-5">{children}</div>
          {footer && <div className="flex flex-wrap justify-end gap-2 border-t border-line px-4 py-3 pb-[calc(12px+env(safe-area-inset-bottom))] md:px-5">{footer}</div>}
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  )
}
