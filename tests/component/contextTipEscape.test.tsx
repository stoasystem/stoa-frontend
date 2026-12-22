/**
 * Escape waves a contextual tip away from the moment it shows. The listener
 * used to go on a beat after the tip was on screen: an Escape in between was
 * lost to the tip and went to the map (twice a failed CI run, 2026-12-22).
 */
import { render, waitFor } from '@testing-library/react'
import { I18nextProvider } from 'react-i18next'
import { expect, it, vi } from 'vitest'
import { ContextTipBubble } from '@/features/starmap/onboarding/ContextTips'
import i18n from '@/i18n'

it('hears an Escape pressed the moment the tip shows', async () => {
  const onDismiss = vi.fn()
  const pressed = new Promise<void>((resolve) => {
    const watch = new MutationObserver(() => {
      if (!document.querySelector('[data-tip="orderTip"] [data-shown]')) return
      watch.disconnect()
      window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))
      resolve()
    })
    watch.observe(document.body, { subtree: true, childList: true, attributes: true })
  })
  render(
    <I18nextProvider i18n={i18n}>
      <div>
        <button type="button" data-anchor>
          anchor
        </button>
        <ContextTipBubble tip="orderTip" anchor="[data-anchor]" sides={['above']} say={() => 'words'} onDismiss={onDismiss} />
      </div>
    </I18nextProvider>,
  )
  await pressed
  await waitFor(() => expect(onDismiss).toHaveBeenCalledTimes(1))
})
