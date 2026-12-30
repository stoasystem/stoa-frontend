/**
 * The chapter and the practice stage (#50), page by page. The whole chain --
 * from a star on the map through the chapter to a question asked beside an
 * exercise, on real data -- waits for the star map's read model (#48); here
 * the practice API is mocked at `src/services`.
 *
 * - `/chapter/:unitId` is the point's island (#859): the unit's lessons in
 *   their order, with progress;
 * - `/chapter/:unitId/:lessonId` checks an answer with the backend, shows the
 *   feedback, and finishing the lesson moves the chapter's progress on;
 * - Ask beside the stage sends which exercise is on screen as the structured
 *   `practiceContext` (#56): three ids, and no word of the exercise;
 * - 「问这段」 shows by a selection and hands the passage to Ask as `quote`;
 * - the keyboard can do all of it, and a star's jump is a crossfade under
 *   reduced motion.
 */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { I18nextProvider } from 'react-i18next'
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { useAskQuoteStore } from '@/features/ask/practiceContext'
import { backToCard, backToConstellation } from '@/features/chapter/chapterFrom'
import { chipTop } from '@/features/chapter/QuoteSelection'
import { StarCard } from '@/features/starmap/components/StarCard'
import { skyMap } from './starmapHarness'
import i18n from '@/i18n'
import { ChapterPage, LessonStagePage } from '@/pages/chapter/ChapterPages'
import { ApiError } from '@/services/api/httpClient'
import { createConversation, getConversation, getConversations } from '@/services/chat/chatApi'
import { getGenerationProgress, streamConversationMessage } from '@/services/chat/chatStreamApi'
import {
  completePracticeLesson,
  getCurriculumCatalog,
  getKnowledgeMap,
  getPracticeLesson,
  getPracticeHint,
  getPracticeRoadmap,
  submitChallengeAnswer,
} from '@/services/practice/practiceApi'
import { KNOWLEDGE_MAP_KEY } from '@/hooks/practice/useKnowledgeMapQuery'
import { resetAsk, useAskStore } from '@/store/askStore'
import { type CurrentUser, useAuthStore } from '@/store/authStore'
import type { KnowledgeMapResponse, PracticeLesson, PracticeRoadmap, RoadmapLessonStatus } from '@/types/practice'

vi.mock('@/services/analytics/analyticsClient', () => ({ trackEvent: vi.fn() }))
vi.mock('@/hooks/notifications/useNotificationsQuery', () => ({
  useNotificationsQuery: () => ({ data: { items: [] }, isLoading: false, isError: false }),
  useUnreadNotificationCountQuery: () => ({ data: 0 }),
  useMarkNotificationReadMutation: () => ({ mutate: vi.fn(), isPending: false }),
  useArchiveNotificationMutation: () => ({ mutate: vi.fn(), isPending: false }),
}))
vi.mock('@/hooks/notifications/useRealtimeNotifications', () => ({
  useRealtimeNotifications: () => ({ status: 'disabled' }),
}))
vi.mock('@/services/chat/chatApi', () => ({
  getConversations: vi.fn(async () => ({ items: [] })),
  getConversation: vi.fn(),
  createConversation: vi.fn(),
}))
vi.mock('@/services/chat/chatStreamApi', () => ({
  streamConversationMessage: vi.fn(),
  getGenerationProgress: vi.fn(),
}))
vi.mock('@/services/teacherHelp/teacherHelpApi', () => ({
  getTeacherAvailability: vi.fn(async () => ({ online: true, availableTeachers: 2 })),
  getTeacherHelpRequest: vi.fn(async () => {
    throw new ApiError('never escalated', { status: 404 })
  }),
  createTeacherHelpRequest: vi.fn(),
}))
vi.mock('@/services/student/studentApi', () => ({
  getStudentProfile: vi.fn(async () => ({ grade: '8', primarySubjects: ['physics'] })),
  // The shell reads the usage period for its reminder (#616); not what this is about: years away.
  getStudentEntitlement: vi.fn(async () => ({
    effectivePlan: 'basic',
    newUsageAllowed: true,
    teacherSupportIncluded: true,
    usagePeriod: { endsAt: '2099-12-31', state: 'active', daysLeft: 9999, paidBy: 'parent' },
    renewalContactEmail: 'info@stoaedu.ch',
  })),
}))
vi.mock('@/services/learning/memoryApi', () => ({
  getMyMemorySummary: vi.fn(async () => ({ recommendations: [], weakTopics: [] })),
}))
vi.mock('@/services/practice/practiceApi', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/services/practice/practiceApi')>()),
  getCurriculumCatalog: vi.fn(),
  getKnowledgeMap: vi.fn(),
  getPracticeRoadmap: vi.fn(),
  getPracticeLesson: vi.fn(),
  submitChallengeAnswer: vi.fn(),
  completePracticeLesson: vi.fn(),
  getPracticeHint: vi.fn(async () => ({ challengeId: 'ch-1', hintAvailable: true, hint: 'Take 5 from both sides.' })),
}))

// ---------------------------------------------------------------------------
// The backend, as far as these pages ask it
// ---------------------------------------------------------------------------

const LESSONS = [
  { id: 'l-1', title: 'What an equation says', order: 1, exercises: 2 },
  { id: 'l-2', title: 'Balancing both sides', order: 2, exercises: 2 },
  { id: 'l-3', title: 'Equations with brackets', order: 3, exercises: 4 },
]
let completed: Set<string>
/** The lessons that only deepen the point, as the roadmap marks them. */
let extensions: string[] = []

function statusOf(id: string): RoadmapLessonStatus {
  if (completed.has(id)) return 'completed'
  const current = LESSONS.find((lesson) => !completed.has(lesson.id))
  return current?.id === id ? 'current' : 'available'
}

function roadmap(): PracticeRoadmap {
  // Served out of order: the chapter puts them in theirs.
  const served = [LESSONS[1], LESSONS[2], LESSONS[0]]
  return {
    subjectId: 'physics',
    topicId: 'algebra',
    gradeLevel: '8',
    topic: { id: 'algebra', subjectId: 'physics', gradeLevel: '8', title: 'Algebra', description: '', progress: 0 },
    progress: 0,
    units: [
      {
        id: 'u-5',
        title: 'Linear equations',
        description: '',
        order: 2,
        lessons: served.map((lesson) => ({
          id: lesson.id,
          title: lesson.title,
          order: lesson.order,
          status: statusOf(lesson.id),
          estimatedMinutes: 10,
          subjectId: 'physics',
          gradeLevel: '8',
          topicId: 'algebra',
          unitId: 'u-5',
          challengeCount: lesson.exercises,
          ...(extensions.includes(lesson.id) ? { extension: true as const } : {}),
        })),
      },
    ],
  }
}

/** The knowledge point as the star map has it: lit, and what it waits on, is said here, not by the lessons. */
let star: {
  state: KnowledgeMapResponse['stars'][number]['state']
  unmetExercises: number
  unlitPrerequisiteIds?: string[]
}

/** The point `u-5` builds on in the tests that say it waits: in the sky beside it, not lit. */
const FRACTIONS: KnowledgeMapResponse['stars'][number] = {
  unitId: 'u-1',
  name: 'Fractions',
  nebulaId: 'algebra',
  order: 1,
  state: 'ready',
  unmetExercises: 0,
  progress: 0,
  reviewDue: 0,
  recommendation: null,
  x: 0,
  y: 0,
  skills: [],
  chapter: { lessonCount: 2, lessonsDone: 0, nextLesson: null },
  unlitPrerequisiteIds: [],
}

function knowledgeMap(): KnowledgeMapResponse {
  return {
    subjectId: 'physics',
    galaxies: [{ subjectId: 'physics', name: 'Physics', lit: 0, total: 1, enrolled: true }],
    nebulae: [{ topicId: 'algebra', name: 'Algebra', order: 1, subjectId: 'physics' }],
    stars: [
      {
        unitId: 'u-5',
        name: 'Linear equations',
        nebulaId: 'algebra',
        order: 2,
        ...star,
        progress: 0,
        reviewDue: 0,
        recommendation: null,
        x: 0,
        y: 0,
        skills: [],
        chapter: { lessonCount: 3, lessonsDone: completed.size, nextLesson: null },
      },
      ...(star.unlitPrerequisiteIds?.includes(FRACTIONS.unitId) ? [FRACTIONS] : []),
    ],
    prerequisites: [],
    summary: { lit: star.state === 'lit' ? 1 : 0, total: 1, streakDays: 0, score: 0 },
  }
}

const catalog = {
  subjects: [],
  topics: [],
  units: [
    { id: 'u-5', subjectId: 'physics', gradeLevel: '8', topicId: 'algebra', title: 'Linear equations', description: '', rolloutState: 'active' as const, order: 2 },
  ],
  lessons: LESSONS.map((lesson) => ({
    id: lesson.id,
    subjectId: 'physics',
    gradeLevel: '8',
    unitId: 'u-5',
    topicId: 'algebra',
    title: lesson.title,
    objective: '',
    difficulty: 'practice',
    estimatedMinutes: 10,
    rolloutState: 'active' as const,
    exerciseCount: lesson.exercises,
    source: 'test',
  })),
  rolloutSubjects: ['physics'],
  includePreview: false,
  source: 'test',
}

const challenge = (id: string, rest: Partial<PracticeLesson['challenges'][number]>) => ({
  // `challengeId`, because that is what the backend sends. These fixtures said
  // `id`, the type agreed with them, and every answer in production went to
  // `/practice/challenges/undefined/answer`.
  challengeId: id,
  lessonId: 'l-2',
  unitId: 'u-5',
  subjectId: 'physics',
  gradeLevel: '8',
  topicId: 'algebra',
  topic: 'Solve for x.',
  type: 'multiple_choice' as const,
  prompt: '3x + 5 = 20',
  hintAvailable: true,
  // What only the backend's check should know: none of it goes to Ask.
  correctAnswer: 'x = 5',
  hint: 'Subtract 5 from both sides first.',
  explanation: 'Take 5 away, then divide by 3.',
  ...rest,
})

const lesson: PracticeLesson = {
  id: 'l-2',
  unitId: 'u-5',
  subjectId: 'physics',
  gradeLevel: '8',
  topicId: 'algebra',
  title: 'Balancing both sides',
  topic: 'Linear equations',
  difficulty: 'practice',
  status: 'available',
  estimatedMinutes: 10,
  challenges: [
    challenge('ch-1', { options: ['x = 3', 'x = 5', 'x = 15', 'x = 25'] }),
    challenge('ch-2', {
      type: 'text_input',
      topic: 'Divide.',
      prompt: 'What is 12 ÷ 4?',
      correctAnswer: '3',
      hint: 'How many 4s make 12?',
      explanation: 'Four threes are twelve.',
    }),
  ],
}

const RIGHT: Record<string, string> = { 'ch-1': 'x = 5', 'ch-2': '3' }

/** None of what the exercise keeps from the student may leave in a request. */
function expectNoAnswerKey(sent: string) {
  const first = lesson.challenges[0]
  expect(sent).not.toContain(`${first.correctAnswer}`)
  expect(sent).not.toContain(first.hint)
  expect(sent).not.toContain(first.explanation)
}

/** The exercise's own wording must not reach the request either (#56). */
function expectNoExerciseWords(sent: string) {
  for (const challenge of lesson.challenges) {
    expect(sent).not.toContain(challenge.prompt)
    if (challenge.topic) expect(sent).not.toContain(challenge.topic)
  }
  expect(sent).not.toContain(lesson.topic)
}

/**
 * `practiceContext` as the backend takes it: these three ids and no other key
 * -- a fourth is a 422 (`extra="forbid"`).
 */
function expectPracticeContext(context: unknown, challengeId: string) {
  expect(context).toEqual({ unitId: 'u-5', lessonId: 'l-2', challengeId })
  expect(Object.keys(context as object).sort()).toEqual(['challengeId', 'lessonId', 'unitId'])
}

const emptyThread = (id: string) =>
  ({
    id,
    title: 'Balancing',
    subject: 'physics',
    grade: '8',
    updatedAt: '2026-09-28T10:00:00.000Z',
    messages: [],
  }) as Awaited<ReturnType<typeof getConversation>>

// ---------------------------------------------------------------------------
// Harness
// ---------------------------------------------------------------------------

function emulate(width: number, { reducedMotion = false, height = 900 } = {}) {
  window.matchMedia = ((query: string) => {
    const min = query.match(/min-width:\s*(\d+)px/)
    // A short window (#975) is asked by its height.
    const maxHeight = query.match(/max-height:\s*(\d+)px/)
    return {
      matches: query.includes('prefers-reduced-motion') ? reducedMotion : maxHeight ? height <= Number(maxHeight[1]) : !min || width >= Number(min[1]),
      media: query,
      onchange: null,
      addEventListener: () => {},
      removeEventListener: () => {},
      addListener: () => {},
      removeListener: () => {},
      dispatchEvent: () => false,
    }
  }) as typeof window.matchMedia
}

function Where() {
  const location = useLocation()
  return (
    <p data-testid="where" data-state={JSON.stringify(location.state ?? null)}>
      {location.pathname}
    </p>
  )
}

function open(
  at: string | { pathname: string; state: unknown },
  { width = 1280, reducedMotion = false, fromMap = false, height = 900 } = {},
) {
  emulate(width, { reducedMotion, height })
  // A query that keeps its own retry (the sky's, #368) retries at once.
  const client = new QueryClient({ defaultOptions: { queries: { retry: false, retryDelay: 0 } } })
  // Come from the star map, which has read the sky.
  if (fromMap) client.setQueryData(KNOWLEDGE_MAP_KEY, knowledgeMap())
  render(
    <I18nextProvider i18n={i18n}>
      <QueryClientProvider client={client}>
        <MemoryRouter initialEntries={[at]}>
          <Routes>
            <Route path="/chapter/:unitId" element={<ChapterPage />} />
            <Route path="/chapter/:unitId/:lessonId" element={<LessonStagePage />} />
            <Route path="*" element={<p>elsewhere</p>} />
          </Routes>
          <Where />
        </MemoryRouter>
      </QueryClientProvider>
    </I18nextProvider>,
  )
  return client
}

/** The island's stones: one link for each lesson. */
const stones = () => within(screen.getByRole('list', { name: 'Lessons' })).getAllByRole('link')
/** "More about this", opened. */
async function openMore() {
  await userEvent.click(screen.getByRole('button', { name: 'More about this' }))
  return within(await screen.findByRole('dialog', { name: 'Linear equations' }))
}

const stage = () => document.querySelector<HTMLElement>('[data-stage-page]')!
const askPanel = () => screen.getByRole('complementary', { name: 'Ask' })
/**
 * Ask beside the stage starts closed on a wide screen too (card 136): the tab
 * on the stage's right edge opens it.
 */
async function findAskPanel() {
  const open = screen.queryByRole('complementary', { name: 'Ask' })
  if (open) return open
  await userEvent.click(await screen.findByRole('button', { name: /^Ask: / }))
  return askPanel()
}
const dockedField = () => within(document.querySelector<HTMLElement>('[data-ask-docked]')!).getByRole('textbox')

function select(node: Node) {
  const range = document.createRange()
  range.selectNodeContents(node)
  const selection = window.getSelection()!
  selection.removeAllRanges()
  selection.addRange(range)
  act(() => {
    document.dispatchEvent(new Event('selectionchange'))
  })
}

const originalMatchMedia = window.matchMedia

beforeEach(async () => {
  await i18n.changeLanguage('en')
  completed = new Set(['l-1'])
  extensions = []
  star = { state: 'in_progress', unmetExercises: 7 }
  useAuthStore.setState({
    user: { id: 'u-1', name: 'Lina Meier', email: 'lina@example.com', role: 'student' } as CurrentUser,
    accessToken: 'token',
    isAuthenticated: true,
  })
  resetAsk()
  useAskQuoteStore.setState({ quote: null })
  vi.mocked(getCurriculumCatalog).mockResolvedValue(catalog)
  vi.mocked(getPracticeRoadmap).mockImplementation(async () => roadmap())
  vi.mocked(getKnowledgeMap).mockImplementation(async () => knowledgeMap())
  vi.mocked(getPracticeLesson).mockResolvedValue(lesson)
  vi.mocked(submitChallengeAnswer).mockImplementation(async (challengeId, payload) => {
    const correct = payload.answer === RIGHT[challengeId]
    return {
      challengeId,
      correct,
      feedback: correct ? 'You kept the equation balanced.' : 'Put your answer back into the equation.',
      explanation: correct ? 'Undo the addition before the multiplication.' : undefined,
      attemptsRemaining: correct ? 2 : 1,
    }
  })
  vi.mocked(completePracticeLesson).mockImplementation(async (input) => {
    const lessonId = typeof input === 'string' ? input : input.lessonId
    completed.add(lessonId)
    return { lessonId } as Awaited<ReturnType<typeof completePracticeLesson>>
  })
  vi.mocked(getConversations).mockResolvedValue({ items: [] })
  vi.mocked(getGenerationProgress).mockResolvedValue({
    conversationId: 'c-new',
    steps: [],
    updatedAt: new Date().toISOString(),
    status: 'ai_running',
  } as Awaited<ReturnType<typeof getGenerationProgress>>)
  // jsdom has no 2D canvas.
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null)
})

afterEach(() => {
  window.matchMedia = originalMatchMedia
  window.getSelection()?.removeAllRanges()
  sessionStorage.clear()
  vi.restoreAllMocks()
  vi.clearAllMocks()
})

// ---------------------------------------------------------------------------

describe('the chapter', () => {
  it('lists the lessons in their order, with how far the student is', async () => {
    open('/chapter/u-5')

    expect(await screen.findByRole('heading', { level: 1, name: 'Linear equations' })).toBeInTheDocument()
    expect(getPracticeRoadmap).toHaveBeenCalledWith('physics', 'algebra')
    expect(stones().map((stone) => stone.textContent)).toEqual([
      'What an equation says, Lesson 1, Done',
      'Balancing both sides, Lesson 2, Up next',
      'Equations with brackets, Lesson 3, Ready',
    ])
    expect(stones().map((stone) => stone.getAttribute('href'))).toEqual(['/chapter/u-5/l-1', '/chapter/u-5/l-2', '/chapter/u-5/l-3'])
    // One lit stone: on with the lesson in progress.
    expect(stones().map((stone) => stone.getAttribute('aria-current'))).toEqual([null, 'step', null])
    const progress = screen.getByRole('progressbar', { name: 'Chapter progress' })
    // What the point still needs, as the star map counts it (#342): exercises
    // answered right, not lessons.
    expect(progress).toHaveAttribute('aria-valuetext', '1 of 3 lessons done. 7 more exercises to answer right before this star lights up.')
    expect(progress).toHaveAttribute('aria-valuenow', '33')
    // A lesson open to the student can be tested out of; a done one cannot (#96).
    const more = await openMore()
    expect(more.getAllByRole('link', { name: /^Skip this lesson/ }).map((link) => link.getAttribute('href'))).toEqual(['/chapter/u-5/l-2?mode=quiz', '/chapter/u-5/l-3?mode=quiz'])
  })

  describe('with a lesson that only deepens the point', () => {
    it('counts the core lessons only, as the star card does, and marks the extension instead of numbering it', async () => {
      extensions = ['l-2']
      open('/chapter/u-5')
      const bar = await screen.findByRole('progressbar')
      expect(bar).toHaveAttribute('aria-valuetext', expect.stringMatching(/^1 of 2 lessons done\./))
      expect(stones().map((stone) => stone.textContent)).toEqual([
        'What an equation says, Lesson 1, Done',
        expect.stringMatching(/^Balancing both sides, Extension, Up next/),
        'Equations with brackets, Lesson 2, Ready',
      ])
      expect(stones().map((stone) => stone.querySelector('.isle-button__tag') !== null)).toEqual([false, true, false])
    })

    it('is whole once the core is done, with the extension still open', async () => {
      completed = new Set(['l-1', 'l-2'])
      extensions = ['l-3']
      open('/chapter/u-5')
      expect(await screen.findByRole('progressbar')).toHaveAttribute('aria-valuetext', expect.stringMatching(/^2 of 2 lessons done\./))
      // Murmi is at the rocket; the extension is there to open all the same.
      expect(document.querySelector('[data-isle-murmi]')).toHaveAttribute('data-isle-murmi', '3')
      expect(stones()[2]).toHaveAttribute('href', '/chapter/u-5/l-3')
    })

    it('counts every lesson of a point that has nothing but extensions, which lights from all of them', async () => {
      extensions = ['l-1', 'l-2', 'l-3']
      open('/chapter/u-5')
      expect(await screen.findByRole('progressbar')).toHaveAttribute('aria-valuetext', expect.stringMatching(/^1 of 3 lessons done\./))
      expect(document.querySelector('.isle-button__tag')).toBeNull()
    })

    it('says "Extension" on the stage in place of a number, and does not move the count when done', async () => {
      extensions = ['l-2']
      open('/chapter/u-5/l-2')
      await waitFor(() => expect(document.querySelector('[data-stage-strip]')?.textContent).toMatch(/Extension · Question 1 of 2/i))
      expect(document.querySelector('[data-stage-strip]')?.textContent).not.toMatch(/Lesson \d/)
      await userEvent.click(await screen.findByRole('radio', { name: /x = 5/ }))
      await userEvent.click(screen.getByRole('button', { name: 'Check answer' }))
      await userEvent.click(await screen.findByRole('button', { name: 'Next question' }))
      await userEvent.type(await screen.findByRole('textbox', { name: 'Your answer' }), '3{Enter}')
      await userEvent.click(await screen.findByRole('button', { name: 'Finish lesson' }))
      expect(await screen.findByText('1 of 2 lessons in Linear equations done')).toBeInTheDocument()
    })
  })

  it('says so when the unit is not in the catalog', async () => {
    open('/chapter/u-404')

    expect(await screen.findByRole('alert')).toHaveTextContent('This chapter could not be found.')
    expect(getPracticeRoadmap).not.toHaveBeenCalled()
    // Card 059: a page with nothing on it is not left as one grey line. The
    // marmot is decorative, so the sentence above is what is read out.
    expect(document.querySelector('[data-murmi]')).toHaveAttribute('aria-hidden', 'true')
    // Not found: curious, and still (#592).
    expect(document.querySelector('[data-murmi]')).toHaveAttribute('data-murmi', 'curious')
    expect(document.querySelector('[data-murmi]')).not.toHaveAttribute('data-murmi-animated')
  })

  it('offers another try when the chapter could not be loaded, and does not stand there bare', async () => {
    vi.mocked(getPracticeRoadmap).mockRejectedValue(new ApiError('upstream', { status: 503 }))

    open('/chapter/u-5')

    expect(await screen.findByRole('alert')).toHaveTextContent('The chapter could not be loaded.')
    expect(screen.getByRole('button', { name: 'Try again' })).toBeInTheDocument()
    expect(document.querySelector('[data-murmi]')).toHaveAttribute('aria-hidden', 'true')
    // An error stays thinking, and still (#592).
    expect(document.querySelector('[data-murmi]')).toHaveAttribute('data-murmi', 'thinking')
    expect(document.querySelector('[data-murmi]')).not.toHaveAttribute('data-murmi-animated')
  })
})

describe('the practice stage', () => {
  it('checks an answer with the backend and shows the feedback', async () => {
    open('/chapter/u-5/l-2')

    expect(await screen.findByRole('heading', { level: 2, name: '3x + 5 = 20' })).toBeInTheDocument()
    // The chapter's name is the way back at the strip's left; its centre says where in it (card 136).
    expect(await screen.findByText('Lesson 2 of 3 · Question 1 of 2')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: /Linear equations/ })).toBeInTheDocument()
    const check = screen.getByRole('button', { name: 'Check answer' })
    expect(check).toBeDisabled()

    await userEvent.click(screen.getByRole('radio', { name: /x = 3/ }))
    await userEvent.click(check)
    expect(submitChallengeAnswer).toHaveBeenCalledWith('ch-1', { answer: 'x = 3' })
    expect(await screen.findByText('Not quite')).toBeInTheDocument()
    expect(screen.getByText('Put your answer back into the equation.')).toBeInTheDocument()

    await userEvent.click(screen.getByRole('button', { name: 'Try again' }))
    // The keyboard is back on the answer, not left on the page.
    expect(screen.getByRole('radio', { name: /x = 3/ })).toHaveFocus()
    await userEvent.click(screen.getByRole('radio', { name: /x = 5/ }))
    await userEvent.click(screen.getByRole('button', { name: 'Check answer' }))

    expect(await screen.findByText('Correct')).toBeInTheDocument()
    expect(screen.getByText('Undo the addition before the multiplication.')).toBeInTheDocument()
    expect(document.querySelector('[data-stage-feedback]')).toHaveAttribute('data-stage-feedback', 'correct')
    // Right answered: the answers hold still, and the one lit button goes on.
    expect(screen.getByRole('radio', { name: /x = 5/ })).toBeDisabled()
    expect(screen.getByRole('button', { name: 'Next question' })).toBeEnabled()
  })

  it('keeps a reading text over the questions about it (stoa-backend#807)', async () => {
    const passage = { title: 'Seven minutes', text: '[1] The clock was slow.\n\n[2] It was slow on purpose.' }
    vi.mocked(getPracticeLesson).mockResolvedValue({
      ...lesson,
      challenges: lesson.challenges.map((item) => ({ ...item, passage })),
    })
    vi.mocked(submitChallengeAnswer).mockResolvedValue({ correct: true } as Awaited<ReturnType<typeof submitChallengeAnswer>>)
    open('/chapter/u-5/l-2')

    const text = await screen.findByRole('region', { name: 'Seven minutes' })
    const stage = document.querySelector<HTMLElement>('[data-stage-scroll]')!
    const question = screen.getByRole('heading', { level: 2, name: '3x + 5 = 20' })
    expect(text.compareDocumentPosition(question) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    await userEvent.click(within(text).getByRole('button', { name: 'Hide text' }))

    await userEvent.click(screen.getByRole('radio', { name: /x = 5/ }))
    await userEvent.click(screen.getByRole('button', { name: 'Check answer' }))
    stage.scrollTop = 300
    await userEvent.click(await screen.findByRole('button', { name: 'Next question' }))
    const next = await screen.findByRole('heading', { level: 2, name: 'What is 12 ÷ 4?' })
    // The keyboard is on the question, the stage at the text's title.
    expect(next).toHaveFocus()
    expect(stage.scrollTop).toBe(0)
    // Folded away for the first question, so for the next one too.
    expect(screen.getByRole('button', { name: 'Show text' })).toBeInTheDocument()
  })

  it('marks a wrong choice as wrong once checked, never gold with a tick (#180)', async () => {
    open('/chapter/u-5/l-2')
    await screen.findByRole('heading', { level: 2, name: '3x + 5 = 20' })
    const option = (name: RegExp) => screen.getByRole('radio', { name }).closest('label') as HTMLElement

    // Not chosen yet: ruled with the gated field rule, not white at 10% (#191 review).
    expect(option(/x = 3/).className).toContain('border-[color:var(--on-sky-field-rule)]')
    expect(option(/x = 3/).className).not.toContain('border-white/10')

    await userEvent.click(screen.getByRole('radio', { name: /x = 3/ }))
    // Chosen, not yet checked: no verdict drawn.
    expect(option(/x = 3/)).toHaveAttribute('data-answer-option', 'chosen')
    expect(option(/x = 3/).querySelector('.lucide-check')).toBeNull()

    await userEvent.click(screen.getByRole('button', { name: 'Check answer' }))
    await screen.findByText('Not quite')
    expect(option(/x = 3/)).toHaveAttribute('data-answer-option', 'wrong')
    expect(option(/x = 3/).querySelector('.lucide-check')).toBeNull()
    expect(option(/x = 3/).querySelector('.lucide-x')).not.toBeNull()
    expect(option(/x = 3/).className).not.toContain('border-lit')

    await userEvent.click(screen.getByRole('button', { name: 'Try again' }))
    await userEvent.click(screen.getByRole('radio', { name: /x = 5/ }))
    await userEvent.click(screen.getByRole('button', { name: 'Check answer' }))
    await screen.findByText('Correct')
    expect(option(/x = 5/)).toHaveAttribute('data-answer-option', 'right')
    expect(option(/x = 5/).querySelector('.lucide-check')).not.toBeNull()
  })

  it('holds the checked choice until another attempt starts (#180)', async () => {
    open('/chapter/u-5/l-2')
    await userEvent.click(await screen.findByRole('radio', { name: /x = 3/ }))
    await userEvent.click(screen.getByRole('button', { name: 'Check answer' }))
    await screen.findByText('Not quite')

    const nextChoice = screen.getByRole('radio', { name: /x = 5/ })
    expect(nextChoice).toBeDisabled()
    await userEvent.click(nextChoice)
    expect(screen.getByRole('radio', { name: /x = 3/ })).toBeChecked()
    expect(nextChoice).not.toBeChecked()
    expect(nextChoice.closest('label')!.querySelector('.lucide-x')).toBeNull()

    await userEvent.click(screen.getByRole('button', { name: 'Try again' }))
    expect(nextChoice).toBeEnabled()
    await userEvent.click(nextChoice)
    expect(nextChoice.closest('label')).toHaveAttribute('data-answer-option', 'chosen')
    expect(nextChoice.closest('label')!.querySelector('.lucide-x')).toBeNull()
    await userEvent.click(screen.getByRole('button', { name: 'Check answer' }))
    await screen.findByText('Correct')
    expect(nextChoice.closest('label')).toHaveAttribute('data-answer-option', 'right')
  })

  // #730, with stoa-backend#565: what a wrong answer is told is the backend's,
  // chosen when it judged that answer, and comes in the receipt's `feedback`.
  // The stage shows that line as it came, for every attempt: the second and
  // third wrong answer get their own, not the first one's, through Try again,
  // a check that failed on the way (#733) and a skip (#734). Nothing of its
  // own is added -- no "not reduced" worked out here, no error cause.
  it('tells each wrong answer the backend’s line for that answer, as it came (#730)', async () => {
    const said = {
      sign: 'Almost – check the sign.',
      close: 'Very close – check your calculation and your rounding.',
      working: 'Not quite. Check your working and try again.',
    }
    const wrong = (feedback: string) => ({ challengeId: 'ch-1', correct: false, feedback, attemptsRemaining: 1 })
    vi.mocked(submitChallengeAnswer)
      .mockResolvedValueOnce(wrong(said.sign))
      .mockRejectedValueOnce(new ApiError('Service Unavailable', { status: 503 }))
      .mockResolvedValueOnce(wrong(said.close))
      .mockResolvedValueOnce(wrong(said.working))
    open('/chapter/u-5/l-2')
    const card = () => document.querySelector<HTMLElement>('[data-stage-feedback]')!
    const onlySaid = (line: string) => {
      expect(card()).toHaveAttribute('data-stage-feedback', 'wrong')
      // The heading and the backend's line, and nothing else.
      expect(card()).toHaveTextContent(new RegExp(`^Not quite${line.replace(/[.?]/g, '\\$&')}$`))
    }

    await userEvent.click(await screen.findByRole('radio', { name: /x = 3/ }))
    await userEvent.click(screen.getByRole('button', { name: 'Check answer' }))
    await screen.findByText(said.sign)
    onlySaid(said.sign)

    await userEvent.click(screen.getByRole('button', { name: 'Try again' }))
    expect(card()).toBeNull()
    expect(screen.queryByText(said.sign)).not.toBeInTheDocument()

    // The second attempt fails on the way: no verdict, and not the first one's.
    await userEvent.click(screen.getByRole('radio', { name: /x = 15/ }))
    await userEvent.click(screen.getByRole('button', { name: 'Check answer' }))
    expect(await screen.findByText('Your answer could not be checked. Try again.')).toBeInTheDocument()
    expect(screen.queryByText(said.sign)).not.toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Check answer' }))
    await screen.findByText(said.close)
    onlySaid(said.close)

    // The third, its line beginning as the heading does: shown whole all the same.
    await userEvent.click(screen.getByRole('button', { name: 'Try again' }))
    await userEvent.click(screen.getByRole('radio', { name: /x = 25/ }))
    await userEvent.click(screen.getByRole('button', { name: 'Check answer' }))
    await screen.findByText(said.working)
    onlySaid(said.working)
    expect(vi.mocked(submitChallengeAnswer).mock.calls.map(([id, payload]) => [id, payload.answer])).toEqual([
      ['ch-1', 'x = 3'],
      ['ch-1', 'x = 15'],
      ['ch-1', 'x = 15'],
      ['ch-1', 'x = 25'],
    ])

    // Skipped and come round again: asked afresh, with no line left from before.
    await userEvent.click(within(document.querySelector<HTMLElement>('[data-stage-actions]')!).getByRole('button', { name: 'Skip' }))
    await waitFor(() => expect(screen.queryByRole('heading', { level: 2, name: '3x + 5 = 20' })).not.toBeInTheDocument())
    expect(card()).toBeNull()
    await userEvent.click(within(document.querySelector<HTMLElement>('[data-stage-actions]')!).getByRole('button', { name: 'Skip' }))
    expect(await screen.findByRole('heading', { level: 2, name: '3x + 5 = 20' })).toBeInTheDocument()
    expect(card()).toBeNull()
    for (const line of Object.values(said)) expect(screen.queryByText(line)).not.toBeInTheDocument()
  })

  it('on a phone, a press on the docked field is the way back to a conversation, with no round button beside it (#180, #645)', async () => {
    vi.mocked(getConversations).mockResolvedValue({
      items: [{ id: 'c-old', title: 'Old chat', subject: 'physics', grade: '8', updatedAt: '2026-09-28T10:00:00.000Z' }],
    } as Awaited<ReturnType<typeof getConversations>>)
    vi.mocked(getConversation).mockResolvedValue(emptyThread('c-old'))
    open('/chapter/u-5/l-2', { width: 375 })
    await screen.findByRole('heading', { level: 2, name: '3x + 5 = 20' })
    expect(document.querySelector('[data-ask-reopen]')).toBeNull()
    expect(document.querySelector('[data-ask-recent]')).toBeNull()
    expect(dockedField()).toHaveAttribute('aria-expanded', 'false')

    await userEvent.click(dockedField())
    expect(dockedField()).toHaveAttribute('aria-expanded', 'true')
    const menu = screen.getByRole('menu')
    expect(document.querySelector('[data-ask-docked]')!.contains(menu)).toBe(true)
    // Nothing opened yet: the press only offers.
    expect(screen.queryByRole('dialog', { name: 'Ask' })).toBeNull()
    await userEvent.click(await within(menu).findByRole('menuitem', { name: /Old chat/ }))

    const sheet = screen.getByRole('dialog', { name: 'Ask' })
    expect(sheet).toHaveAttribute('data-ask-conversation', 'c-old')
    // Opened beside the exercise, not left open over the map.
    expect(useAskStore.getState().open).toBe(false)
  })

  it('the recent conversations go from their × or on Escape, the cursor back in the docked field', async () => {
    open('/chapter/u-5/l-2', { width: 375 })
    await screen.findByRole('heading', { level: 2, name: '3x + 5 = 20' })
    await userEvent.click(dockedField())
    await userEvent.click(within(screen.getByRole('menu')).getByRole('menuitem', { name: 'Close recent conversations' }))
    expect(screen.queryByRole('menu')).toBeNull()
    expect(dockedField()).toHaveFocus()

    await userEvent.click(dockedField())
    expect(screen.getByRole('menu')).toBeInTheDocument()
    await userEvent.keyboard('{Escape}')
    expect(screen.queryByRole('menu')).toBeNull()
    expect(dockedField()).toHaveFocus()
    expect(screen.queryByRole('dialog', { name: 'Ask' })).toBeNull()
  })

  it('on a phone, "All conversations" from the docked field opens the list', async () => {
    open('/chapter/u-5/l-2', { width: 375 })
    await screen.findByRole('heading', { level: 2, name: '3x + 5 = 20' })
    await userEvent.click(dockedField())
    await userEvent.click(screen.getByRole('menuitem', { name: /All conversations/ }))
    expect(screen.getByRole('dialog', { name: 'Ask' })).toHaveAttribute('data-ask-conversation', '')
  })

  it('sets formulas in the feedback as maths, and does not say "Correct" twice (#180)', async () => {
    // The demo walk showed "Richtig" over "Richtig." and the working as "$3 : 5 = 0{,}6$".
    vi.mocked(submitChallengeAnswer).mockResolvedValueOnce({
      challengeId: 'ch-1',
      correct: true,
      feedback: 'Correct.',
      explanation: '$3x = 15$, so $x = 5$.',
      attemptsRemaining: 2,
    })
    open('/chapter/u-5/l-2')

    await screen.findByRole('heading', { level: 2, name: '3x + 5 = 20' })
    await userEvent.click(screen.getByRole('radio', { name: /x = 5/ }))
    await userEvent.click(screen.getByRole('button', { name: 'Check answer' }))

    const verdict = document.querySelector('[data-stage-feedback]') as HTMLElement
    await waitFor(() => expect(verdict.querySelectorAll('.katex').length).toBe(2))
    expect(verdict.textContent).not.toContain('$')
    expect(within(verdict).getAllByText(/^Correct\.?$/)).toHaveLength(1)
  })

  it('reads the verdict out once, its formulas in words, not again when they are typeset (#974)', async () => {
    vi.mocked(submitChallengeAnswer).mockResolvedValueOnce({
      challengeId: 'ch-1',
      correct: true,
      feedback: '**Well done.**',
      explanation: '$3x = 15$, so $x = \\frac{15}{3}$.',
      attemptsRemaining: 2,
    })
    open('/chapter/u-5/l-2')

    await screen.findByRole('heading', { level: 2, name: '3x + 5 = 20' })
    const announcer = document.querySelector('[data-stage-verdict-announcer]') as HTMLElement
    // There before the verdict, so what arrives in it is read.
    expect(announcer).toHaveAttribute('aria-live', 'polite')
    expect(announcer).toBeEmptyDOMElement()
    await userEvent.click(screen.getByRole('radio', { name: /x = 5/ }))
    await userEvent.click(screen.getByRole('button', { name: 'Check answer' }))

    await waitFor(() => expect(announcer).not.toBeEmptyDOMElement())
    const said = announcer.textContent
    expect(said).toContain('Correct')
    expect(said).toContain('Well done.')
    expect(said).toContain('x equals 15 over 3')
    expect(said).not.toMatch(/[$*\\]/)
    // The card itself is drawn outside any live region: setting its formulas changes nothing read out.
    const verdict = document.querySelector('[data-stage-feedback]') as HTMLElement
    expect(verdict.closest('[aria-live]:not([aria-live="off"])')).toBeNull()
    await waitFor(() => expect(verdict.querySelectorAll('.katex').length).toBe(2))
    expect(announcer.textContent).toBe(said)
    expect(document.querySelectorAll('[data-stage-verdict-announcer]')).toHaveLength(1)
  })

  it('finishes the lesson, and the chapter reads its progress again', async () => {
    open('/chapter/u-5/l-2')

    await userEvent.click(await screen.findByRole('radio', { name: /x = 5/ }))
    await userEvent.click(screen.getByRole('button', { name: 'Check answer' }))
    await userEvent.click(await screen.findByRole('button', { name: 'Next question' }))
    await userEvent.type(await screen.findByRole('textbox', { name: 'Your answer' }), '3{Enter}')
    await userEvent.click(await screen.findByRole('button', { name: 'Finish lesson' }))

    expect(vi.mocked(completePracticeLesson).mock.calls[0][0]).toBe('l-2')
    expect(await screen.findByRole('heading', { name: 'Lesson complete' })).toHaveFocus()
    expect(screen.getByText('2 of 3 lessons in Linear equations done')).toBeInTheDocument()
    const next = screen.getByRole('link', { name: 'Next lesson: Equations with brackets' })
    expect(next).toHaveAttribute('href', '/chapter/u-5/l-3')

    await userEvent.click(screen.getByRole('link', { name: 'Back to the chapter' }))
    await waitFor(() => expect(screen.getByRole('progressbar', { name: 'Chapter progress' })).toHaveAttribute('aria-valuenow', '67'))
    expect(screen.getByRole('progressbar', { name: 'Chapter progress' })).toHaveAttribute('aria-valuetext', expect.stringMatching(/^2 of 3 lessons done\./))
    expect(stones()[1]).toHaveTextContent('Balancing both sides, Lesson 2, Done')
  })

  it('sends the last lesson to the star map, where the point lights, and keeps the way back second (#182)', async () => {
    completed.add('l-3')
    open('/chapter/u-5/l-2')

    await userEvent.click(await screen.findByRole('radio', { name: /x = 5/ }))
    await userEvent.click(screen.getByRole('button', { name: 'Check answer' }))
    await userEvent.click(await screen.findByRole('button', { name: 'Next question' }))
    await userEvent.type(await screen.findByRole('textbox', { name: 'Your answer' }), '3{Enter}')
    await userEvent.click(await screen.findByRole('button', { name: 'Finish lesson' }))

    expect(await screen.findByText('Every lesson in Linear equations is done.')).toBeInTheDocument()
    // The star's own address: the lighting plays there.
    expect(screen.getByRole('link', { name: 'See it on the star map' })).toHaveAttribute('href', '/map/physics/algebra/u-5')
    expect(screen.getByRole('link', { name: 'Back to the chapter' })).toHaveAttribute('href', '/chapter/u-5')
    expect(screen.queryByRole('link', { name: /^Next lesson/ })).not.toBeInTheDocument()
    // The whole chapter: one of Murmi's big moments, cheering and moving (#592).
    const murmi = document.querySelector('[data-stage-done] [data-murmi]')
    expect(murmi).toHaveAttribute('data-murmi', 'cheering')
    expect(murmi).toHaveAttribute('data-murmi-animated')
  })

  it('moves the keyboard to the next question, and does it all without a pointer', async () => {
    open('/chapter/u-5/l-2')
    await screen.findByRole('heading', { level: 2, name: '3x + 5 = 20' })

    const first = screen.getByRole('radio', { name: /x = 3/ })
    for (let step = 0; step < 20 && document.activeElement !== first; step += 1) await userEvent.tab()
    expect(first).toHaveFocus()
    // Arrow keys walk the answers, as in any radio group.
    await userEvent.keyboard('{ArrowDown}')
    const second = screen.getByRole('radio', { name: /x = 5/ })
    expect(second).toBeChecked()
    expect(second).toHaveFocus()

    const check = screen.getByRole('button', { name: 'Check answer' })
    for (let step = 0; step < 20 && document.activeElement !== check; step += 1) await userEvent.tab()
    expect(check).toHaveFocus()
    await userEvent.keyboard('{Enter}')
    const next = await screen.findByRole('button', { name: 'Next question' })
    next.focus()
    await userEvent.keyboard('{Enter}')

    expect(await screen.findByRole('heading', { level: 2, name: 'What is 12 ÷ 4?' })).toHaveFocus()
  })
})

describe('the lit button and the verdict stay in view (card 136 review)', () => {
  const scrollTo = vi.fn()
  beforeEach(() => {
    scrollTo.mockReset()
    Object.defineProperty(HTMLElement.prototype, 'scrollTo', { configurable: true, value: scrollTo })
    // The stage shows 100..600; the verdict lands at 550..700, under its bottom edge.
    vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(function (this: HTMLElement) {
      const [top, bottom] = this.hasAttribute('data-stage-scroll') ? [100, 600] : this.hasAttribute('data-stage-feedback') ? [550, 700] : [0, 0]
      return { top, bottom, left: 0, right: 0, width: 0, height: bottom - top, x: 0, y: top, toJSON: () => ({}) } as DOMRect
    })
  })
  afterEach(() => {
    delete (HTMLElement.prototype as { scrollTo?: unknown }).scrollTo
  })

  it.each([1280, 390])('docks the action row under the question, above Ask’s composer, at %i px', async (width) => {
    open('/chapter/u-5/l-2', { width })
    const check = await screen.findByRole('button', { name: 'Check answer' })
    const bar = check.closest('[data-stage-action-bar]')!
    expect(bar).toHaveAttribute('data-stage-action-bar', width >= 1024 ? 'side' : 'phone')
    expect(check.closest('[data-stage-scroll]')).toBeNull()
    expect(bar.compareDocumentPosition(document.querySelector('[data-ask-docked]')!) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
  })

  it.each([1280, 390])('puts the question, its action row and Ask’s composer on one column at %i px (card 136 review N10)', async (width) => {
    open('/chapter/u-5/l-2', { width })
    const check = await screen.findByRole('button', { name: 'Check answer' })
    expect(stage()).toHaveAttribute('data-stage-layout', width >= 1024 ? 'side' : 'phone')
    const column = 'max-w-[var(--stage-column)]'
    expect(document.querySelector('[data-stage-exercise]')).toHaveClass(column)
    expect(check.closest('[data-stage-action-bar] > div')).toHaveClass(column)
    expect(document.querySelector('[data-ask-docked] > div')).toHaveClass(column)
  })

  it('marks the stage while more of the question is below the action row', async () => {
    open('/chapter/u-5/l-2')
    await screen.findByRole('button', { name: 'Check answer' })
    const box = document.querySelector<HTMLElement>('[data-stage-scroll]')!
    Object.defineProperty(box, 'clientHeight', { configurable: true, value: 400 })
    Object.defineProperty(box, 'scrollHeight', { configurable: true, value: 560 })
    box.scrollTop = 0
    act(() => void box.dispatchEvent(new Event('scroll')))
    expect(box).toHaveAttribute('data-stage-more-below')
    box.scrollTop = 160
    act(() => void box.dispatchEvent(new Event('scroll')))
    expect(box).not.toHaveAttribute('data-stage-more-below')
  })

  it('gives the bare chevron back to the chapter a 44 px square on a phone', async () => {
    open('/chapter/u-5/l-2', { width: 390 })
    const back = await screen.findByRole('link', { name: 'Back to the chapter' })
    expect(back).toHaveClass('min-h-11', 'min-w-11', 't-label', 'text-[color:var(--on-sky-plain)]')
  })

  it('scrolls the verdict into view over the action row once checked', async () => {
    open('/chapter/u-5/l-2')
    await userEvent.click(await screen.findByRole('radio', { name: /x = 5/ }))
    expect(scrollTo).not.toHaveBeenCalled()
    await userEvent.click(screen.getByRole('button', { name: 'Check answer' }))
    expect(await screen.findByText('Correct')).toBeInTheDocument()
    expect(scrollTo).toHaveBeenCalledWith({ top: 100, behavior: 'smooth' })
    expect(screen.getByRole('button', { name: 'Next question' })).toHaveFocus()
  })

  // #975 review: under about 500 px the page scrolls, not the exercise: the verdict and the lit button are brought up there.
  it('scrolls the page in a window under 500 px tall, the lit button in view with the verdict', async () => {
    const rect = HTMLElement.prototype.getBoundingClientRect as unknown as ReturnType<typeof vi.fn>
    rect.mockImplementation(function (this: HTMLElement) {
      const [top, bottom] = this.hasAttribute('data-stage-page')
        ? [0, 390]
        : this.hasAttribute('data-stage-feedback')
          ? [300, 360]
          : this.hasAttribute('data-stage-action-bar')
            ? [370, 440]
            : [0, 0]
      return { top, bottom, left: 0, right: 0, width: 0, height: bottom - top, x: 0, y: top, toJSON: () => ({}) } as DOMRect
    })
    open('/chapter/u-5/l-2', { width: 844, height: 390 })
    await userEvent.click(await screen.findByRole('radio', { name: /x = 5/ }))
    await userEvent.click(screen.getByRole('button', { name: 'Check answer' }))
    expect(await screen.findByText('Correct')).toBeInTheDocument()
    expect(scrollTo).toHaveBeenCalledTimes(1)
    expect(scrollTo.mock.contexts[0]).toBe(stage())
    // Down to the lit button's row, which stands after the verdict here.
    expect(scrollTo.mock.calls[0][0]).toEqual({ top: 50, behavior: 'smooth' })
  })

  it('jumps instead of gliding under reduced motion', async () => {
    open('/chapter/u-5/l-2', { reducedMotion: true })
    await userEvent.click(await screen.findByRole('radio', { name: /x = 5/ }))
    await userEvent.click(screen.getByRole('button', { name: 'Check answer' }))
    expect(await screen.findByText('Correct')).toBeInTheDocument()
    expect(scrollTo).toHaveBeenCalledWith({ top: 100, behavior: 'auto' })
  })

  it('keeps the docked composer on Ask’s dark surface', async () => {
    open('/chapter/u-5/l-2', { width: 390 })
    await screen.findByRole('button', { name: 'Check answer' })
    expect(document.querySelector('[data-ask-docked]')).toHaveAttribute('data-surface', 'sky')
  })
})

describe('a lesson with explanation cards (#692)', () => {
  const sections = [
    { id: 'card-1', title: 'What balancing means', body: 'Do the same to both sides.\nThen $3x = 15$ still holds.' },
    { id: 'card-2', title: 'Undo in reverse', body: 'Take away first, then divide.' },
  ]

  it('shows the cards in their order before the first exercise, then the exercise', async () => {
    vi.mocked(getPracticeLesson).mockResolvedValue({ ...lesson, sections })
    open('/chapter/u-5/l-2', { width: 375 })

    const cards = await screen.findByRole('region', { name: 'Explanation' })
    const titles = within(cards).getAllByRole('heading', { level: 3 }).map((heading) => heading.textContent)
    expect(titles).toEqual(['What balancing means', 'Undo in reverse'])
    expect(within(cards).getByText(/Do the same to both sides\./)).toBeInTheDocument()
    // No exercise yet, and Ask is told of none.
    expect(screen.queryByRole('heading', { level: 2, name: '3x + 5 = 20' })).not.toBeInTheDocument()
    expect(document.querySelector('[data-stage-exercise]')).toBeNull()

    await userEvent.click(screen.getByRole('button', { name: 'Start the exercises' }))

    // The keyboard goes on to the first question; the cards are gone.
    expect(await screen.findByRole('heading', { level: 2, name: '3x + 5 = 20' })).toHaveFocus()
    expect(document.querySelector('[data-stage-cards]')).toBeNull()
  })

  it('sets the formulas in a card as maths', async () => {
    vi.mocked(getPracticeLesson).mockResolvedValue({ ...lesson, sections })
    open('/chapter/u-5/l-2')
    await screen.findByRole('heading', { level: 3, name: 'What balancing means' })
    const card = document.querySelector<HTMLElement>('[data-stage-card="card-1"]')!
    await waitFor(() => expect(card.querySelector('.katex')).not.toBeNull())
    expect(card.textContent).not.toContain('$3x = 15$')
  })

  it('opens on the exercise as before when the lesson has no cards', async () => {
    vi.mocked(getPracticeLesson).mockResolvedValue({ ...lesson, sections: [] })
    open('/chapter/u-5/l-2', { width: 375 })

    expect(await screen.findByRole('heading', { level: 2, name: '3x + 5 = 20' })).toBeInTheDocument()
    expect(document.querySelector('[data-stage-cards]')).toBeNull()
    expect(screen.queryByRole('button', { name: 'Start the exercises' })).not.toBeInTheDocument()
  })

  it('opens on the exercise when a backend from before sends no sections at all', async () => {
    const before: PracticeLesson = { ...lesson }
    delete before.sections
    vi.mocked(getPracticeLesson).mockResolvedValue(before)
    open('/chapter/u-5/l-2')

    expect(await screen.findByRole('heading', { level: 2, name: '3x + 5 = 20' })).toBeInTheDocument()
    expect(document.querySelector('[data-stage-cards]')).toBeNull()
  })
})

describe('a lesson a backend from before ADR 0004 still calls locked', () => {
  const lockedRoadmap = () => {
    const served = roadmap()
    served.units[0].lessons = served.units[0].lessons.map((item) =>
      item.id === 'l-2' ? { ...item, status: 'locked' as const } : item,
    )
    return served
  }

  it('opens it on the exercise, as every lesson opens', async () => {
    vi.mocked(getPracticeRoadmap).mockImplementation(async () => lockedRoadmap())
    open('/chapter/u-5/l-2')

    expect(await screen.findByRole('heading', { level: 2, name: '3x + 5 = 20' })).toBeInTheDocument()
    expect(screen.queryByText(/locked/i)).not.toBeInTheDocument()
  })

  it('reads it as open in the chapter: a stone to open', async () => {
    vi.mocked(getPracticeRoadmap).mockImplementation(async () => lockedRoadmap())
    open('/chapter/u-5')

    await screen.findByRole('heading', { level: 1, name: 'Linear equations' })
    expect(stones()[1]).toHaveAttribute('href', '/chapter/u-5/l-2')
    expect(screen.queryByText(/locked/i)).not.toBeInTheDocument()
  })

  it('shows no exercise while the chapter is still saying whether the lesson is open', async () => {
    let answer: (value: PracticeRoadmap) => void = () => {}
    vi.mocked(getPracticeRoadmap).mockImplementation(() => new Promise((resolve) => (answer = resolve)))
    open('/chapter/u-5/l-2')

    await waitFor(() => expect(getPracticeRoadmap).toHaveBeenCalled())
    await waitFor(() => expect(getPracticeLesson).toHaveBeenCalled())
    // The lesson is in; the chapter is not.
    await act(async () => {
      await Promise.resolve()
    })
    expect(screen.getByText('Loading the lesson…')).toBeInTheDocument()
    expect(screen.queryByRole('heading', { level: 2, name: '3x + 5 = 20' })).not.toBeInTheDocument()

    await act(async () => answer(lockedRoadmap()))
    expect(await screen.findByRole('heading', { level: 2, name: '3x + 5 = 20' })).toBeInTheDocument()
  })

  it('finds nothing for a lesson of another unit under this chapter', async () => {
    vi.mocked(getPracticeLesson).mockResolvedValue({ ...lesson, id: 'l-9', unitId: 'u-6' })
    open('/chapter/u-5/l-9')

    expect(await screen.findByRole('alert')).toHaveTextContent('This lesson could not be found.')
    expect(screen.getByRole('link', { name: 'Back to the chapter' })).toHaveAttribute('href', '/chapter/u-5')
    expect(screen.queryByRole('heading', { level: 2, name: '3x + 5 = 20' })).not.toBeInTheDocument()
  })
})

describe('Ask beside the stage', () => {
  it('sits beside the exercise on a wide screen and sends a new conversation the exercise ids', async () => {
    vi.mocked(createConversation).mockResolvedValue({
      id: 'c-new',
      title: 'Balancing',
      subject: 'physics',
      grade: '8',
      updatedAt: '2026-09-28T10:00:00.000Z',
      messages: [],
    } as Awaited<ReturnType<typeof createConversation>>)
    vi.mocked(getConversation).mockResolvedValue({
      id: 'c-new',
      title: 'Balancing',
      subject: 'physics',
      grade: '8',
      updatedAt: '2026-09-28T10:00:00.000Z',
      messages: [],
    } as Awaited<ReturnType<typeof getConversation>>)
    open('/chapter/u-5/l-2')
    await userEvent.click(await screen.findByRole('radio', { name: /x = 3/ }))

    // Closed on arrival, the exercise has the stage; the tab on its edge opens Ask beside it.
    expect(screen.queryByRole('complementary', { name: 'Ask' })).toBeNull()
    const panel = await findAskPanel()
    expect(panel).toHaveAttribute('data-ask-entry', 'stage')
    expect(panel.style.width).toBe('420px')
    expect(within(panel).getByText('Knows the question you are on')).toBeInTheDocument()
    // Beside, not over: the exercise stays usable.
    expect(stage()).not.toHaveAttribute('inert')

    await userEvent.type(within(panel).getByRole('textbox', { name: 'Your question' }), 'Why is it not 3?{Enter}')

    expect(createConversation).toHaveBeenCalledTimes(1)
    const body = vi.mocked(createConversation).mock.calls[0][0]
    // The question alone: nothing of the exercise is written into it (#56).
    expect(body.initialMessage).toBe('Why is it not 3?')
    expectPracticeContext(body.practiceContext, 'ch-1')
    expectNoAnswerKey(JSON.stringify(body))
    expectNoExerciseWords(JSON.stringify(body))
    // Asking there did not leave Ask open over the map.
    expect(useAskStore.getState().open).toBe(false)
  })

  it('starts closed on a wide screen too: a tab on the stage’s right edge opens it, and is back once it closes (card 136)', async () => {
    open('/chapter/u-5/l-2')
    await screen.findByRole('heading', { level: 2, name: '3x + 5 = 20' })
    expect(screen.queryByRole('complementary', { name: 'Ask' })).toBeNull()
    expect(document.querySelector('[data-ask-docked]')).not.toBeNull()
    // One way in beside the composer: the tab on the edge, not a second button in its row.
    expect(document.querySelector('[data-ask-docked] [data-ask-reopen]')).toBeNull()
    const tab = screen.getByRole('button', { name: /^Ask: / })
    expect(tab).toHaveAttribute('data-ask-handle')

    await userEvent.click(tab)
    const panel = askPanel()
    expect(panel.style.width).toBe('420px')
    expect(within(panel).getByRole('textbox', { name: 'Your question' })).toHaveFocus()
    expect(screen.queryByRole('button', { name: /^Ask: / })).toBeNull()

    await userEvent.click(within(panel).getByRole('button', { name: 'Close' }))
    expect(screen.queryByRole('complementary', { name: 'Ask' })).toBeNull()
    expect(screen.getByRole('button', { name: /^Ask: / })).toBeInTheDocument()
  })

  it('keeps earlier conversations behind the history button, not standing in the panel (card 136)', async () => {
    vi.mocked(getConversations).mockResolvedValue({
      items: [{ id: 'c-old', title: 'Old chat', subject: 'physics', grade: '8', updatedAt: '2026-09-28T10:00:00.000Z' }],
    } as Awaited<ReturnType<typeof getConversations>>)
    vi.mocked(getConversation).mockResolvedValue(emptyThread('c-old'))
    open('/chapter/u-5/l-2')
    await screen.findByRole('heading', { level: 2, name: '3x + 5 = 20' })
    const panel = await findAskPanel()
    await waitFor(() => expect(getConversations).toHaveBeenCalled())
    expect(within(panel).queryByText('Old chat')).toBeNull()

    const history = within(panel).getByRole('button', { name: 'Earlier conversations' })
    expect(history).toHaveAttribute('aria-pressed', 'false')
    await userEvent.click(history)
    expect(history).toHaveAttribute('aria-pressed', 'true')
    await userEvent.click(await within(panel).findByText('Old chat'))
    await waitFor(() => expect(useAskStore.getState().conversationId).toBe('c-old'))
    expect(within(panel).queryByRole('navigation', { name: 'Conversations' })).toBeNull()

    // From the list, a new conversation is one press away.
    await userEvent.click(within(panel).getByRole('button', { name: 'Earlier conversations' }))
    await userEvent.click(within(panel).getByRole('button', { name: 'New conversation' }))
    expect(within(panel).queryByRole('navigation', { name: 'Conversations' })).toBeNull()
    expect(useAskStore.getState().conversationId).toBeNull()
  })

  it('docks under the stage on a phone and opens a modal sheet that sends the ids too', async () => {
    vi.mocked(createConversation).mockImplementation(() => new Promise(() => {}))
    open('/chapter/u-5/l-2', { width: 375 })
    await screen.findByRole('heading', { level: 2, name: '3x + 5 = 20' })
    expect(screen.queryByRole('complementary', { name: 'Ask' })).not.toBeInTheDocument()

    await userEvent.type(dockedField(), 'H')
    const sheet = screen.getByRole('dialog', { name: 'Ask' })
    expect(sheet).toHaveAttribute('aria-modal', 'true')
    expect(sheet.style.height).toBe('72%')
    expect(stage()).toHaveAttribute('inert')
    const field = within(sheet).getByRole('textbox', { name: 'Your question' })
    expect(field).toHaveFocus()
    expect(field).toHaveValue('H')

    // The keyboard stays in the sheet.
    for (let step = 0; step < 8; step += 1) {
      await userEvent.tab()
      expect(sheet.contains(document.activeElement)).toBe(true)
    }

    field.focus()
    await userEvent.type(field, 'elp{Enter}')
    const body = vi.mocked(createConversation).mock.calls[0][0]
    expect(body.initialMessage).toBe('Help')
    expectPracticeContext(body.practiceContext, 'ch-1')
    expectNoExerciseWords(JSON.stringify(body))

    // Ask's first-time tour (#677) no longer points at the composer: with no
    // answer under the question yet, Escape closes Ask at once.
    expect(sheet.querySelector('[data-ask-tour-bubble]')).toBeNull()
    await userEvent.keyboard('{Escape}')
    expect(screen.queryByRole('dialog', { name: 'Ask' })).not.toBeInTheDocument()
    expect(stage()).not.toHaveAttribute('inert')
    expect(dockedField()).toHaveFocus()
  })

  describe('in a short window (#975)', () => {
    it('on a phone, makes the docked composer one button that opens the sheet and takes the keyboard back', async () => {
      vi.mocked(createConversation).mockImplementation(() => new Promise(() => {}))
      open('/chapter/u-5/l-2', { width: 375, height: 667 })
      await screen.findByRole('heading', { level: 2, name: '3x + 5 = 20' })
      const docked = document.querySelector<HTMLElement>('[data-ask-docked]')!
      expect(docked).toHaveAttribute('data-ask-compact')
      expect(within(docked).queryByRole('textbox')).not.toBeInTheDocument()
      expect(stage()).toHaveAttribute('data-stage-short')

      const button = within(docked).getByRole('button', { name: 'Ask' })
      await userEvent.click(button)
      const sheet = screen.getByRole('dialog', { name: 'Ask' })
      expect(within(sheet).getByRole('textbox', { name: 'Your question' })).toHaveFocus()

      await userEvent.keyboard('{Escape}')
      expect(screen.queryByRole('dialog', { name: 'Ask' })).not.toBeInTheDocument()
      expect(within(document.querySelector<HTMLElement>('[data-ask-docked]')!).getByRole('button', { name: 'Ask' })).toHaveFocus()
    })

    it('on a phone, keeps Skip beside Check rather than under it', async () => {
      open('/chapter/u-5/l-2', { width: 375, height: 667 })
      await screen.findByRole('heading', { level: 2, name: '3x + 5 = 20' })
      const row = document.querySelector<HTMLElement>('[data-stage-actions]')!
      expect(row.className).not.toMatch(/flex-col/)
      expect(within(row).getByRole('button', { name: 'Skip' })).toBeInTheDocument()
    })

    it('on a wide screen, leaves the tab on the edge as the way into Ask, with no composer docked', async () => {
      open('/chapter/u-5/l-2', { width: 1280, height: 700 })
      await screen.findByRole('heading', { level: 2, name: '3x + 5 = 20' })
      expect(document.querySelector('[data-ask-docked]')).toBeNull()
      expect(screen.getByRole('button', { name: /^Ask: / })).toBeInTheDocument()
    })

    it('starts the next question at the top of the page that scrolls under 500 px', async () => {
      open('/chapter/u-5/l-2', { width: 844, height: 390 })
      await userEvent.click(await screen.findByRole('radio', { name: /x = 5/ }))
      await userEvent.click(screen.getByRole('button', { name: 'Check answer' }))
      const next = await screen.findByRole('button', { name: 'Next question' })
      stage().scrollTop = 240
      await userEvent.click(next)
      await screen.findByRole('heading', { level: 2, name: 'What is 12 ÷ 4?' })
      expect(stage().scrollTop).toBe(0)
    })

    it('keeps room for the Ask button as wide as it is, beside the action row and the cards’ button', async () => {
      const width = vi.spyOn(HTMLElement.prototype, 'offsetWidth', 'get').mockImplementation(function (this: HTMLElement) {
        return this.closest('[data-ask-compact]') ? 125 : 0
      })
      open('/chapter/u-5/l-2', { width: 375, height: 667 })
      await screen.findByRole('heading', { level: 2, name: '3x + 5 = 20' })
      expect(stage()).toHaveAttribute('data-ask-compact-room')
      expect(stage().closest<HTMLElement>('[data-stage-host]')!.style.getPropertyValue('--ask-compact-width')).toBe('125px')
      width.mockRestore()
    })

    it('is not short at full height: the composer stays docked', async () => {
      open('/chapter/u-5/l-2', { width: 375, height: 812 })
      await screen.findByRole('heading', { level: 2, name: '3x + 5 = 20' })
      expect(dockedField()).toBeInTheDocument()
      expect(stage()).not.toHaveAttribute('data-stage-short')
    })
  })

  describe('in a conversation already open', () => {
    const streamMock = () => vi.mocked(streamConversationMessage)
    const sentAt = (index: number) => streamMock().mock.calls[index][0].payload
    const ask = async (panel: HTMLElement, question: string) => {
      await userEvent.type(within(panel).getByRole('textbox', { name: 'Your question' }), `${question}{Enter}`)
    }
    // The answer is in (or the send has failed) once Stop has gone.
    const settled = (panel: HTMLElement, calls: number) =>
      waitFor(
        () => {
          expect(streamMock()).toHaveBeenCalledTimes(calls)
          expect(within(panel).queryByRole('button', { name: 'Stop' })).not.toBeInTheDocument()
        },
        { timeout: 5000 },
      )

    beforeEach(() => {
      useAskStore.setState({ ownerId: 'u-1', open: false, conversationId: 'c1', draft: '' })
      vi.mocked(getConversation).mockResolvedValue(emptyThread('c1'))
    })

    it('sends the three ids with every question, and the exercise in no other form', async () => {
      streamMock().mockResolvedValue('streamed')
      open('/chapter/u-5/l-2')
      await screen.findByRole('heading', { level: 2, name: '3x + 5 = 20' })
      const panel = await findAskPanel()

      await ask(panel, 'Why subtract?')
      await settled(panel, 1)
      expect(sentAt(0).content).toBe('Why subtract?')
      expectPracticeContext(sentAt(0).practiceContext, 'ch-1')
      // No quote was chosen, so the key is not there at all -- not `undefined`.
      expect('quote' in sentAt(0)).toBe(false)
      expectNoAnswerKey(JSON.stringify(sentAt(0)))
      expectNoExerciseWords(JSON.stringify(sentAt(0)))

      // Every question after it carries them too: there is nothing to remember.
      await ask(panel, 'And then?')
      await settled(panel, 2)
      expect(sentAt(1).content).toBe('And then?')
      expectPracticeContext(sentAt(1).practiceContext, 'ch-1')

      // An answer down changes nothing in the request: the ids are the same.
      await userEvent.click(screen.getByRole('radio', { name: /x = 3/ }))
      await ask(panel, 'Is this right?')
      await settled(panel, 3)
      expect(sentAt(2).content).toBe('Is this right?')
      expectPracticeContext(sentAt(2).practiceContext, 'ch-1')
      expectNoAnswerKey(JSON.stringify(sentAt(2)))

      // Another exercise: another challenge id.
      await userEvent.click(screen.getByRole('radio', { name: /x = 5/ }))
      await userEvent.click(screen.getByRole('button', { name: 'Check answer' }))
      await userEvent.click(await screen.findByRole('button', { name: 'Next question' }))
      await screen.findByRole('heading', { level: 2, name: 'What is 12 ÷ 4?' })
      await ask(panel, 'How do I divide?')
      await settled(panel, 4)
      expect(sentAt(3).content).toBe('How do I divide?')
      expectPracticeContext(sentAt(3).practiceContext, 'ch-2')
    })

    it('sends a failed message again as it was, ids and all', async () => {
      // The first send and the retry fail before the server has them.
      streamMock()
        .mockRejectedValueOnce(new TypeError('Failed to fetch'))
        .mockRejectedValueOnce(new TypeError('Failed to fetch'))
        .mockResolvedValue('streamed')
      vi.mocked(getGenerationProgress).mockRejectedValue(
        new ApiError('not found', { status: 404, code: 'message_command_not_found' }),
      )
      open('/chapter/u-5/l-2')
      await screen.findByRole('heading', { level: 2, name: '3x + 5 = 20' })
      const panel = await findAskPanel()

      await ask(panel, 'Why subtract?')
      await settled(panel, 1)
      expectPracticeContext(sentAt(0).practiceContext, 'ch-1')
      await userEvent.click(await within(panel).findByRole('button', { name: 'Send again' }, { timeout: 5000 }))

      // Sent again, it is the same message: same words, same key, same ids.
      await settled(panel, 2)
      expect(sentAt(1).content).toBe(sentAt(0).content)
      expect(sentAt(1).idempotencyKey).toBe(sentAt(0).idempotencyKey)
      expect(sentAt(1).practiceContext).toEqual(sentAt(0).practiceContext)
      expect(await within(panel).findByRole('button', { name: 'Send again' }, { timeout: 5000 })).toBeInTheDocument()

      // A new question carries them just the same.
      await ask(panel, 'Where do I start?')
      await settled(panel, 3)
      expect(sentAt(2).content).toBe('Where do I start?')
      expectPracticeContext(sentAt(2).practiceContext, 'ch-1')
    })
  })
})

describe('「问这段」, ask about this', () => {
  it('appears by text chosen in the exercise and sends it as a quote on the challenge', async () => {
    const streamMock = vi.mocked(streamConversationMessage)
    streamMock.mockResolvedValue('streamed')
    useAskStore.setState({ ownerId: 'u-1', open: false, conversationId: 'c1', draft: '' })
    vi.mocked(getConversation).mockResolvedValue(emptyThread('c1'))
    open('/chapter/u-5/l-2')
    const prompt = await screen.findByRole('heading', { level: 2, name: '3x + 5 = 20' })
    expect(screen.queryByRole('group', { name: 'Ask about the selected text' })).not.toBeInTheDocument()

    select(prompt)

    const chip = screen.getByRole('group', { name: 'Ask about the selected text' })
    expect(chip).toHaveAttribute('data-quote-chip', 'exercise')
    const askAbout = within(chip).getByRole('button', { name: 'Ask about this' })
    expect(askAbout).toBeEnabled()
    await userEvent.click(askAbout)

    // The chip goes, and the passage waits above the composer.
    expect(screen.queryByRole('group', { name: 'Ask about the selected text' })).not.toBeInTheDocument()
    const panel = await findAskPanel()
    const pending = panel.querySelector('[data-ask-pending-quote]')!
    expect(pending).toHaveAttribute('data-ask-pending-quote', 'challenge')
    expect(within(pending as HTMLElement).getByText('3x + 5 = 20')).toBeInTheDocument()

    await userEvent.type(within(panel).getByRole('textbox', { name: 'Your question' }), 'What does this mean?{Enter}')
    await waitFor(() => expect(streamMock).toHaveBeenCalledTimes(1), { timeout: 5000 })

    const payload = streamMock.mock.calls[0][0].payload
    expect(payload.content).toBe('What does this mean?')
    expect(payload.quote).toEqual({ text: '3x + 5 = 20', source: { kind: 'challenge', id: 'ch-1' } })
    // Exactly the two keys the backend takes, and the two its source takes.
    expect(Object.keys(payload.quote!).sort()).toEqual(['source', 'text'])
    expect(Object.keys(payload.quote!.source).sort()).toEqual(['id', 'kind'])
    // Sent is sent: it does not ride along on the question after it.
    expect(panel.querySelector('[data-ask-pending-quote]')).toBeNull()
  })

  it('cuts a passage over 500 characters and says so above the composer', async () => {
    const streamMock = vi.mocked(streamConversationMessage)
    streamMock.mockResolvedValue('streamed')
    useAskStore.setState({ ownerId: 'u-1', open: false, conversationId: 'c1', draft: '' })
    const long = 'A'.repeat(640)
    vi.mocked(getConversation).mockResolvedValue({
      ...emptyThread('c1'),
      messages: [
        { id: 'a1', conversationId: 'c1', role: 'assistant', content: long, createdAt: '2026-09-28T10:00:01.000Z', status: 'completed', attachments: [] },
      ],
    } as Awaited<ReturnType<typeof getConversation>>)
    open('/chapter/u-5/l-2')
    const panel = await findAskPanel()

    select(await within(panel).findByText(long))
    await userEvent.click(within(screen.getByRole('group', { name: 'Ask about the selected text' })).getByRole('button', { name: 'Ask about this' }))

    const pending = (await findAskPanel()).querySelector('[data-ask-pending-quote]') as HTMLElement
    expect(within(pending).getByRole('status')).toHaveTextContent('shortened to the first 500 characters')

    await userEvent.type(within(await findAskPanel()).getByRole('textbox', { name: 'Your question' }), 'Shorter please{Enter}')
    await waitFor(() => expect(streamMock).toHaveBeenCalledTimes(1), { timeout: 5000 })

    const quote = streamMock.mock.calls[0][0].payload.quote!
    expect(quote.text).toHaveLength(500)
    expect(quote.text).toBe(long.slice(0, 500))
    expect(quote.source).toEqual({ kind: 'message', id: 'a1' })
  })

  it('appears by text chosen in an answer in Ask, and not elsewhere', async () => {
    useAskStore.setState({ ownerId: 'u-1', open: false, conversationId: 'c1', draft: '' })
    vi.mocked(getConversation).mockResolvedValue({
      id: 'c1',
      title: 'Balancing',
      subject: 'physics',
      grade: '8',
      updatedAt: '2026-09-28T10:00:00.000Z',
      messages: [
        { id: 's1', conversationId: 'c1', role: 'student', content: 'Why subtract 5?', createdAt: '2026-09-28T10:00:00.000Z', status: 'completed', attachments: [] },
        { id: 'a1', conversationId: 'c1', role: 'assistant', content: 'It keeps the equation balanced.', createdAt: '2026-09-28T10:00:01.000Z', status: 'completed', attachments: [] },
      ],
    } as Awaited<ReturnType<typeof getConversation>>)
    open('/chapter/u-5/l-2')

    const answer = await within(await findAskPanel()).findByText('It keeps the equation balanced.')
    select(answer)
    expect(screen.getByRole('group', { name: 'Ask about the selected text' })).toHaveAttribute('data-quote-chip', 'answer')

    // The student's own message is not a source.
    select(within(askPanel()).getByText('Why subtract 5?'))
    expect(screen.queryByRole('group', { name: 'Ask about the selected text' })).not.toBeInTheDocument()
  })
})

describe('where 「问这段」 sits', () => {
  // A three-line answer, 100 px to 180 px, with other messages 12 px above and below.
  const block = { top: 100, bottom: 180 }

  it('stays inside the passage it is about, off the messages beside it', () => {
    // First line chosen: no room above inside the answer, so below it.
    expect(chipTop({ top: 110, bottom: 132 }, block)).toBe(136)
    // Last line chosen: above it.
    expect(chipTop({ top: 150, bottom: 172 }, block)).toBe(110)
    // First two lines chosen: no clear room, so over the selection's lower edge, inside the answer.
    expect(chipTop({ top: 110, bottom: 150 }, block)).toBe(144)
    // All of it chosen: outside, above, where there is room.
    expect(chipTop({ top: 100, bottom: 180 }, block)).toBe(60)
    // ...and below at the top of the window.
    expect(chipTop({ top: 20, bottom: 60 }, { top: 20, bottom: 60 })).toBe(64)
  })
})

describe('from a star and back', () => {
  const card = { chapterFrom: { star: '/map/physics/trig/u-5?points=9', constellation: '/map/physics/trig?points=9', lit: false } }

  it('leaves the card with where it is open, and where its constellation is', async () => {
    emulate(1280)
    const map = skyMap(10)
    const star = map.stars.find((candidate) => candidate.unitId === 'demo-sine-cosine')!
    const nebula = map.nebulae.find((candidate) => candidate.topicId === star.nebulaId)!
    render(
      <I18nextProvider i18n={i18n}>
        <MemoryRouter initialEntries={['/map/math/trigonometry/demo-sine-cosine?points=10']}>
          <Routes>
            <Route path="/map/*" element={<StarCard map={map} star={star} nebula={nebula} reducedMotion={false} />} />
            <Route path="*" element={null} />
          </Routes>
          <Where />
        </MemoryRouter>
      </I18nextProvider>,
    )

    await userEvent.click(screen.getByRole('link', { name: 'Continue' }))

    expect(screen.getByTestId('where')).toHaveTextContent('/chapter/demo-sine-cosine')
    expect(JSON.parse(screen.getByTestId('where').dataset.state ?? 'null')).toEqual({
      chapterFrom: { star: '/map/math/trigonometry/demo-sine-cosine?points=10', constellation: `/map/math/${star.nebulaId}?points=10`, lit: false },
    })
  })

  // An island goes back to its planet's map (`islandPage859.test.tsx`); this is what the pages beside it go by.
  it('leads back to the card, and to the constellation once the star was lit here', () => {
    const { star: at, constellation } = card.chapterFrom
    expect(backToCard(card, false)).toBe(at)
    expect(backToCard(card, true)).toBe(constellation)
    expect(backToCard({ chapterFrom: { ...card.chapterFrom, lit: true } }, true)).toBe(at)
  })

  it('takes no other address from the state', () => {
    for (const bad of ['https://evil.example/map/', '//evil.example', '/me', 3, null]) {
      expect(backToCard({ chapterFrom: { ...card.chapterFrom, star: bad } }, false)).toBeNull()
      expect(backToCard({ chapterFrom: { ...card.chapterFrom, constellation: bad } }, true)).toBeNull()
      expect(backToConstellation({ chapterFrom: { ...card.chapterFrom, constellation: bad } })).toBeNull()
    }
    expect(backToCard(null, false)).toBeNull()
    expect(backToConstellation(null)).toBeNull()
  })
})

describe('lit is the star map\'s word (#342)', () => {
  it('does not call the point lit when every lesson is done but the sky says it is not', async () => {
    completed = new Set(['l-1', 'l-2', 'l-3'])
    star = { state: 'in_progress', unmetExercises: 2 }
    open('/chapter/u-5')

    expect(await screen.findByRole('progressbar', { name: 'Chapter progress' })).toHaveAttribute('aria-valuetext', '3 of 3 lessons done. 2 more exercises to answer right before this star lights up.')
    expect(screen.getByText('2 more exercises to answer right before this star lights up.')).toBeVisible()
    expect(screen.queryByText('This star is lit.')).not.toBeInTheDocument()
  })

  it('calls it lit when the sky does', async () => {
    completed = new Set(['l-1', 'l-2', 'l-3'])
    star = { state: 'lit', unmetExercises: 0 }
    open('/chapter/u-5')

    expect(await screen.findByText('This star is lit.')).toBeInTheDocument()
    // The whole chapter: cheering, and moving (#592).
    const murmi = document.querySelector('[data-isle-murmi] [data-murmi]')
    expect(murmi).toHaveAttribute('data-murmi', 'cheering')
    expect(murmi).toHaveAttribute('data-murmi-animated')
  })

  it('says only how many lessons are left when the sky cannot be read', async () => {
    vi.mocked(getKnowledgeMap).mockRejectedValue(new ApiError('upstream', { status: 503 }))
    open('/chapter/u-5')

    expect(await screen.findByRole('progressbar', { name: 'Chapter progress' })).toHaveAttribute('aria-valuetext', '1 of 3 lessons done. 2 lessons to go.')
    expect(screen.queryByText(/lights|is lit/)).not.toBeInTheDocument()
  })
})

describe('an answer moves the sky and the review (#342)', () => {
  it('reads the star map and what is due again after an answer, and leaves the lesson as it is', async () => {
    const client = open('/chapter/u-5/l-2')
    await userEvent.click(await screen.findByRole('radio', { name: /x = 5/ }))
    const invalidate = vi.spyOn(client, 'invalidateQueries')
    await userEvent.click(screen.getByRole('button', { name: 'Check answer' }))
    await screen.findByRole('button', { name: 'Next question' })

    const keys = invalidate.mock.calls.map(([filters]) => filters?.queryKey)
    expect(keys).toEqual(
      expect.arrayContaining([
        // The sky (a full one, read again now) and the stars around the point (#503).
        ['practice', 'knowledge-map', ''],
        ['practice', 'knowledge-map-stars'],
        ['practice', 'review-due'],
        ['practice', 'review-summary'],
      ]),
    )
    expect(keys).not.toContainEqual(['practice'])
    expect(keys).not.toContainEqual(['practice', 'lessons', 'l-2'])
  })
})

describe('a lesson read again in the background (#342)', () => {
  it('keeps the exercise when the sky could not be read and an answer asks for it again', async () => {
    // Failed (and failed its one retry, #368); asked again, it is on the wire for as long as a slow network keeps it.
    vi.mocked(getKnowledgeMap)
      .mockRejectedValueOnce(new ApiError('upstream', { status: 503 }))
      .mockRejectedValueOnce(new ApiError('upstream', { status: 503 }))
      .mockImplementation(() => new Promise(() => {}))
    open('/chapter/u-5/l-2')

    await userEvent.click(await screen.findByRole('radio', { name: /x = 5/ }))
    await userEvent.click(screen.getByRole('button', { name: 'Check answer' }))

    expect(await screen.findByRole('button', { name: 'Next question' })).toBeInTheDocument()
    await waitFor(() => expect(getKnowledgeMap).toHaveBeenCalledTimes(3))
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 0))
    })
    // Taken away and put back, the run would start over: the verdict is the tell.
    expect(screen.getByRole('button', { name: 'Next question' })).toBeInTheDocument()
    expect(screen.getByRole('radio', { name: /x = 5/ })).toBeChecked()
  })


  it('stays on the finished lesson when reading it again fails', async () => {
    vi.mocked(getPracticeLesson).mockResolvedValueOnce(lesson).mockRejectedValue(new ApiError('upstream', { status: 503 }))
    open('/chapter/u-5/l-2')

    await userEvent.click(await screen.findByRole('radio', { name: /x = 5/ }))
    await userEvent.click(screen.getByRole('button', { name: 'Check answer' }))
    await userEvent.click(await screen.findByRole('button', { name: 'Next question' }))
    await userEvent.type(await screen.findByRole('textbox', { name: 'Your answer' }), '3{Enter}')
    await userEvent.click(await screen.findByRole('button', { name: 'Finish lesson' }))

    expect(await screen.findByRole('heading', { name: 'Lesson complete' })).toBeInTheDocument()
    // Finishing reads every practice query again; this one fails.
    await waitFor(() => expect(getPracticeLesson).toHaveBeenCalledTimes(2))
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 0))
    })
    expect(screen.getByRole('heading', { name: 'Lesson complete' })).toBeInTheDocument()
    expect(screen.queryByText('The lesson could not be loaded.')).not.toBeInTheDocument()
  })
})

describe('where the chapter learns its topic (stoa-backend#844)', () => {
  it('takes it from the sky on hand, without the whole catalog', async () => {
    open('/chapter/u-5', { fromMap: true })

    expect(await screen.findByRole('heading', { level: 1, name: 'Linear equations' })).toBeInTheDocument()
    expect(stones()).toHaveLength(3)
    expect(getPracticeRoadmap).toHaveBeenCalledTimes(1)
    expect(getPracticeRoadmap).toHaveBeenCalledWith('physics', 'algebra')
    expect(getCurriculumCatalog).not.toHaveBeenCalled()
  })

  it('opened on its own, needs only the first of the sky and the catalog to arrive', async () => {
    vi.mocked(getCurriculumCatalog).mockRejectedValue(new ApiError('upstream', { status: 503 }))
    open('/chapter/u-5')

    expect(await screen.findByRole('heading', { level: 1, name: 'Linear equations' })).toBeInTheDocument()
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
  })

  it('asks the catalog about a point the sky does not hold', async () => {
    vi.mocked(getKnowledgeMap).mockImplementation(async () => ({ ...knowledgeMap(), stars: [] }))
    open('/chapter/u-5')

    expect(await screen.findByRole('heading', { level: 1, name: 'Linear equations' })).toBeInTheDocument()
    expect(getCurriculumCatalog).toHaveBeenCalledTimes(1)
    expect(getPracticeRoadmap).toHaveBeenCalledTimes(1)
  })
})

describe('a chapter read again in the background (#417)', () => {
  const upstream = () => new ApiError('upstream', { status: 503 })

  async function finishLesson() {
    await userEvent.click(await screen.findByRole('radio', { name: /x = 5/ }))
    await userEvent.click(screen.getByRole('button', { name: 'Check answer' }))
    await userEvent.click(await screen.findByRole('button', { name: 'Next question' }))
    await userEvent.type(await screen.findByRole('textbox', { name: 'Your answer' }), '3{Enter}')
    await userEvent.click(await screen.findByRole('button', { name: 'Finish lesson' }))
    expect(await screen.findByRole('heading', { name: 'Lesson complete' })).toBeInTheDocument()
  }

  async function settle() {
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 0))
    })
  }

  /** How full the completion screen's star ring is drawn. */
  function ringFilled() {
    const ring = document.querySelector('[data-stage-done] circle[stroke-dasharray]')
    if (!ring) return null
    const [drawn, whole] = ring.getAttribute('stroke-dasharray')!.split(' ').map(Number)
    return drawn / whole
  }

  it('keeps the progress, the ring and the next lesson when the roadmap cannot be read again', async () => {
    vi.mocked(getPracticeRoadmap).mockImplementationOnce(async () => roadmap()).mockRejectedValue(upstream())
    open('/chapter/u-5/l-2')

    await finishLesson()
    // Finishing reads every practice query again; the roadmap fails.
    await waitFor(() => expect(getPracticeRoadmap).toHaveBeenCalledTimes(2))
    await settle()

    // The chapter on hand is from before the lesson was finished: it is counted all the same.
    expect(screen.getByText('2 of 3 lessons in Linear equations done')).toBeInTheDocument()
    expect(ringFilled()).toBeCloseTo(2 / 3)
    expect(screen.getByRole('link', { name: 'Next lesson: Equations with brackets' })).toHaveAttribute('href', '/chapter/u-5/l-3')
  })

  it('keeps them, and leaves the catalog alone, when no sky places the point', async () => {
    vi.mocked(getKnowledgeMap).mockRejectedValue(upstream())
    open('/chapter/u-5/l-2')

    await finishLesson()
    await waitFor(() => expect(getPracticeRoadmap).toHaveBeenCalledTimes(2))
    await settle()
    // Finishing a lesson changes nothing in it (stoa-backend#844).
    expect(getCurriculumCatalog).toHaveBeenCalledTimes(1)

    expect(screen.getByText('2 of 3 lessons in Linear equations done')).toBeInTheDocument()
    expect(ringFilled()).toBeCloseTo(2 / 3)
    expect(screen.getByRole('link', { name: 'Next lesson: Equations with brackets' })).toHaveAttribute('href', '/chapter/u-5/l-3')
  })

  it('still leads the last lesson to the star map when the roadmap cannot be read again', async () => {
    completed.add('l-3')
    vi.mocked(getPracticeRoadmap).mockImplementationOnce(async () => roadmap()).mockRejectedValue(upstream())
    open('/chapter/u-5/l-2')

    await finishLesson()
    await waitFor(() => expect(getPracticeRoadmap).toHaveBeenCalledTimes(2))
    await settle()

    expect(screen.getByText('Every lesson in Linear equations is done.')).toBeInTheDocument()
    expect(ringFilled()).toBeCloseTo(1)
    expect(screen.getByRole('link', { name: 'See it on the star map' })).toHaveAttribute('href', '/map/physics/algebra/u-5')
  })

  it('keeps the chapter on its page when the roadmap still cannot be read', async () => {
    vi.mocked(getPracticeRoadmap).mockImplementationOnce(async () => roadmap()).mockRejectedValue(upstream())
    open('/chapter/u-5/l-2')

    await finishLesson()
    await userEvent.click(screen.getByRole('link', { name: 'Back to the chapter' }))

    expect(await screen.findByRole('heading', { level: 1, name: 'Linear equations' })).toBeInTheDocument()
    // Opened, the chapter asks again, and fails again.
    await waitFor(() => expect(getPracticeRoadmap).toHaveBeenCalledTimes(3))
    await settle()
    expect(screen.getByRole('heading', { level: 1, name: 'Linear equations' })).toBeInTheDocument()
    expect(stones()).toHaveLength(3)
    expect(screen.queryByText('The chapter could not be loaded.')).not.toBeInTheDocument()
  })

  it('keeps the chapter on its page when the catalog cannot be read again', async () => {
    vi.mocked(getKnowledgeMap).mockRejectedValue(upstream())
    const client = open('/chapter/u-5')
    expect(await screen.findByRole('heading', { level: 1, name: 'Linear equations' })).toBeInTheDocument()

    vi.mocked(getCurriculumCatalog).mockRejectedValue(upstream())
    await act(() => client.invalidateQueries({ queryKey: ['practice'] }))
    await settle()

    expect(getCurriculumCatalog).toHaveBeenCalledTimes(2)
    expect(screen.getByRole('heading', { level: 1, name: 'Linear equations' })).toBeInTheDocument()
    expect(screen.getByRole('progressbar', { name: 'Chapter progress' })).toHaveAttribute('aria-valuetext', expect.stringMatching(/^1 of 3 lessons done\./))
    expect(screen.queryByText('The chapter could not be loaded.')).not.toBeInTheDocument()
  })

  it('still says the chapter could not be loaded when neither the sky nor the catalog arrived', async () => {
    vi.mocked(getKnowledgeMap).mockRejectedValue(upstream())
    vi.mocked(getCurriculumCatalog).mockRejectedValueOnce(upstream())
    open('/chapter/u-5')

    expect(await screen.findByRole('alert')).toHaveTextContent('The chapter could not be loaded.')
    expect(getPracticeRoadmap).not.toHaveBeenCalled()

    // Try again reads the catalog again, and the chapter opens.
    await userEvent.click(screen.getByRole('button', { name: 'Try again' }))
    expect(await screen.findByRole('heading', { level: 1, name: 'Linear equations' })).toBeInTheDocument()
  })

  it('still says the chapter could not be loaded when the roadmap never arrived', async () => {
    vi.mocked(getPracticeRoadmap).mockRejectedValueOnce(upstream())
    open('/chapter/u-5')

    expect(await screen.findByRole('alert')).toHaveTextContent('The chapter could not be loaded.')

    await userEvent.click(screen.getByRole('button', { name: 'Try again' }))
    expect(await screen.findByRole('heading', { level: 1, name: 'Linear equations' })).toBeInTheDocument()
    expect(getPracticeRoadmap).toHaveBeenCalledTimes(2)
  })
})

describe('a knowledge point that builds on points not lit yet (ADR 0004, #484)', () => {
  it('says which to learn first on the chapter, each a link to its star, and keeps every lesson open', async () => {
    star = { state: 'ready', unmetExercises: 9, unlitPrerequisiteIds: ['u-1'] }
    open('/chapter/u-5')

    await screen.findByRole('heading', { level: 1, name: 'Linear equations' })
    expect(stones().map((stone) => stone.getAttribute('href'))).toEqual(['/chapter/u-5/l-1', '/chapter/u-5/l-2', '/chapter/u-5/l-3'])
    expect(screen.queryByText(/locked/i)).not.toBeInTheDocument()
    const more = await openMore()
    expect(more.getByRole('heading', { name: 'Best learned first' })).toBeInTheDocument()
    const link = more.getByRole('link', { name: 'Fractions' })
    expect(link).toHaveAttribute('href', '/map/physics/algebra/u-1')
    expect(link).toHaveClass('min-h-11')
    expect(more.getAllByRole('link', { name: /^Skip this lesson/ }).length).toBeGreaterThan(0)
  })

  it('opens a deep link on the exercise', async () => {
    star = { state: 'ready', unmetExercises: 9, unlitPrerequisiteIds: ['u-1'] }
    open('/chapter/u-5/l-2')

    expect(await screen.findByRole('heading', { level: 2, name: '3x + 5 = 20' })).toBeInTheDocument()
  })

  it('opens a point a backend from before it still calls locked, and does not break', async () => {
    star = { state: 'locked', unmetExercises: 9 }
    open('/chapter/u-5')

    await screen.findByRole('heading', { level: 1, name: 'Linear equations' })
    expect(stones()[1]).toHaveAttribute('aria-current', 'step')
    expect(screen.queryByText(/locked/i)).not.toBeInTheDocument()
  })

  it('says nothing to learn first once the point is lit', async () => {
    star = { state: 'lit', unmetExercises: 0, unlitPrerequisiteIds: [] }
    open('/chapter/u-5')

    await screen.findByRole('heading', { level: 1, name: 'Linear equations' })
    expect((await openMore()).queryByRole('heading', { name: 'Best learned first' })).not.toBeInTheDocument()
  })
})

describe('the keyboard through an exercise (#342)', () => {
  it('goes to the lit button with the verdict when the answer was sent with Enter', async () => {
    open('/chapter/u-5/l-2')
    await userEvent.click(await screen.findByRole('radio', { name: /x = 5/ }))
    await userEvent.click(screen.getByRole('button', { name: 'Check answer' }))
    await userEvent.click(await screen.findByRole('button', { name: 'Next question' }))

    await userEvent.type(await screen.findByRole('textbox', { name: 'Your answer' }), '4{Enter}')
    expect(await screen.findByRole('button', { name: 'Try again' })).toHaveFocus()
  })

  it('goes back to the first piece of an ordering after Try again', async () => {
    vi.mocked(getPracticeLesson).mockResolvedValue({
      ...lesson,
      challenges: [
        challenge('ch-9', { type: 'ordering', prompt: 'Smallest first', options: ['1/6', '2/6', '3/4'], correctAnswer: ['1/6', '2/6', '3/4'] }),
      ],
    })
    open('/chapter/u-5/l-2')

    await userEvent.click(await screen.findByRole('button', { name: '2/6' }))
    await userEvent.click(screen.getByRole('button', { name: 'Check answer' }))
    const again = await screen.findByRole('button', { name: 'Try again' })
    expect(again).toHaveFocus()
    await userEvent.keyboard('{Enter}')

    expect(screen.getByRole('button', { name: '1/6' })).toHaveFocus()
  })
})

describe('a hint (#408)', () => {
  it('arrives in a region that was there before it, so it is read', async () => {
    open('/chapter/u-5/l-2')
    await screen.findByRole('heading', { level: 2, name: '3x + 5 = 20' })
    const region = document.querySelector<HTMLElement>('[data-stage-hint]')
    expect(region).toHaveAttribute('role', 'status')
    expect(region).toBeEmptyDOMElement()

    await userEvent.click(screen.getByRole('button', { name: 'Hint' }))

    await waitFor(() => expect(region).toHaveTextContent('Take 5 from both sides.'))
    expect(document.querySelector('[data-stage-hint]')).toBe(region)
  })

  it('says so in the same region when none could be had', async () => {
    vi.mocked(getPracticeHint).mockRejectedValueOnce(new ApiError('busy', { status: 503 }))
    open('/chapter/u-5/l-2')
    await screen.findByRole('heading', { level: 2, name: '3x + 5 = 20' })
    const region = document.querySelector<HTMLElement>('[data-stage-hint]')

    await userEvent.click(screen.getByRole('button', { name: 'Hint' }))

    await waitFor(() => expect(region).toHaveTextContent('No hint right now. Try again in a moment.'))
    expect(document.querySelector('[data-stage-hint]')).toBe(region)
  })
})

describe('figures (#504)', () => {
  const svg = (inner: string) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 80">${inner}</svg>`
  const CONE = svg('<polygon points="10,70 60,10 110,70" fill="#bbbbbb" stroke="#000000"/><text x="60" y="78">Kegel</text>')

  it('shows the question’s figure under it and each option’s with its letter', async () => {
    vi.mocked(getPracticeLesson).mockResolvedValue({
      ...lesson,
      challenges: [
        challenge('ch-1', {
          prompt: 'Welcher Körper ist ein Kegel?',
          figure: CONE,
          options: ['A', 'B', 'C'],
          optionFigures: [svg('<rect width="40" height="40"/>'), svg('<circle cx="40" cy="40" r="30"/>'), ''],
          correctAnswer: 'B',
        }),
        lesson.challenges[1],
      ],
    })
    open('/chapter/u-5/l-2', { width: 375 })

    const heading = await screen.findByRole('heading', { level: 2, name: 'Welcher Körper ist ein Kegel?' })
    const figure = screen.getByRole('img', { name: 'Welcher Körper ist ein Kegel?' })
    // Under the question, in the passage a quote is taken from.
    expect(heading.compareDocumentPosition(figure) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    expect(figure.closest('[data-quote-source="exercise"]')).toBe(heading.closest('[data-quote-source="exercise"]'))
    expect(figure.querySelector('svg text')).toHaveTextContent('Kegel')

    const options = screen.getAllByRole('radio').map((radio) => radio.closest('label')!)
    expect(options.map((label) => label.querySelectorAll('[data-exercise-figure] svg').length)).toEqual([1, 1, 0])

    await userEvent.click(screen.getByRole('radio', { name: 'B' }))
    await userEvent.click(screen.getByRole('button', { name: 'Check answer' }))
    expect(submitChallengeAnswer).toHaveBeenCalledWith('ch-1', { answer: 'B' })
  })

  it('shows no figure for a question that has none', async () => {
    open('/chapter/u-5/l-2')
    await screen.findByRole('heading', { level: 2, name: '3x + 5 = 20' })
    expect(document.querySelector('[data-exercise-figure]')).toBeNull()
  })
})

describe('the explanation cards and the strip (#788)', () => {
  const sections = [
    { id: 'card-1', title: 'What balancing means', body: 'Do the same to both sides.' },
    { id: 'card-2', title: 'Undo in reverse', body: 'Take away first, then divide.' },
  ]

  it('counts no question and offers no hint while the cards are read, on a phone', async () => {
    vi.mocked(getPracticeLesson).mockResolvedValue({ ...lesson, sections })
    open('/chapter/u-5/l-2', { width: 375 })

    await screen.findByRole('region', { name: 'Explanation' })
    expect(screen.queryByText(/Question 1 of 2/)).toBeNull()
    expect(screen.queryByRole('button', { name: 'Hint' })).toBeNull()
    expect(getPracticeHint).not.toHaveBeenCalled()

    await userEvent.click(screen.getByRole('button', { name: 'Start the exercises' }))
    await screen.findByRole('heading', { level: 2, name: '3x + 5 = 20' })
    expect(screen.getByText(/Question 1 of 2/)).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Hint' })).toBeInTheDocument()
  })

  it.each([375, 1280])('opens the cards again from an exercise and comes back to it as it was (%ipx)', async (width) => {
    vi.mocked(getPracticeLesson).mockResolvedValue({ ...lesson, sections })
    open('/chapter/u-5/l-2', { width })

    // Not over the cards themselves.
    await screen.findByRole('region', { name: 'Explanation' })
    expect(screen.queryByRole('button', { name: 'Read the explanation again' })).toBeNull()
    await userEvent.click(screen.getByRole('button', { name: 'Start the exercises' }))

    await screen.findByRole('heading', { level: 2, name: '3x + 5 = 20' })
    await userEvent.click(screen.getByRole('radio', { name: 'x = 5' }))
    await userEvent.click(screen.getByRole('button', { name: 'Check answer' }))
    await screen.findByText('Correct')

    await userEvent.click(screen.getByRole('button', { name: 'Read the explanation again' }))
    const cards = await screen.findByRole('region', { name: 'Explanation' })
    expect(within(cards).getByRole('heading', { level: 2, name: 'Explanation' })).toHaveFocus()
    expect(screen.queryByText(/Question 1 of 2/)).toBeNull()
    expect(screen.queryByRole('button', { name: 'Start the exercises' })).toBeNull()

    await userEvent.click(screen.getByRole('button', { name: 'Back to the exercises' }))
    // The answer checked and its verdict are still there, and the way on.
    expect(await screen.findByRole('heading', { level: 2, name: '3x + 5 = 20' })).toBeInTheDocument()
    expect(screen.getByText('Correct')).toBeInTheDocument()
    expect(screen.getByRole('radio', { name: 'x = 5' })).toBeChecked()
    expect(screen.getByText(/Question 1 of 2/)).toBeInTheDocument()
    expect(submitChallengeAnswer).toHaveBeenCalledTimes(1)
    await userEvent.click(screen.getByRole('button', { name: 'Next question' }))
    expect(await screen.findByRole('heading', { level: 2, name: 'What is 12 ÷ 4?' })).toBeInTheDocument()
  })

  it('offers no way back to cards a lesson does not have', async () => {
    vi.mocked(getPracticeLesson).mockResolvedValue({ ...lesson, sections: [] })
    open('/chapter/u-5/l-2', { width: 375 })
    await screen.findByRole('heading', { level: 2, name: '3x + 5 = 20' })
    expect(screen.queryByRole('button', { name: 'Read the explanation again' })).toBeNull()
  })
})

describe('a drawing on a grid in a lesson (#788)', () => {
  const GRID = {
    xMin: 0,
    xMax: 10,
    yMin: 0,
    yMax: 8,
    step: 1,
    axes: true,
    labels: ['A', 'B'],
    given: { points: [], segments: [], polygons: [] },
    limits: { points: 26, segments: 30, polygons: 6 },
  }
  const SOLUTION = { points: [{ label: 'A', x: 2, y: 3 }], segments: [], polygons: [] }

  /** Lays the grid out at 1 px a viewbox unit (40 a step, 30 margin) and taps (x, y). */
  function tap(x: number, y: number) {
    const surface = document.querySelector<HTMLElement>('[data-grid-surface]')!
    const svg = surface.querySelector('svg')!
    svg.getBoundingClientRect = () => ({ left: 0, top: 0, width: 460, height: 380, right: 460, bottom: 380, x: 0, y: 0, toJSON: () => ({}) })
    fireEvent.click(surface, { clientX: 30 + x * 40, clientY: 30 + (8 - y) * 40 })
  }

  async function drawAndCheck(correct: boolean) {
    vi.mocked(getPracticeLesson).mockResolvedValue({
      ...lesson,
      challenges: [
        challenge('grid-1', { type: 'grid_drawing', prompt: 'Draw the point A(2|3).', grid: GRID, options: undefined }),
        lesson.challenges[1],
      ],
    })
    vi.mocked(submitChallengeAnswer).mockResolvedValue({
      challengeId: 'grid-1',
      correct,
      feedback: correct ? 'Right where it belongs.' : 'Look at the axes again.',
      attemptsRemaining: correct ? 2 : 1,
      standardDrawing: SOLUTION,
    })
    open('/chapter/u-5/l-2')
    await screen.findByRole('heading', { level: 2, name: 'Draw the point A(2|3).' })
    tap(2, 3)
    await userEvent.click(screen.getByRole('button', { name: 'Check answer' }))
    expect(submitChallengeAnswer).toHaveBeenCalledWith('grid-1', { answer: SOLUTION })
  }

  it('shows a right drawing under a right answer, as the review does', async () => {
    await drawAndCheck(true)
    await screen.findByText('Correct')
    const block = document.querySelector<HTMLElement>('[data-stage-standard-drawing]')!
    expect(block).not.toBeNull()
    expect(within(block).getByText('A right drawing')).toBeInTheDocument()
    expect(within(block).getByRole('img', { name: /^A right drawing: A\(2\|3\)$/ })).toBeInTheDocument()
    expect(within(block).getByText('Other drawings can be right too.')).toBeInTheDocument()
  })

  it('holds it back from a wrong answer', async () => {
    await drawAndCheck(false)
    await screen.findByText('Not quite')
    expect(document.querySelector('[data-stage-standard-drawing]')).toBeNull()
  })
})
