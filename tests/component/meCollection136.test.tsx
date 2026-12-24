/**
 * A student's constellation collection (card 136; since card 137 the album of
 * the 70 constellations; since card 138 its own page, /me/album): the
 * constellations almost collected and a badge for every constellation of every
 * subject, the subjects not taken marked as such, read from the sky the map
 * reads. /me and /me/album switch between them with two links in the header.
 * Every other role keeps the light /me without either.
 */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen, within } from '@testing-library/react'
import type { ReactNode } from 'react'
import { I18nextProvider } from 'react-i18next'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { StarMap } from '@/features/starmap/model/starMap'
import { StarMapSourceContext, type StarMapSource } from '@/features/starmap/starMapSource'
import i18n from '@/i18n'
import enCommon from '@/i18n/locales/en/common.json'
import enStarmap from '@/i18n/locales/en/starmap.json'
import { MeAlbumPage } from '@/pages/me/MeAlbumPage'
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
const integers = unitsOf('math-counting-to-1000')
// Numbers collected, Fractions and decimals 2 of 7, the rest of mathematics and physics untouched.
const SKY = sky137({ ...lightFirst('math-counting-to-1000', integers.length), ...lightFirst('math-fractions-decimals', 2) })

function openMe(role: UserRole, map: StarMap = SKY, status: StarMapSource['status'] = 'success', path = '/me/album') {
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
          <MemoryRouter initialEntries={[path]}>
            <Routes>
              <Route path="/me" element={<MePage />} />
              <Route path="/me/album" element={<MeAlbumPage />} />
            </Routes>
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

describe('the student’s constellation album (cards 136, 137, 138)', () => {
  it('lists the subjects taken first, then the others marked as not taken, and counts only the taken', () => {
    openMe('student')
    const album = screen.getByRole('region', { name: c.title })
    const subjects = album.querySelectorAll<HTMLElement>('[data-collection-subject]')
    expect([...subjects].map((node) => node.dataset.collectionSubject)).toEqual(['math', 'physics', 'english', 'german'])
    expect(subjects[0].querySelector('[data-planet]')).toHaveAttribute('data-planet', 'saturn')
    expect(within(album).getAllByLabelText('Mathematics: 1 of 29 constellations collected').length).toBeGreaterThan(0)
    // The tag only on the two not taken, each in its own subject's block.
    const tagged = [...subjects].filter((node) => within(node).queryByText(enStarmap.collection138.notTaken))
    expect(tagged.map((node) => node.dataset.collectionSubject)).toEqual(['english', 'german'])
    // Math 29 and physics 10: 39, as the home's sun counts, not the 70 of every subject.
    expect(within(album).getByLabelText('1 of 39 constellations collected')).toBeInTheDocument()
    // 卡 139：「全部」与页头同一口径；未选修的另起一组，不计数。
    expect(within(album).getByRole('heading', { level: 2, name: c.all.replace('{{count}}', '39') })).toBeInTheDocument()
    const others = album.querySelector<HTMLElement>('[data-collection-subjects="others"]')!
    expect([...others.querySelectorAll<HTMLElement>('[data-collection-subject]')].map((node) => node.dataset.collectionSubject)).toEqual(['english', 'german'])
    expect(within(album).getByRole('heading', { level: 2, name: enStarmap.collection139.others })).toBeInTheDocument()
  })

  it('draws a badge for every constellation of every subject, and opens the collected one’s close view', () => {
    openMe('student')
    const cells = document.querySelectorAll<HTMLAnchorElement>('[data-collection-cell]')
    expect(cells).toHaveLength(70)
    // A subject not taken still shows its badges, not dimmed as a whole.
    expect(document.querySelectorAll('[data-collection-wall="english"] [data-collection-cell]').length).toBeGreaterThan(0)
    expect(document.querySelector('[data-collection-subject="english"]')).not.toHaveStyle({ opacity: '0.7' })
    const numbers = document.querySelector('[data-collection-cell="math-counting-to-1000"]')!
    expect(numbers.querySelector('[data-collection-badge]')).toHaveAttribute('data-state', 'done')
    expect(numbers).toHaveAttribute('href', '/map/math/cluster/math-counting-to-1000')
    const fractions = document.querySelector('[data-collection-cell="math-fractions-decimals"]')!
    expect(fractions.querySelector('[data-collection-badge]')).toHaveAttribute('data-state', 'started')
    expect(fractions.querySelector('[data-collection-ring]')).not.toBeNull()
    expect(fractions.getAttribute('href')).toBe(`/map/math/cluster/math-fractions-decimals?star=${unitsOf('math-fractions-decimals')[2]}`)
  })

  it('puts the almost collected first, each with a text link, never a gold button', () => {
    openMe('student')
    const near = [...document.querySelectorAll<HTMLElement>('[data-collection-near]')]
    expect(near[0].dataset.collectionNear).toBe('math-fractions-decimals')
    expect(screen.getByRole('heading', { name: c.nearly })).toBeInTheDocument()
    expect(within(near[0]).getByText('3 stars to go')).toBeInTheDocument()
    for (const card of near) expect(card.querySelector('[data-collection-go]')?.className).toContain('collection-link')
  })

  it('writes no explanations (card 139 follow-up): no lead under the title; the group headings are for a screen reader only', () => {
    openMe('student')
    const album = screen.getByRole('region', { name: c.title })
    expect('lead' in c).toBe(false)
    expect(album.querySelector('p')).toBeNull()
    for (const name of [c.nearly, c.all.replace('{{count}}', '39'), enStarmap.collection139.others]) {
      expect(within(album).getByRole('heading', { level: 2, name }).className, name).toBe('sr-only')
    }
    // The not-taken group set off by a line, not by a heading in sight.
    expect(album.querySelector('[data-collection-subjects="others"]')!.className).toContain('border-t')
  })

  // Card 140: prerequisites only suggest; a constellation waits on its parent in the subject's tree.
  it('names the starting star of a constellation not started, and where to go first when its parent is not collected', () => {
    const motion = unitsOf('physics-motion-energy')
    const forcesUnits = unitsOf('physics-forces')
    const waiting = Object.fromEntries(forcesUnits.map((u) => [u, { unlitPrerequisiteIds: [motion[0]] }]))
    openMe('student', sky137(waiting))
    // Nothing started: the album's empty state says where to start and names the first star.
    expect(screen.getByRole('heading', { name: enStarmap.emptyStates.album.start })).toBeInTheDocument()
    expect(document.querySelector('[data-album-first="math-counting-to-1000"]')).toHaveTextContent(`Start with Star ${unitsOf('math-counting-to-1000')[0]}`)
    // A root constellation: its stars' unlit prerequisites do not send it elsewhere.
    const forces = document.querySelector('[data-collection-cell="physics-forces"]')!
    expect(forces.querySelector('[data-collection-blocked]')).toBeNull()
    expect(forces.getAttribute('href')).toBe(`/map/physics/cluster/physics-forces?star=${forcesUnits[0]}`)
    const motionCell = document.querySelector('[data-collection-cell="physics-motion-energy"]')!
    expect(motionCell.querySelector('[data-collection-blocked]')?.textContent).toBe(`First ${enStarmap.regions137.constellations.Sge}`)
    expect(motionCell.getAttribute('href')).toBe(`/map/physics/cluster/physics-forces?star=${forcesUnits[0]}`)
  })

  it('puts the student’s page on the sky', () => {
    openMe('student')
    expect(layout.surface).toBe('sky')
    const surface = screen.getByRole('region', { name: c.title }).closest('[data-review-surface]')
    expect(surface).toHaveAttribute('data-surface', 'sky')
  })

  it('says so when the sky cannot be read, and still links to the settings', () => {
    openMe('student', SKY, 'error')
    expect(screen.getByText(enCommon.me136.failed)).toBeInTheDocument()
    expect(screen.getByRole('link', { name: enCommon.me.profile.heading })).toHaveAttribute('href', '/me')
  })
})

describe('switching between the collection and the profile (card 138)', () => {
  const tabs = () => screen.getByRole('navigation', { name: enCommon.studentRoutes.me.title })

  it('marks the collection as the page open on /me/album', () => {
    openMe('student')
    const album = within(tabs()).getByRole('link', { name: c.title })
    expect(album).toHaveAttribute('href', '/me/album')
    expect(album).toHaveAttribute('aria-current', 'page')
    expect(within(tabs()).getByRole('link', { name: enCommon.me.profile.heading })).not.toHaveAttribute('aria-current')
  })

  it('shows the settings on /me without the collection, the profile marked as open', () => {
    openMe('student', SKY, 'success', '/me')
    expect(screen.queryByRole('region', { name: c.title })).not.toBeInTheDocument()
    expect(screen.getByRole('heading', { name: enCommon.me.language.heading })).toBeInTheDocument()
    expect(within(tabs()).getByRole('link', { name: enCommon.me.profile.heading })).toHaveAttribute('aria-current', 'page')
    expect(within(tabs()).getByRole('link', { name: c.title })).not.toHaveAttribute('aria-current')
  })

  it('names the student and their role in the header', () => {
    openMe('student')
    expect(screen.getByText('Lina Meier')).toBeInTheDocument()
    expect(document.querySelector('[data-me-role]')?.textContent).toBe(enCommon.roles.student)
  })

  it('is not on an administrator’s /me, which stays light, with no collection and no switch', () => {
    openMe('admin', SKY, 'success', '/me')
    expect(screen.queryByRole('region', { name: c.title })).not.toBeInTheDocument()
    expect(screen.queryByRole('navigation', { name: enCommon.studentRoutes.me.title })).not.toBeInTheDocument()
    expect(layout.surface).toBe('light')
    expect(document.querySelector('[data-review-surface]')).toBeNull()
  })
})
