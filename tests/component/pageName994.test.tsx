/**
 * A lesson's tab and arrival say the lesson's own name (#994): every lesson
 * was "Lesson · STOA", and the move to it announced "Lesson". The route names
 * the page until the page knows its name; the arrival waits for that name, so
 * what is said and what the tab shows are the same.
 */
import { act, fireEvent, render, screen } from '@testing-library/react'
import { useState } from 'react'
import { I18nextProvider } from 'react-i18next'
import { Link, MemoryRouter, Route, Routes } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { PageTitle } from '@/app/router/AppRoutes'
import { RouteArrival, usePageName } from '@/app/router/RouteArrival'
import i18n from '@/i18n'

let setName: (name: string | null | undefined) => void = () => {}

function Lesson() {
  const [name, set] = useState<string | null | undefined>(undefined)
  setName = set
  usePageName(name)
  return (
    <main>
      <h1>{name ?? '…'}</h1>
    </main>
  )
}

function openHome() {
  return render(
    <I18nextProvider i18n={i18n}>
      <MemoryRouter initialEntries={['/']}>
        <RouteArrival>
          <Routes>
            <Route
              path="/"
              element={
                <main>
                  <h1>Home</h1>
                  <Link to="/lesson">Open lesson</Link>
                </main>
              }
            />
            <Route
              path="/lesson"
              element={
                <>
                  <PageTitle titleKey="studentRoutes.lesson.title" namedByPage />
                  <Lesson />
                </>
              }
            />
          </Routes>
        </RouteArrival>
      </MemoryRouter>
    </I18nextProvider>,
  )
}

const announced = () => document.querySelector('[data-route-announcer]')?.textContent ?? ''

beforeEach(async () => {
  await i18n.changeLanguage('en')
})

afterEach(() => {
  vi.useRealTimers()
})

describe('a page that names itself', () => {
  it('waits for its name, then says it and puts it in the tab', async () => {
    openHome()
    fireEvent.click(screen.getByRole('link', { name: 'Open lesson' }))
    await act(async () => {})

    expect(announced()).toBe('')
    expect(document.title).toBe('Lesson · STOA')

    act(() => setName('Adding fractions'))
    await act(async () => {})

    expect(announced()).toBe('Adding fractions')
    expect(document.title).toBe('Adding fractions · STOA')
  })

  it('says the route’s name when it has none of its own', async () => {
    openHome()
    fireEvent.click(screen.getByRole('link', { name: 'Open lesson' }))
    await act(async () => {})

    act(() => setName(null))
    await act(async () => {})

    expect(announced()).toBe('Lesson')
    expect(document.title).toBe('Lesson · STOA')
  })

  it('does not wait for ever', async () => {
    vi.useFakeTimers()
    openHome()
    fireEvent.click(screen.getByRole('link', { name: 'Open lesson' }))
    await act(async () => {})
    expect(announced()).toBe('')

    await act(async () => {
      vi.advanceTimersByTime(5000)
    })

    expect(announced()).toBe('Lesson')
  })
})
