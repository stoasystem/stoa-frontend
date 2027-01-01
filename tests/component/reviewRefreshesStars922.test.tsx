/**
 * #922: an answer in the review reaches the small stars on the map.
 *
 * Any right answer to an exercise with a skill lights that small star, in the
 * review as in a lesson. The review marked only the skeleton out of date, not
 * the stars read in full, so a star opened before the review still showed the
 * small star unlit after it. Both now go through one hook:
 *
 * - back on the star, its small star is lit and "Review N" is the new count,
 *   whether the answer was given in the review or in the lesson;
 * - the same when the review is over every point, whose cards name none;
 * - the review list on screen is not read again: cards, verdicts and feedback
 *   stay (#264, #457), and the list is dropped on leaving;
 * - the skeleton waits for the map to be back (#503), except for a reply that
 *   lands after the student left: the map may be on screen already.
 */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, render, renderHook, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import type { ReactNode } from 'react'
import { I18nextProvider } from 'react-i18next'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { ReviewSession } from '@/components/practice/ReviewSession'
import { KnowledgeMapSourceProvider } from '@/features/starmap/readModelSource'
import { useStarMapSource, type StarMapRequest } from '@/features/starmap/starMapSource'
import { useSubmitChallengeAnswerMutation } from '@/hooks/practice/useSubmitChallengeAnswerMutation'
import i18n from '@/i18n'
import { getDueReview, getKnowledgeMap, getKnowledgeMapStars, submitChallengeAnswer } from '@/services/practice/practiceApi'
import { practiceQueryKeys } from '@/services/practice/practiceQueryKeys'
import { useAuthStore } from '@/store/authStore'
import type { KnowledgeMapResponse, KnowledgeMapStar, PracticeAnswerResult, ReviewCard } from '@/types/practice'

vi.mock('@/services/practice/practiceApi', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/services/practice/practiceApi')>()),
  getKnowledgeMap: vi.fn(),
  getKnowledgeMapStars: vi.fn(),
  submitChallengeAnswer: vi.fn(),
  getDueReview: vi.fn(),
}))

const getSky = vi.mocked(getKnowledgeMap)
const getStars = vi.mocked(getKnowledgeMapStars)
const getDue = vi.mocked(getDueReview)
const submit = vi.mocked(submitChallengeAnswer)

/** What the server has judged so far: the first right answer lights the small star, each one clears a card. */
let answered: number

function star(): KnowledgeMapStar {
  return {
    unitId: 'far',
    name: 'far',
    nebulaId: 'weit',
    order: 1,
    state: 'in_progress',
    progress: 0,
    unmetExercises: 0,
    reviewDue: 2 - answered,
    recommendation: null,
    x: 0.5,
    y: 0.5,
    skills: [],
    chapter: { lessonCount: 2, lessonsDone: 0, nextLesson: null },
  }
}

function skeleton(): KnowledgeMapResponse {
  return {
    subjectId: 'math',
    galaxies: [{ subjectId: 'math', name: 'Mathematik', lit: 0, total: 1, enrolled: true }],
    nebulae: [{ topicId: 'weit', name: 'Weit', order: 0, subjectId: 'math' }],
    stars: [star()],
    prerequisites: [],
    summary: { lit: 0, total: 1, streakDays: 0, score: 0 },
    view: 'skeleton',
  }
}

function card(challengeId: string): ReviewCard {
  return {
    challengeId,
    lessonId: 'l',
    subjectId: 'math',
    topicId: 'weit',
    prompt: `Question ${challengeId}`,
    options: ['A', 'B'],
    type: 'multiple_choice',
    dueAt: '2026-03-02T09:00:00+00:00',
    lapses: 0,
    reps: 1,
  }
}

function judged(challengeId: string) {
  answered += 1
  return { challengeId, correct: true, feedback: `Right, ${challengeId}!`, attemptsRemaining: 2 } as unknown as PracticeAnswerResult
}

let client: QueryClient

beforeEach(async () => {
  await i18n.changeLanguage('en')
  answered = 0
  client = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } })
  getSky.mockReset().mockImplementation(async () => skeleton())
  getStars.mockReset().mockImplementation(async () => ({
    subjectId: 'math',
    focus: 'far',
    stars: [
      {
        ...star(),
        skills: [{ skillId: 'far--rechnen', name: 'Rechnen', lit: answered > 0 }],
        relation: 'focus',
        prerequisiteUnitIds: [],
        practiceSets: [],
      },
    ],
  }))
  getDue.mockReset().mockResolvedValue({ items: [card('c1'), card('c2')], dueCount: 2, generatedAt: '' })
  submit.mockReset().mockImplementation(async (challengeId) => judged(challengeId))
  useAuthStore.setState({ isAuthenticated: true, user: { id: 'student-1', email: 's@t', name: 'S', role: 'student' } } as never)
})

afterEach(() => {
  useAuthStore.setState({ isAuthenticated: false, user: null } as never)
})

const request = { subjectId: 'math', size: 1000, t: i18n.t, language: 'en', relations: false, longNames: false } as StarMapRequest

/** The map's source, mounted round the whole application as in production, with the star opened once. */
async function starOpened() {
  const { result } = renderHook(() => useStarMapSource(), {
    wrapper: ({ children }: { children: ReactNode }) => (
      <QueryClientProvider client={client}>
        <KnowledgeMapSourceProvider>{children}</KnowledgeMapSourceProvider>
      </QueryClientProvider>
    ),
  })
  const shown = () => {
    const far = result.current.read(request).stars[0]
    return { reviewDue: far.reviewDue, lit: far.skills[0]?.lit }
  }
  /** The route on arrival, on this star: what is out of date is read again. */
  const open = () =>
    act(async () => {
      result.current.arrive?.()
      result.current.focus?.({ subjectId: 'math', unitId: 'far' })
    })
  await waitFor(() => expect(result.current.status).toBe('success'))
  await open()
  await waitFor(() => expect(shown()).toEqual({ reviewDue: 2, lit: false }))
  return { shown, open }
}

function openReview(unitId?: string) {
  return render(
    <I18nextProvider i18n={i18n}>
      <QueryClientProvider client={client}>
        <ReviewSession unitId={unitId} />
      </QueryClientProvider>
    </I18nextProvider>,
  )
}

async function answerCard() {
  await userEvent.click(await screen.findByRole('radio', { name: 'A' }))
  await userEvent.click(screen.getByRole('button', { name: 'Check answer' }))
}

describe('back on the map after an answer (#922)', () => {
  it.each([
    ['one point', 'far'],
    ['every point', undefined],
  ])('shows the small star lit and the new count after a review of %s', async (_, unitId) => {
    const map = await starOpened()
    const review = openReview(unitId)
    await answerCard()
    await screen.findByText('Right, c1!')
    review.unmount()

    await map.open()
    await waitFor(() => expect(map.shown()).toEqual({ reviewDue: 1, lit: true }))
  })

  it('shows the same after the lesson', async () => {
    const map = await starOpened()
    const lesson = renderHook(() => useSubmitChallengeAnswerMutation({ unitId: 'far' }), {
      wrapper: ({ children }: { children: ReactNode }) => <QueryClientProvider client={client}>{children}</QueryClientProvider>,
    })
    await act(async () => {
      await lesson.result.current.mutateAsync({ challengeId: 'c1', payload: { answer: 'A' } })
    })
    lesson.unmount()

    await map.open()
    await waitFor(() => expect(map.shown()).toEqual({ reviewDue: 1, lit: true }))
  })

  it('reads the sky again when the reply lands after the student is back on the map', async () => {
    let land!: () => void
    submit.mockImplementation((challengeId) => new Promise((resolve) => (land = () => resolve(judged(challengeId)))))
    const map = await starOpened()
    const review = openReview('far')
    await answerCard()
    review.unmount()
    await map.open()
    expect(map.shown()).toEqual({ reviewDue: 2, lit: false })

    await act(async () => land())
    await waitFor(() => expect(map.shown()).toEqual({ reviewDue: 1, lit: true }))
  })
})

describe('the review on screen (#922)', () => {
  it('keeps its cards and verdicts, reads neither its list nor the skeleton again, and drops the list on leaving', async () => {
    await starOpened()
    const skyReads = getSky.mock.calls.length
    const starReads = getStars.mock.calls.length
    // Read again, the server would leave the answered card out.
    getDue.mockResolvedValueOnce({ items: [card('c1'), card('c2')], dueCount: 2, generatedAt: '' })
    getDue.mockResolvedValue({ items: [card('c2')], dueCount: 1, generatedAt: '' })
    const review = openReview('far')
    await answerCard()
    await screen.findByText('Right, c1!')
    // The answer's own read has gone out and landed, so any other would have too.
    await waitFor(() => expect(getStars).toHaveBeenCalledTimes(starReads + 1))
    await waitFor(() => expect(client.isFetching()).toBe(0))

    expect(getDue).toHaveBeenCalledTimes(1)
    expect(getSky).toHaveBeenCalledTimes(skyReads)
    const queue = within(screen.getByRole('navigation')).getAllByRole('button')
    expect(queue.map((item) => item.getAttribute('data-review-queue-item'))).toEqual(['right', 'open'])

    await userEvent.click(screen.getByRole('button', { name: 'Next question' }))
    await answerCard()
    await screen.findByText('Right, c2!')
    // Only the card shown and the next are built (#969): back on the first, its verdict is restored.
    await userEvent.click(within(screen.getByRole('navigation')).getAllByRole('button')[0])
    expect(screen.getByText('Right, c1!')).toBeInTheDocument()
    expect(getDue).toHaveBeenCalledTimes(1)

    review.unmount()
    expect(client.getQueryData(practiceQueryKeys.reviewDue('far'))).toBeUndefined()
  })
})
