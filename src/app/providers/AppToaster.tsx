import { useEffect } from 'react'
import { useTranslation } from 'react-i18next'
import { Toaster } from 'sonner'

/** How long after a Tab key a focus leaving the toasts counts as that Tab's. */
const TAB_WINDOW_MS = 400

/**
 * The toasts (sonner), named in the reader's language (#994).
 *
 * sonner puts focus back on the element it came from whenever focus leaves
 * the toasts, wherever it was going: Tab past the page's last control went into
 * a toast and, Tab again, straight back to that control, for as long as the
 * toast was up; a click on a field moved focus there and back. The upgrade to
 * 2.0.8 keeps that code. So a focus that leaves for a place of its own -- an
 * element, or the browser after a Tab -- never reaches sonner's handler; one
 * with nowhere to go (the focused toast closed) still does, and comes back.
 */
export function AppToaster() {
  const { t } = useTranslation()

  useEffect(() => {
    let lastTab = -Infinity
    const inToasts = (node: EventTarget | null) => node instanceof Element && node.closest('[data-sonner-toaster]') !== null
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Tab' && inToasts(event.target)) lastTab = performance.now()
    }
    const onFocusOut = (event: FocusEvent) => {
      if (!inToasts(event.target) || inToasts(event.relatedTarget)) return
      const tabbed = performance.now() - lastTab < TAB_WINDOW_MS
      if (event.relatedTarget !== null || tabbed) event.stopPropagation()
    }
    // On the document while capturing: before React's own listener on the root.
    document.addEventListener('keydown', onKeyDown, true)
    document.addEventListener('focusout', onFocusOut, true)
    return () => {
      document.removeEventListener('keydown', onKeyDown, true)
      document.removeEventListener('focusout', onFocusOut, true)
    }
  }, [])

  return <Toaster position="top-center" richColors containerAriaLabel={t('toasts.regionLabel')} />
}
