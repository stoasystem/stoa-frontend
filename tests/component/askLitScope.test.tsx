/**
 * The lit card shows in the conversations it is about, not in all of them (#267).
 *
 * The moments lit this session were kept per account, and every thread read
 * them all: after a maths point lit, last week's German conversation ended
 * with "<point> is lit", and so did every other one. A card is now shown only
 * in a conversation about the point's subject that was open in Ask when the
 * point lit, or that was started after it lit.
 */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import i18n from '@/i18n'
import { AskPanel } from '@/features/ask/AskPanel'
import { AskServerProvider } from '@/features/ask/server/askServer'
import { useAskController } from '@/features/ask/useAskController'
import { resetAsk, useAskStore } from '@/store/askStore'
import { useAuthStore } from '@/store/authStore'
import { litMomentsFor, useLitMomentsStore, type LitMoment } from '@/store/litMomentsStore'
import type { StudentProfile } from '@/types/student'
import { createFakeAskServer, type FakeAskServer } from '../fakes/askServer'

/** The server behind Ask, in memory (#571): each test seeds the conversation it opens. */
let server: FakeAskServer

const LIT_AT = '2026-10-18T09:00:00.000Z'
const moment = (conversationId: string | null, subjectId = 'math'): LitMoment => ({
  unitId: 'kp-sine',
  name: 'Sine and cosine',
  subjectId,
  nebulaId: 'trigonometry',
  litAt: LIT_AT,
  conversationId,
})

function conversation(id: string, subject: string, startedAt: string) {
  return {
    id,
    title: 'A conversation',
    subject,
    grade: 'grade_9',
    updatedAt: startedAt,
    messages: [{ id: `${id}-m1`, conversationId: id, role: 'user', content: 'A question', createdAt: startedAt, status: 'completed' }],
  }
}

function Host() {
  const controller = useAskController()
  return <AskPanel controller={controller} layout="panel" subjectId="math" />
}

async function openConversation(data: ReturnType<typeof conversation>, moments: LitMoment[]) {
  server.seed({ conversations: [data as never] })
  useLitMomentsStore.setState({ byOwner: { 'student-a': moments } })
  useAskStore.getState().select('student-a', data.id)
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  render(
    <QueryClientProvider client={client}>
      <MemoryRouter>
        <AskServerProvider value={server}>
          <Host />
        </AskServerProvider>
      </MemoryRouter>
    </QueryClientProvider>,
  )
  await screen.findByText('A question')
}

const card = () => screen.queryByRole('region', { name: i18n.t('chat:ask.lit.label') })

beforeEach(async () => {
  await i18n.changeLanguage('en')
  // Nothing listed: the fake's own default, for a student in year 9.
  server = createFakeAskServer()
  server.profile = { grade: 'grade_9' } as StudentProfile
  useAuthStore.setState({ user: { id: 'student-a' } as never })
})
afterEach(() => {
  vi.clearAllMocks()
  resetAsk()
  useLitMomentsStore.setState({ byOwner: {} })
  useAuthStore.setState({ user: null })
})

describe('the lit card in Ask (#267)', () => {
  it('shows in the conversation that was open when the point lit', async () => {
    await openConversation(conversation('c-open', 'math', '2026-10-18T08:00:00.000Z'), [moment('c-open')])
    expect(card()).not.toBeNull()
  })

  it('does not show in last week’s German conversation', async () => {
    await openConversation(conversation('c-german', 'german', '2026-10-11T08:00:00.000Z'), [moment('c-open')])
    expect(card()).toBeNull()
  })

  it('does not show in an older conversation of the same subject that was not open', async () => {
    await openConversation(conversation('c-old-maths', 'math', '2026-10-11T08:00:00.000Z'), [moment('c-open')])
    expect(card()).toBeNull()
  })

  it('shows in a conversation of its subject started after it lit', async () => {
    await openConversation(conversation('c-new', 'math', '2026-10-18T10:00:00.000Z'), [moment(null)])
    expect(card()).not.toBeNull()
  })
})

describe('which moments a conversation shows', () => {
  const thread = { id: 'c-1', subject: 'math', startedAt: '2026-10-18T08:00:00.000Z' }

  it('matches the subject however the map names it', () => {
    expect(litMomentsFor([moment('c-1', 'subj-math')], thread)).toHaveLength(1)
    expect(litMomentsFor([moment('c-1', 'physics')], thread)).toEqual([])
  })

  it('knows a subject by its German, French or Italian name too (#283–#311 review)', () => {
    for (const [subject, subjectId] of [
      ['Physik', 'physics'],
      ['Deutsch', 'german'],
      ['Englisch', 'english'],
      ['fisica', 'physics'],
      ['Mathématiques', 'math'],
    ]) {
      expect(litMomentsFor([moment('c-1', subjectId)], { ...thread, subject })).toHaveLength(1)
    }
    expect(litMomentsFor([moment('c-1', 'german')], { ...thread, subject: 'Physik' })).toEqual([])
  })

  it('a conversation of no subject shows the moments it lit itself, whatever their subject (stoa-backend#729)', () => {
    const none = { id: 'c-1', subject: null, startedAt: '2026-10-18T10:00:00.000Z' }
    expect(litMomentsFor([moment('c-1', 'physics'), moment('c-1', 'math')], none)).toHaveLength(2)
    // Lit elsewhere before it began: another conversation's, not this one's.
    expect(litMomentsFor([moment(null), moment('c-2')], none)).toEqual([])
  })

  it('shows none while the conversation is still loading', () => {
    expect(litMomentsFor([moment('c-1')], { id: 'c-1', subject: undefined, startedAt: undefined })).toEqual([])
  })

  it('a conversation with no message yet is not one started after it lit', () => {
    expect(litMomentsFor([moment(null)], { ...thread, startedAt: undefined })).toEqual([])
  })
})
