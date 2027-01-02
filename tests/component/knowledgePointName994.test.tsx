/**
 * A knowledge point's tab and arrival say its own name (#994): every one was
 * "Knowledge point · STOA", and the move to it announced "Knowledge point".
 * The name is the star's, once the sky is read; the arrival waits for it, so
 * what is said and what the tab shows are the same, said once.
 */
import { act, fireEvent, render, screen } from '@testing-library/react'
import type { ReactNode } from 'react'
import { I18nextProvider } from 'react-i18next'
import { Link, MemoryRouter, Route, Routes } from 'react-router-dom'
import { beforeEach, describe, expect, it } from 'vitest'
import { PageTitle } from '@/app/router/AppRoutes'
import { RouteArrival } from '@/app/router/RouteArrival'
import { pageRoutes } from '@/app/router/routeManifest'
import { StarMapSourceContext, type StarMapReadStatus, type StarMapSource } from '@/features/starmap/starMapSource'
import i18n from '@/i18n'
import { KnowledgePointName } from '@/pages/map/knowledgePointName'

function source(status: StarMapReadStatus): StarMapSource {
  return {
    demo: false,
    status,
    read: () => ({ stars: status === 'success' ? [{ unitId: 'u-1', name: 'Adding fractions' }] : [] }) as never,
  }
}

function Sky({ status, children }: { status: StarMapReadStatus; children: ReactNode }) {
  return <StarMapSourceContext.Provider value={source(status)}>{children}</StarMapSourceContext.Provider>
}

function app(status: StarMapReadStatus) {
  return (
    <I18nextProvider i18n={i18n}>
      <Sky status={status}>
        <MemoryRouter initialEntries={['/']}>
          <RouteArrival>
            <Routes>
              <Route
                path="/"
                element={
                  <main>
                    <h1>Home</h1>
                    <Link to="/map/math/t-1/u-1">Open the point</Link>
                    <Link to="/map/math/cluster/t-1?star=u-1">Open it from search</Link>
                    <Link to="/map/math/cluster/t-1">Open the planet</Link>
                  </main>
                }
              />
              <Route
                path="/map/:subjectId/:topicId/:unitId"
                element={
                  <>
                    <PageTitle titleKey="studentRoutes.unit.title" namedByPage />
                    <KnowledgePointName />
                    <main>
                      <h1>Maths</h1>
                    </main>
                  </>
                }
              />
              <Route
                path="/map/:subjectId/cluster/:clusterId"
                element={
                  <>
                    <PageTitle titleKey="studentRoutes.cluster.title" namedByPage />
                    <KnowledgePointName />
                    <main>
                      <h1>Maths</h1>
                    </main>
                  </>
                }
              />
            </Routes>
          </RouteArrival>
        </MemoryRouter>
      </Sky>
    </I18nextProvider>
  )
}

const announced = () => document.querySelector('[data-route-announcer]')?.textContent ?? ''

beforeEach(async () => {
  await i18n.changeLanguage('en')
})

describe('a knowledge point', () => {
  it('is named by the page', () => {
    const route = pageRoutes.find((entry) => entry.path === '/map/:subjectId/:topicId/:unitId')
    expect(route?.namedByPage).toBe(true)
  })

  it('says its own name on arrival, once, and puts it in the tab', async () => {
    render(app('success'))
    fireEvent.click(screen.getByRole('link', { name: 'Open the point' }))
    await act(async () => {})

    expect(announced()).toBe('Adding fractions')
    expect(document.title).toBe('Adding fractions · STOA')
  })

  it('waits while the sky is read, and names itself once it is', async () => {
    const view = render(app('pending'))
    fireEvent.click(screen.getByRole('link', { name: 'Open the point' }))
    await act(async () => {})
    expect(announced()).toBe('')

    view.rerender(app('success'))
    await act(async () => {})

    expect(announced()).toBe('Adding fractions')
    expect(document.title).toBe('Adding fractions · STOA')
  })
})

// The home button, the search and the carousel open a star on its planet's
// address, `/map/:subject/cluster/:id?star=<unit>`: named by the star too, and
// "Planet" when no star is open.
describe('a star opened on its planet', () => {
  it('is named by the page', () => {
    const route = pageRoutes.find((entry) => entry.path === '/map/:subjectId/cluster/:clusterId')
    expect(route?.namedByPage).toBe(true)
  })

  it('says the star’s name on arrival and puts it in the tab', async () => {
    render(app('success'))
    fireEvent.click(screen.getByRole('link', { name: 'Open it from search' }))
    await act(async () => {})

    expect(announced()).toBe('Adding fractions')
    expect(document.title).toBe('Adding fractions · STOA')
  })

  it('keeps the planet’s name when no star is open', async () => {
    render(app('success'))
    fireEvent.click(screen.getByRole('link', { name: 'Open the planet' }))
    await act(async () => {})

    expect(announced()).toBe('Planet')
    expect(document.title).toBe('Planet · STOA')
  })
})
