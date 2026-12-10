/**
 * A student's /me opens with their constellation collection (card 136; since
 * card 137 the album of the 41 constellations): the subjects taken, the
 * constellations almost collected, and a badge for every constellation, read
 * from the sky the map reads. Every other role keeps the light page without it.
 */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen, within } from '@testing-library/react'
import type { ReactNode } from 'react'
import { I18nextProvider } from 'react-i18next'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { StarMap } from '@/features/starmap/model/starMap'
import { StarMapSourceContext, type StarMapSource } from '@/features/starmap/starMapSource'
import i18n from '@/i18n'
import enCommon from '@/i18n/locales/en/common.json'
import enStarmap from '@/i18n/locales/en/starmap.json'
import { MePage } from '@/pages/me/MePage'
import { type CurrentUser, useAuthStore } from '@/store/authStore'
import type { UserRole } from '@/types/user'
import { lightFirst, sky137, unitsOf } from '../fakes/constellationSky137'

const layout = vi.hoisted(() => ({ surface: undefined as string | undefined }))
vi.mock('@/layouts/AppLayout', () => ({
  AppLayout: ({ children, surface }: { children: ReactNode; surface?: string }) => {
    layout.surface = surface
    return children
  },
}))
vi.mock('@/features/account/GradeGroup', () => ({ GradeGroup: () => null }))
vi.mock('@/features/account/AnswerStyleGroup', () => ({ AnswerStyleGroup: () => null }))
vi.mock('@/features/account/NotificationPreferencesGroup', () => ({ NotificationPreferencesGroup: () => null }))
vi.mock('@/features/account/VoiceQuestionsGroup', () => ({ VoiceQuestionsGroup: () => null }))
vi.mock('@/features/account/DeleteAccountGroup', () => ({ DeleteAccountGroup: () => null }))

const c = enStarmap.collection137
const integers = unitsOf('math-integers')
// Numbers collected, Fractions 2 of 11, the rest of mathematics and physics untouched.
const SKY = sky137({ ...lightFirst('math-integers', integers.length), ...lightFirst('math-fractions', 2) })

function openMe(role: UserRole, map: StarMap = SKY, status: StarMapSource['status'] = 'success') {
  useAuthStore.setState({
    user: { id: 'u-1', name: 'Lina Meier', email: 'lina@example.com', role } as CurrentUser,
    accessToken: 'token',
    isAuthenticated: true,
  })
  const source: StarMapSource = { read: () => map, demo: false, status }
  render(
    <I18nextProvider i18n={i18n}>
      <QueryClientProvider client={new QueryClient()}>
        <StarMapSourceContext.Provider value={source}>
          <MemoryRouter initialEntries={['/me']}>
            <MePage />
          </MemoryRouter>
        </StarMapSourceContext.Provider>
      </QueryClientProvider>
    </I18nextProvider>,
  )
}

beforeEach(async () => {
  await i18n.changeLanguage('en')
})

afterEach(() => {
  useAuthStore.setState({ user: null, accessToken: null, isAuthenticated: false })
  layout.surface = undefined
  localStorage.clear()
})

describe('the student’s constellation album (cards 136, 137)', () => {
  it('lists the subjects taken in the cycle’s order, with the constellations collected of theirs', () => {
    openMe('student')
    const album = screen.getByRole('region', { name: c.title })
    const subjects = album.querySelectorAll<HTMLElement>('[data-collection-subject]')
    expect([...subjects].map((node) => node.dataset.collectionSubject)).toEqual(['math', 'physics'])
    expect(subjects[0].querySelector('[data-planet]')).toHaveAttribute('data-planet', 'saturn')
    expect(within(album).getAllByLabelText('Mathematics: 1 of 16 constellations collected').length).toBeGreaterThan(0)
    // Math 16 and physics 6: 22, not the 41 of every subject.
    expect(within(album).getByLabelText('1 of 22 constellations collected')).toBeInTheDocument()
  })

  it('draws a badge for every constellation of the subjects taken, and opens the collected one’s close view', () => {
    openMe('student')
    const cells = document.querySelectorAll<HTMLAnchorElement>('[data-collection-cell]')
    expect(cells).toHaveLength(22)
    const numbers = document.querySelector('[data-collection-cell="math-integers"]')!
    expect(numbers.querySelector('[data-collection-badge]')).toHaveAttribute('data-state', 'done')
    expect(numbers).toHaveAttribute('href', '/map/math/cluster/math-integers')
    const fractions = document.querySelector('[data-collection-cell="math-fractions"]')!
    expect(fractions.querySelector('[data-collection-badge]')).toHaveAttribute('data-state', 'started')
    expect(fractions.querySelector('[data-collection-ring]')).not.toBeNull()
    expect(fractions.getAttribute('href')).toBe(`/map/math/cluster/math-fractions?star=${unitsOf('math-fractions')[2]}`)
  })

  it('puts the almost collected first, each with a text link, never a gold button', () => {
    openMe('student')
    const near = [...document.querySelectorAll<HTMLElement>('[data-collection-near]')]
    expect(near[0].dataset.collectionNear).toBe('math-fractions')
    expect(screen.getByRole('heading', { name: c.nearly })).toBeInTheDocument()
    expect(within(near[0]).getByText('9 stars to go')).toBeInTheDocument()
    for (const card of near) expect(card.querySelector('[data-collection-go]')?.className).toContain('collection-link')
  })

  it('names the starting star of a constellation not started, and where to go first when it waits on another', () => {
    const motion = unitsOf('physics-motion-energy')
    const blocked = Object.fromEntries(unitsOf('physics-forces').map((u) => [u, { unlitPrerequisiteIds: [motion[0]] }]))
    openMe('student', sky137(blocked))
    // Nothing started: the section says where to start, and each card names its first star.
    expect(screen.getByRole('heading', { name: c.startHere })).toBeInTheDocument()
    expect(document.querySelector('[data-collection-near="math-integers"] [data-collection-hint]')?.textContent).toBe(`Start at Star ${unitsOf('math-integers')[0]}`)
    const forces = document.querySelector('[data-collection-cell="physics-forces"]')!
    expect(forces.querySelector('[data-collection-blocked]')?.textContent).toBe('First Aquila')
    expect(forces.getAttribute('href')).toBe(`/map/physics/cluster/physics-motion-energy?star=${motion[0]}`)
  })

  it('puts the student’s page on the sky', () => {
    openMe('student')
    expect(layout.surface).toBe('sky')
    const surface = screen.getByRole('region', { name: c.title }).closest('[data-review-surface]')
    expect(surface).toHaveAttribute('data-surface', 'sky')
  })

  it('says so when the sky cannot be read, and keeps the settings', () => {
    openMe('student', SKY, 'error')
    expect(screen.getByText(enCommon.me136.failed)).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: enCommon.me.language.heading })).toBeInTheDocument()
  })

  it('is not on an administrator’s /me, which stays light', () => {
    openMe('admin')
    expect(screen.queryByRole('region', { name: c.title })).not.toBeInTheDocument()
    expect(layout.surface).toBe('light')
    expect(document.querySelector('[data-review-surface]')).toBeNull()
  })
})
