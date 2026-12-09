/**
 * Card 136: a student's /me opens with their constellation collection, each
 * subject a planet with its stars lit and the topics lit through, read from
 * the sky the map reads. Every other role keeps the light page without it.
 */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen, within } from '@testing-library/react'
import type { ReactNode } from 'react'
import { I18nextProvider } from 'react-i18next'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, describe, expect, it, vi } from 'vitest'
import i18n from '@/i18n'
import enCommon from '@/i18n/locales/en/common.json'
import { MePage } from '@/pages/me/MePage'
import { type CurrentUser, useAuthStore } from '@/store/authStore'
import type { KnowledgeMapResponse } from '@/types/practice'
import type { UserRole } from '@/types/user'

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

const sky = vi.hoisted(() => ({ data: undefined as unknown, isLoading: false, isError: false }))
vi.mock('@/hooks/practice/useKnowledgeMapQuery', () => ({ useKnowledgeMapQuery: () => sky }))

const star = (unitId: string, nebulaId: string, state: 'lit' | 'ready') => ({ unitId, nebulaId, state, name: unitId, order: 0 })

const SKY = {
  subjectId: 'math',
  galaxies: [
    { subjectId: 'math', name: 'Mathematics', lit: 3, total: 4, enrolled: true },
    { subjectId: 'german', name: 'German', lit: 0, total: 2, enrolled: true },
    { subjectId: 'physics', name: 'Physics', lit: 0, total: 9, enrolled: false },
  ],
  nebulae: [
    { topicId: 'brueche', name: 'Fractions', order: 2, subjectId: 'math' },
    { topicId: 'zahlen', name: 'Numbers', order: 1, subjectId: 'math' },
    { topicId: 'leer', name: 'Empty topic', order: 3, subjectId: 'math' },
    { topicId: 'verben', name: 'Verbs', order: 1, subjectId: 'german' },
  ],
  stars: [
    star('z1', 'zahlen', 'lit'),
    star('z2', 'zahlen', 'lit'),
    star('b1', 'brueche', 'lit'),
    star('b2', 'brueche', 'ready'),
    star('v1', 'verben', 'ready'),
  ],
} as unknown as KnowledgeMapResponse

function openMe(role: UserRole) {
  useAuthStore.setState({
    user: { id: 'u-1', name: 'Lina Meier', email: 'lina@example.com', role } as CurrentUser,
    accessToken: 'token',
    isAuthenticated: true,
  })
  render(
    <I18nextProvider i18n={i18n}>
      <QueryClientProvider client={new QueryClient()}>
        <MemoryRouter initialEntries={['/me']}>
          <MePage />
        </MemoryRouter>
      </QueryClientProvider>
    </I18nextProvider>,
  )
}

afterEach(() => {
  useAuthStore.setState({ user: null, accessToken: null, isAuthenticated: false })
  sky.data = undefined
  layout.surface = undefined
})

describe('the student’s constellation collection (card 136)', () => {
  it('lists each enrolled subject with its planet and the topics lit through, in their order', async () => {
    await i18n.changeLanguage('en')
    sky.data = SKY
    openMe('student')

    const collection = screen.getByRole('region', { name: enCommon.me136.heading })
    const subjects = collection.querySelectorAll<HTMLElement>('[data-me-subject]')
    expect([...subjects].map((node) => node.dataset.meSubject)).toEqual(['math', 'german'])

    const math = subjects[0]
    expect(math.querySelector('[data-planet]')).toHaveAttribute('data-planet', 'saturn')
    expect(within(math).getByText('3 of 4 stars lit')).toBeInTheDocument()
    // Only a topic with every star lit, and not one with no stars at all.
    expect([...math.querySelectorAll('[data-me-collected]')].map((node) => node.textContent)).toEqual(['Numbers'])

    const german = subjects[1]
    expect(german.querySelector('[data-planet]')).toHaveAttribute('data-planet', 'mars')
    expect(within(german).getByText(enCommon.me136.empty)).toBeInTheDocument()
  })

  it('puts the student’s page on the sky', () => {
    sky.data = SKY
    openMe('student')
    expect(layout.surface).toBe('sky')
    const surface = screen.getByRole('region', { name: enCommon.me136.heading }).closest('[data-review-surface]')
    expect(surface).toHaveAttribute('data-surface', 'sky')
  })

  it('says so when the sky cannot be read, and keeps the settings', () => {
    sky.isError = true
    openMe('student')
    expect(screen.getByText(enCommon.me136.failed)).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: enCommon.me.language.heading })).toBeInTheDocument()
    sky.isError = false
  })

  it('is not on an administrator’s /me, which stays light', () => {
    sky.data = SKY
    openMe('admin')
    expect(screen.queryByRole('region', { name: enCommon.me136.heading })).not.toBeInTheDocument()
    expect(layout.surface).toBe('light')
    expect(document.querySelector('[data-review-surface]')).toBeNull()
  })
})
