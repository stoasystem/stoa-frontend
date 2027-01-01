/**
 * The toasts' region (#994). Its name was sonner's English "Notifications" in
 * every language, and for the four seconds a toast was up, Tab from the page's
 * last control went into the toast and back again: sonner sends focus back to
 * where it came from whenever it leaves the toasts, wherever it was going.
 */
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { I18nextProvider } from 'react-i18next'
import { toast } from 'sonner'
import { afterEach, describe, expect, it } from 'vitest'
import i18n from '@/i18n'
import { AppToaster } from '@/app/providers/AppToaster'

function renderToaster() {
  return render(
    <I18nextProvider i18n={i18n}>
      <button type="button">Last on the page</button>
      <input aria-label="Elsewhere" />
      <AppToaster />
    </I18nextProvider>,
  )
}

async function showToast(duration?: number) {
  act(() => {
    toast('Saved', { action: { label: 'Undo', onClick: () => {} }, duration })
  })
  return screen.findByRole('button', { name: 'Undo' })
}

afterEach(async () => {
  act(() => toast.dismiss())
  // sonner keeps its toasts between tests until they have gone.
  await waitFor(() => expect(document.querySelector('[data-sonner-toast]')).toBeNull())
  await i18n.changeLanguage('en')
})

describe('the toasts region', () => {
  it.each([
    ['de', 'Meldungen'],
    ['en', 'Messages'],
    ['fr', 'Messages'],
    ['it', 'Messaggi'],
  ])('is named in the reader’s language (%s)', async (language, name) => {
    await i18n.changeLanguage(language)
    renderToaster()
    await showToast()
    const region = screen.getByRole('region')
    expect(region.getAttribute('aria-label')).toMatch(new RegExp(`^${name}\\b`))
    expect(region.getAttribute('aria-label')).not.toMatch(/Notifications/)
  })
})

describe('focus leaving a toast', () => {
  it('goes on with Tab, not back to the control before the toast', async () => {
    renderToaster()
    const last = screen.getByRole('button', { name: 'Last on the page' })
    const undo = await showToast()
    last.focus()
    undo.focus()
    expect(document.activeElement).toBe(undo)

    // Tab past the end of the page: focus goes to the browser, no element gets it.
    fireEvent.keyDown(undo, { key: 'Tab' })
    act(() => undo.blur())

    expect(document.activeElement).not.toBe(last)
  })

  it('stays where the reader put it with a click', async () => {
    renderToaster()
    const last = screen.getByRole('button', { name: 'Last on the page' })
    const elsewhere = screen.getByRole('textbox', { name: 'Elsewhere' })
    const undo = await showToast()
    last.focus()
    undo.focus()

    act(() => elsewhere.focus())

    expect(document.activeElement).toBe(elsewhere)
  })

  // Stopping the focusout before sonner saw it left sonner holding the control
  // focus came from: when the toast went, focus jumped from the field the
  // reader was typing in back to that control (review of #1024).
  it('stays in the field it went to when the toast then times out', async () => {
    renderToaster()
    const last = screen.getByRole('button', { name: 'Last on the page' })
    const elsewhere = screen.getByRole('textbox', { name: 'Elsewhere' })
    const undo = await showToast(100)
    last.focus()
    undo.focus()
    act(() => elsewhere.focus())

    await waitFor(() => expect(screen.queryByRole('button', { name: 'Undo' })).toBeNull(), { timeout: 3000 })

    expect(document.activeElement).toBe(elsewhere)
  })

  it('stays where Tab took it when the toast then times out', async () => {
    renderToaster()
    const last = screen.getByRole('button', { name: 'Last on the page' })
    const undo = await showToast(100)
    last.focus()
    undo.focus()
    fireEvent.keyDown(undo, { key: 'Tab' })
    act(() => undo.blur())

    await waitFor(() => expect(screen.queryByRole('button', { name: 'Undo' })).toBeNull(), { timeout: 3000 })

    expect(document.activeElement).not.toBe(last)
  })

  it('still comes back when the focused toast goes away', async () => {
    renderToaster()
    const last = screen.getByRole('button', { name: 'Last on the page' })
    const undo = await showToast()
    last.focus()
    undo.focus()

    // Escape closes it; focus has nowhere to go, so sonner puts it back.
    act(() => undo.blur())

    expect(document.activeElement).toBe(last)
  })
})
