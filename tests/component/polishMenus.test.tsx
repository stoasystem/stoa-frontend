/**
 * The composer's + menu moves as every other menu does (`src/motion`), in the
 * composer's own surface; and a teacher who removes an available time by
 * keyboard keeps the keyboard's place.
 */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { I18nextProvider } from 'react-i18next'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { Composer } from '@/components/base/Composer'
import { TeacherAvailabilityEditor } from '@/components/teacher/TeacherAvailabilityEditor'
import i18n from '@/i18n'
import { fakeLayout } from '../fakes/layout'

describe('the + menu of the composer', () => {
  let layout: ReturnType<typeof fakeLayout>
  const pass = (ms: number) => act(() => vi.advanceTimersByTimeAsync(ms))
  const copies = () => document.querySelectorAll<HTMLElement>('[data-motion-copy]')

  beforeEach(async () => {
    await i18n.changeLanguage('en')
    layout = fakeLayout({
      '[role=menu], [data-motion-copy]': [20, 500, 260, 110],
      '[data-composer-add]': [20, 620, 34, 34],
    })
  })
  afterEach(() => {
    cleanup()
    layout.restore()
  })

  it('opens out of the +, and what is chosen acts while a copy goes back', async () => {
    const onAttach = vi.fn()
    render(
      <I18nextProvider i18n={i18n}>
        <div data-around>
          <Composer value="" onChange={vi.fn()} onSubmit={vi.fn()} label="Ask" onAttach={onAttach} onPhone={vi.fn()} />
        </div>
      </I18nextProvider>,
    )
    const around = document.querySelector('[data-around]')!
    fireEvent.pointerDown(screen.getByRole('button', { name: 'Add a photo' }), { button: 0, ctrlKey: false })
    await pass(32)
    expect(screen.getByRole('menu')).toHaveAttribute('data-motion-moving')
    // Not in a portal: it takes the colours of the surface the composer is on.
    expect(around).toContainElement(screen.getByRole('menu'))
    await pass(400)
    expect(screen.getByRole('menu')).not.toHaveAttribute('data-motion-moving')

    fireEvent.click(screen.getByRole('menuitem', { name: 'Choose a photo or file' }))
    expect(onAttach).toHaveBeenCalledTimes(1)
    expect(screen.queryByRole('menu')).toBeNull()
    await pass(8)
    expect(copies()).toHaveLength(1)
    expect(around).toContainElement(copies()[0])
    await pass(400)
    expect(copies()).toHaveLength(0)
  })
})

describe('removing an available time', () => {
  const slot = (dayOfWeek: 'monday' | 'tuesday' | 'thursday') => ({ dayOfWeek, startTime: '16:00', endTime: '18:00' })
  const remove = (day: string) => screen.getByRole('button', { name: `Zeitfenster ${day} 16:00–18:00 entfernen` })

  it('leaves the focus on the row in its place, then the one before, then on adding one', async () => {
    await i18n.changeLanguage('de')
    render(
      <I18nextProvider i18n={i18n}>
        <QueryClientProvider client={new QueryClient()}>
          <TeacherAvailabilityEditor
            availability={{ status: null, subjects: [], weeklyAvailability: [slot('monday'), slot('tuesday'), slot('thursday')] }}
          />
        </QueryClientProvider>
      </I18nextProvider>,
    )
    expect(document.body).toHaveFocus()
    remove('Dienstag').focus()
    await userEvent.keyboard('{Enter}')
    expect(remove('Donnerstag')).toHaveFocus()
    await userEvent.keyboard('{Enter}')
    expect(remove('Montag')).toHaveFocus()
    await userEvent.keyboard('{Enter}')
    expect(screen.getByRole('button', { name: i18n.t('teacher:availability.editor.addSlot') })).toHaveFocus()
  })
})
