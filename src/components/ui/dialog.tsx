import * as React from 'react'
import * as DialogPrimitive from '@radix-ui/react-dialog'
import { X } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { cn } from '@/lib/utils'
import { useMotionSurface } from '@/motion'

export const DialogPortal = DialogPrimitive.Portal
export const DialogClose = DialogPrimitive.Close

/** What the parts of one dialog share about its motion. */
type DialogMotion = {
  surface: React.RefObject<HTMLDivElement | null>
  dim: React.RefObject<HTMLDivElement | null>
  trigger: React.RefObject<HTMLButtonElement | null>
  /** What had focus when it opened. */
  opener: Element | null
  closing: boolean
  surfaceProps: ReturnType<typeof useMotionSurface>['surfaceProps']
}

const DialogMotionContext = React.createContext<DialogMotion | null>(null)

function useDialogMotion() {
  const motion = React.useContext(DialogMotionContext)
  if (!motion) throw new Error('The parts of a dialog go inside <Dialog>.')
  return motion
}

/**
 * Radix's dialog, opening out of what opened it and going back into it
 * (`src/motion`, docs/agents/motion.md). Callers do nothing for it.
 *
 * `onOpenChange` is called when the user acts, as ever. For Radix the dialog
 * then stays open until it is home, so focus goes back only when it is really
 * gone. By that time a caller has often cleared what the dialog was about, so
 * it leaves with the children it was last open with.
 */
export function Dialog({
  open: given,
  defaultOpen = false,
  onOpenChange,
  children,
  ...props
}: React.ComponentPropsWithoutRef<typeof DialogPrimitive.Root>) {
  const [own, setOwn] = React.useState(defaultOpen)
  const open = given ?? own
  const surface = React.useRef<HTMLDivElement>(null)
  const dim = React.useRef<HTMLDivElement>(null)
  const trigger = React.useRef<HTMLButtonElement>(null)

  // Read while rendering, before the commit moves focus into the dialog or
  // disables the button that was pressed (a page that locks its row actions
  // while a dialog is open), either of which leaves the page itself as the
  // active element.
  const [was, setWas] = React.useState(open)
  const [opener, setOpener] = React.useState(() => (open ? document.activeElement : null))
  const [opening, setOpening] = React.useState(0)

  const motion = useMotionSurface({
    role: 'surface',
    lead: 'corner',
    open,
    surface,
    backdrop: dim,
    origin: () => {
      const from = trigger.current ?? opener
      if (!(from instanceof HTMLElement) || from === document.body) return null
      // A page may lock what was pressed for as long as the dialog is open; one
      // still locked after that cannot take focus back, nor the dialog.
      return !open && from.matches(':disabled') ? null : from
    },
    linger: true,
    // Never asked to close through the motion: `open` decides.
    onClose: () => {},
  })

  if (was !== open) {
    setWas(open)
    if (open && motion.closing) {
      // Opened again before the last one is gone. It is a new dialog, perhaps
      // about something else: nothing typed into the last one stays in it.
      // Focus is still inside, so what opened the last one stays the opener.
      setOpening(opening + 1)
    } else if (open) {
      setOpener(document.activeElement)
    }
  }

  const lastOpen = React.useRef(children)
  React.useLayoutEffect(() => {
    if (open) lastOpen.current = children
  })

  return (
    <DialogMotionContext.Provider
      value={{ surface, dim, trigger, opener, closing: motion.closing, surfaceProps: motion.surfaceProps }}
    >
      <DialogPrimitive.Root
        {...props}
        open={motion.present}
        onOpenChange={(next) => {
          // On its way out it is closed already, for everyone but Radix.
          if (next === open) return
          setOwn(next)
          onOpenChange?.(next)
        }}
      >
        <React.Fragment key={opening}>{open || !motion.present ? children : lastOpen.current}</React.Fragment>
      </DialogPrimitive.Root>
    </DialogMotionContext.Provider>
  )
}

export const DialogTrigger = React.forwardRef<
  React.ElementRef<typeof DialogPrimitive.Trigger>,
  React.ComponentPropsWithoutRef<typeof DialogPrimitive.Trigger>
>((props, ref) => <DialogPrimitive.Trigger ref={useBothRefs(useDialogMotion().trigger, ref)} {...props} />)
DialogTrigger.displayName = DialogPrimitive.Trigger.displayName

export const DialogOverlay = React.forwardRef<
  React.ElementRef<typeof DialogPrimitive.Overlay>,
  React.ComponentPropsWithoutRef<typeof DialogPrimitive.Overlay>
>(({ className, ...props }, ref) => (
  <DialogPrimitive.Overlay
    ref={useBothRefs(useDialogMotion().dim, ref)}
    // As dark as the `surface` role asks, and no blur: blurring the page anew
    // in every frame stutters.
    className={cn('fixed inset-0 z-50 bg-foreground/35', className)}
    {...props}
  />
))
DialogOverlay.displayName = DialogPrimitive.Overlay.displayName

type DialogContentProps = React.ComponentPropsWithoutRef<typeof DialogPrimitive.Content> & {
  /**
   * Where focus goes on close when the control that opened the dialog is gone
   * or disabled by then: the button of a row the action archived, say. Give it
   * `tabIndex={-1}` if it is not focusable already.
   */
  returnFocusFallback?: React.RefObject<HTMLElement | null>
}

export const DialogContent = React.forwardRef<
  React.ElementRef<typeof DialogPrimitive.Content>,
  DialogContentProps
>(({ className, children, returnFocusFallback, onCloseAutoFocus, onKeyDown, style, ...props }, ref) => {
  const { t } = useTranslation('common')
  const { surface, opener, closing, surfaceProps } = useDialogMotion()
  const placed = useLetGoOfThePage(surface, closing)
  return (
    <DialogPortal>
      <DialogOverlay />
      <DialogPrimitive.Content
        ref={useBothRefs(surface, ref)}
        className={cn(
          // Never taller than the screen: on a phone with the keyboard open the
          // title and the footer stay reachable by scrolling (#276).
          'fixed left-1/2 top-1/2 z-50 grid max-h-[calc(100dvh-2rem)] w-[calc(100%-2rem)] max-w-lg -translate-x-1/2 -translate-y-1/2 gap-4 overflow-y-auto overscroll-contain rounded-lg border bg-background p-6 shadow-lg',
          className,
        )}
        {...props}
        {...surfaceProps}
        onKeyDown={(event) => {
          onKeyDown?.(event)
          // Closes the dialog and nothing around it. Ask, say, closes on the
          // same key, and the dialog is still there to pass it on.
          if (event.key === 'Escape') event.stopPropagation()
        }}
        style={closing ? { ...style, outline: 'none' } : style}
        onCloseAutoFocus={(event) => {
          onCloseAutoFocus?.(event)
          // Radix gives focus back to a DialogTrigger only. A dialog opened from
          // state has none, so focus fell to the page and a keyboard user had
          // to find their row again from the top (#407). Focus somewhere other
          // than the page was put there on purpose and stays.
          const lost = !document.activeElement || document.activeElement === document.body
          if (event.defaultPrevented || !lost) return
          if (refocus(placed.current) || refocus(opener) || refocus(returnFocusFallback?.current)) event.preventDefault()
        }}
      >
        {children}
        <DialogPrimitive.Close className="absolute right-4 top-4 rounded-sm opacity-70 transition-opacity hover:opacity-100 focus-visible:opacity-100">
          <X className="h-4 w-4" />
          <span className="sr-only">{t('a11y.close')}</span>
        </DialogPrimitive.Close>
      </DialogPrimitive.Content>
    </DialogPortal>
  )
})
DialogContent.displayName = DialogPrimitive.Content.displayName

/**
 * A dialog on its way out is closed for the page behind it, though Radix still
 * holds focus in it and hides the rest from a screen reader. Three things of
 * the page's own cannot wait for it: a notice that appears as it closes, which
 * is not announced from a hidden page (#410); a page that asks whether someone
 * is typing, which a field in here would answer; and focus the page places
 * itself, which Radix takes back. That last one is returned, to be focused
 * once the dialog is gone.
 */
function useLetGoOfThePage(surface: React.RefObject<HTMLElement | null>, closing: boolean) {
  const placed = React.useRef<HTMLElement | null>(null)
  React.useLayoutEffect(() => {
    const dialog = surface.current
    if (!closing || !dialog) return
    placed.current = null
    const others = Array.from(document.querySelectorAll('[role$="dialog"][data-state="open"]')).filter((one) => one !== dialog)
    // Radix's own marker. Under another open dialog the page stays hidden.
    if (others.length === 0) {
      for (const hidden of document.querySelectorAll('[data-aria-hidden="true"]')) hidden.removeAttribute('aria-hidden')
    }
    if (dialog.contains(document.activeElement)) dialog.focus({ preventScroll: true })
    const note = ({ target }: FocusEvent) => {
      if (target instanceof HTMLElement && !dialog.contains(target)) placed.current = target
    }
    document.addEventListener('focusin', note, true)
    return () => document.removeEventListener('focusin', note, true)
  }, [closing, surface])
  return placed
}

/** One callback ref for a ref of our own and one the caller may give. */
function useBothRefs<T>(own: React.RefObject<T | null>, given: React.ForwardedRef<T>) {
  return React.useCallback(
    (node: T | null) => {
      own.current = node
      if (typeof given === 'function') given(node)
      else if (given) given.current = node
    },
    [own, given],
  )
}

/** Focuses `element` if it is still on the page and enabled, and says whether it took. */
function refocus(element: Element | null | undefined): boolean {
  if (!(element instanceof HTMLElement) || element === document.body) return false
  if (!element.isConnected || element.matches(':disabled')) return false
  element.focus()
  return document.activeElement === element
}

export const DialogHeader = ({ className, ...props }: React.HTMLAttributes<HTMLDivElement>) => (
  <div className={cn('flex flex-col space-y-1.5 text-center sm:text-left', className)} {...props} />
)
DialogHeader.displayName = 'DialogHeader'

export const DialogFooter = ({ className, ...props }: React.HTMLAttributes<HTMLDivElement>) => (
  <div className={cn('flex flex-col-reverse sm:flex-row sm:justify-end sm:space-x-2', className)} {...props} />
)
DialogFooter.displayName = 'DialogFooter'

export const DialogTitle = React.forwardRef<
  React.ElementRef<typeof DialogPrimitive.Title>,
  React.ComponentPropsWithoutRef<typeof DialogPrimitive.Title>
>(({ className, ...props }, ref) => (
  <DialogPrimitive.Title ref={ref} className={cn('text-lg font-semibold leading-none', className)} {...props} />
))
DialogTitle.displayName = DialogPrimitive.Title.displayName

export const DialogDescription = React.forwardRef<
  React.ElementRef<typeof DialogPrimitive.Description>,
  React.ComponentPropsWithoutRef<typeof DialogPrimitive.Description>
>(({ className, ...props }, ref) => (
  <DialogPrimitive.Description ref={ref} className={cn('text-sm text-muted-foreground', className)} {...props} />
))
DialogDescription.displayName = DialogPrimitive.Description.displayName
