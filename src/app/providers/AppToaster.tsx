import { useEffect } from 'react'
import { useTranslation } from 'react-i18next'
import { Toaster } from 'sonner'

/** How long after a Tab key a focus leaving the toasts counts as that Tab's. */
const TAB_WINDOW_MS = 400

/**
 * The toasts (sonner), named in the reader's language (#994).
 *
 * sonner remembers the element focus came from as it enters the toasts, and
 * puts focus back there whenever it leaves them, wherever it was going: Tab
 * past the page's last control went into a toast and, Tab again, straight back
 * to that control; a click on a field moved focus there and back. The upgrade
 * to 2.0.8 keeps that code.
 *
 * Stopping that focusout before sonner sees it is not enough: sonner then
 * still holds the element, and puts focus back on it when the toast goes,
 * out of the field the reader went on to type in. So sonner's handler runs as
 * it always does, and lets go of the element; only for that one event, when
 * focus is leaving for a place of its own (an element, or the browser after a
 * Tab), the element ignores sonner's `focus()`. Focus with nowhere to go (the
 * focused toast closed) still comes back.
 */
export function AppToaster() {
  const { t } = useTranslation()

  useEffect(() => {
    let lastTab = -Infinity
    // The element sonner will try to put focus back on: where focus came from into the toasts.
    let cameFrom: HTMLElement | null = null
    let release: (() => void) | null = null
    const inToasts = (node: EventTarget | null) => node instanceof Element && node.closest('[data-sonner-toaster]') !== null

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Tab' && inToasts(event.target)) lastTab = performance.now()
    }
    const onFocusIn = (event: FocusEvent) => {
      if (!inToasts(event.target) || inToasts(event.relatedTarget)) return
      cameFrom = event.relatedTarget instanceof HTMLElement ? event.relatedTarget : null
    }
    const onFocusOut = (event: FocusEvent) => {
      if (!inToasts(event.target) || inToasts(event.relatedTarget)) return
      const from = cameFrom
      cameFrom = null
      const tabbed = performance.now() - lastTab < TAB_WINDOW_MS
      if (!from || (event.relatedTarget === null && !tabbed)) return
      // An own `focus` shadows the prototype's while sonner handles this event, then goes.
      release?.()
      from.focus = () => {}
      const done = () => {
        if (release !== done) return
        release = null
        delete (from as { focus?: unknown }).focus
        window.removeEventListener('focusout', done)
      }
      release = done
      window.addEventListener('focusout', done)
      setTimeout(done, 0)
    }

    // On the document while capturing: before React's own listener on the root.
    document.addEventListener('keydown', onKeyDown, true)
    document.addEventListener('focusin', onFocusIn, true)
    document.addEventListener('focusout', onFocusOut, true)
    return () => {
      release?.()
      document.removeEventListener('keydown', onKeyDown, true)
      document.removeEventListener('focusin', onFocusIn, true)
      document.removeEventListener('focusout', onFocusOut, true)
    }
  }, [])

  return <Toaster position="top-center" richColors containerAriaLabel={t('toasts.regionLabel')} />
}
