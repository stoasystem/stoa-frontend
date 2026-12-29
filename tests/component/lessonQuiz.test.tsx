/**
 * Skipping and the short quiz on the practice stage, through the real API
 * layer against a mocked backend (MSW) and the real `practiceLessonReducer`.
 *
 * The quiz is the backend's (stoa-backend#92 / #83). The frontend used to draw
 * the paper and judge it itself, pass the student on its own say-so, and then
 * call `POST /practice/lessons/:id/complete`, which answered 409
 * `lesson_exercises_unanswered` -- so nobody could ever finish a lesson that
 * way. These tests pin the other half of the contract:
 *
 * - the paper, the verdict, the hearts and what is left all come off the wire,
 *   and the stage believes them even when they contradict what it could have
 *   worked out itself;
 * - a pass sends the credential it was given to `complete`;
 * - every refusal the three endpoints name gets its own sentence;
 * - in a quiz: no hints, Ask off, no skip;
 * - the ordinary lesson path still completes with no body at all.
 */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { readFileSync } from 'node:fs'
import path from 'node:path'
import { act, render, screen, waitFor, within } from '@testing-library/react'
import userEvent, { type UserEvent } from '@testing-library/user-event'
import { http, HttpResponse } from 'msw'
import { I18nextProvider } from 'react-i18next'
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom'
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import i18n from '@/i18n'
import { ChapterPage, LessonStagePage } from '@/pages/chapter/ChapterPages'
import { ApiError } from '@/services/api/httpClient'
import { resetAsk } from '@/store/askStore'
import { type CurrentUser, useAuthStore } from '@/store/authStore'
import { mswServer } from '../mswServer'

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
// Ask's own services: not what these tests are about.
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

// ---------------------------------------------------------------------------
// The backend
// ---------------------------------------------------------------------------

const API = 'https://api.test'
const LESSONS = [
  { id: 'l-1', title: 'What an equation says', order: 1, exercises: 2 },
  { id: 'l-2', title: 'Balancing both sides', order: 2, exercises: 6 },
  { id: 'l-3', title: 'Equations with brackets', order: 3, exercises: 3 },
  { id: 'l-4', title: 'Word problems', order: 4, exercises: 2 },
]
const FAR_FUTURE = '2099-01-01T00:00:00+00:00'

type Refusal = { status: number; code: string; extra?: Record<string, unknown> }
type QuizSession = {
  quizId: string
  lessonId: string
  kind: 'skip' | 'testOut'
  queue: string[]
  mistakes: number
  status: 'inProgress' | 'passed' | 'failed'
  /** The last answer judged and its reply: the same exercise again gets this back. */
  last: { exerciseId: string; reply: Record<string, unknown> } | null
}
type Seen = {
  starts: { lessonId: string; kind: unknown }[]
  quizAnswers: { quizId: string; exerciseId: unknown; answer: unknown }[]
  answers: { id: string; answer: unknown }[]
  completes: { lessonId: string; credential: unknown }[]
  hints: unknown[]
}

/** What the mocked backend decides. Each test bends only what it is about. */
type Rules = {
  mistakesAllowed: number
  judge: (challengeId: string, answer: unknown) => boolean
  paper: (all: string[], kind: 'skip' | 'testOut') => string[]
  startRefusal: Refusal | null
  answerRefusal: Refusal | null
  completeRefusal: Refusal | null
  /** Quiz answers (1-based) the backend judges and whose reply is then lost on the way back. */
  loseReply: number[]
  /** The approved hint for an exercise, null for none; `fail` drops the request. */
  hint: (challengeId: string) => string | null | 'fail'
  /** Exercises the backend lists with `hintAvailable: false`. */
  noHint: string[]
  /** Whether every exercise carries a figure, its word in the request's language (#504). */
  figures: boolean
}

let completed: Set<string>
let answeredRight: Set<string>
let quizzes: Map<string, QuizSession>
let credentials: Map<string, { lessonId: string }>
let seen: Seen
let rules: Rules
let quizCounter: number

/** Every lesson is open (ADR 0004); the first one not done is up next. */
function statusOf(id: string) {
  if (completed.has(id)) return 'completed'
  const index = LESSONS.findIndex((lesson) => lesson.id === id)
  const first = LESSONS.findIndex((lesson) => !completed.has(lesson.id))
  return first === index ? 'current' : 'available'
}

// Exercise n of a lesson: "Exercise n: what is n × 2?", answered 2n.
const exerciseId = (lessonId: string, n: number) => `${lessonId}-e${n}`
const right = (id: string) => String(Number(id.split('-e')[1]) * 2)
const exerciseIds = (lessonId: string) =>
  Array.from({ length: LESSONS.find((lesson) => lesson.id === lessonId)!.exercises }, (_, i) =>
    exerciseId(lessonId, i + 1),
  )

/** A figure's word, as the backend picks the figure for the request's `Accept-Language`. */
const CONE: Record<string, string> = { en: 'Cone', de: 'Kegel', fr: 'Cône', it: 'Cono' }
const spoken = (request: Request) => request.headers.get('Accept-Language') ?? 'en'

function exerciseBody(challengeId: string, language = 'en') {
  const lessonId = challengeId.split('-e')[0]
  const n = Number(challengeId.split('-e')[1])
  return {
    challengeId,
    lessonId,
    unitId: 'u-5',
    subjectId: 'physics',
    gradeLevel: '8',
    topicId: 'algebra',
    topic: 'Multiply.',
    type: 'text_input',
    prompt: `Exercise ${n}: what is ${n} × 2?`,
    hintAvailable: !rules.noHint.includes(challengeId),
    ...(rules.figures
      ? { figure: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 40"><text x="5" y="25">${CONE[language] ?? CONE.en}</text></svg>` }
      : {}),
  }
}

function lessonBody(lessonId: string, language = 'en') {
  const meta = LESSONS.find((lesson) => lesson.id === lessonId)!
  return {
    id: lessonId,
    unitId: 'u-5',
    subjectId: 'physics',
    gradeLevel: '8',
    topicId: 'algebra',
    title: meta.title,
    topic: 'Linear equations',
    difficulty: 'practice',
    status: statusOf(lessonId),
    estimatedMinutes: 10,
    challenges: exerciseIds(lessonId).map((id) => exerciseBody(id, language)),
  }
}

/** The backend's refusal shape: FastAPI's `detail` with a code inside. */
const refuse = ({ status, code, extra }: Refusal) =>
  HttpResponse.json({ detail: { code, message: `refused: ${code}`, ...extra } }, { status })

function quizView(session: QuizSession, language = 'en') {
  return {
    quizId: session.quizId,
    lessonId: session.lessonId,
    kind: session.kind,
    status: session.status,
    heartsLeft: Math.max(0, rules.mistakesAllowed + 1 - session.mistakes),
    mistakesAllowed: rules.mistakesAllowed,
    remaining: session.queue.length,
    expiresAt: FAR_FUTURE,
    exercise:
      session.status === 'inProgress' && session.queue.length > 0
        ? exerciseBody(session.queue[0], language)
        : null,
  }
}

function backend() {
  mswServer.use(
    http.get(`${API}/practice/curriculum/catalog`, () =>
      HttpResponse.json({
        subjects: [],
        topics: [],
        units: [{ id: 'u-5', subjectId: 'physics', gradeLevel: '8', topicId: 'algebra', title: 'Linear equations', description: '', rolloutState: 'active', order: 2 }],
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
          rolloutState: 'active',
          exerciseCount: lesson.exercises,
          source: 'test',
        })),
        rolloutSubjects: ['physics'],
        includePreview: false,
        source: 'test',
      }),
    ),
    http.get(`${API}/practice/physics/algebra/roadmap`, () =>
      HttpResponse.json({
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
            lessons: LESSONS.map((lesson) => ({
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
            })),
          },
        ],
      }),
    ),
    http.get(`${API}/practice/lessons/:lessonId`, ({ params, request }) =>
      HttpResponse.json(lessonBody(String(params.lessonId), spoken(request))),
    ),
    // The chapter's star, unlit: what the chapter and the stage say about lit and locked is the sky's.
    http.get(`${API}/practice/knowledge-map`, () =>
      HttpResponse.json({
        subjectId: 'physics',
        galaxies: [],
        nebulae: [],
        stars: [{ unitId: 'u-5', name: 'Multiply', nebulaId: 'algebra', order: 1, state: 'in_progress', progress: 0, unmetExercises: 6, reviewDue: 0, recommendation: null, x: 0, y: 0, skills: [], chapter: { lessonCount: 4, lessonsDone: 1, nextLesson: null } }],
        prerequisites: [],
        summary: { lit: 0, total: 1, streakDays: 0, score: 0 },
      }),
    ),
    http.post(`${API}/practice/challenges/:challengeId/answer`, async ({ params, request }) => {
      const id = String(params.challengeId)
      const { answer } = (await request.json()) as { answer: unknown }
      seen.answers.push({ id, answer })
      const correct = answer === right(id)
      if (correct) answeredRight.add(id)
      return HttpResponse.json({
        challengeId: id,
        correct,
        feedback: correct ? 'Well done.' : 'Count again.',
        attemptsRemaining: correct ? 2 : 1,
      })
    }),
    http.post(`${API}/practice/lessons/:lessonId/quiz`, async ({ params, request }) => {
      const lessonId = String(params.lessonId)
      const body = (await request.json()) as { kind: 'skip' | 'testOut' }
      seen.starts.push({ lessonId, kind: body?.kind })
      if (rules.startRefusal) return refuse(rules.startRefusal)
      quizCounter += 1
      const session: QuizSession = {
        quizId: `q-${quizCounter}`,
        lessonId,
        kind: body.kind,
        queue: rules.paper(exerciseIds(lessonId), body.kind),
        mistakes: 0,
        status: 'inProgress',
        last: null,
      }
      quizzes.set(session.quizId, session)
      return HttpResponse.json(quizView(session, spoken(request)))
    }),
    http.post(`${API}/practice/lessons/:lessonId/quiz/:quizId/answer`, async ({ params, request }) => {
      const quizId = String(params.quizId)
      const body = (await request.json()) as Record<string, unknown>
      const { answer, exerciseId } = body
      seen.quizAnswers.push({ quizId, exerciseId, answer })
      // As stoa-backend's QuizAnswerSubmission once #295 makes the exercise
      // required (#589): extra fields are a 422 too.
      if (typeof exerciseId !== 'string' || !exerciseId) return HttpResponse.json({ detail: 'exerciseId' }, { status: 422 })
      if (Object.keys(body).some((key) => key !== 'answer' && key !== 'exerciseId'))
        return HttpResponse.json({ detail: 'extra field' }, { status: 422 })
      if (rules.answerRefusal) return refuse(rules.answerRefusal)
      const session = quizzes.get(quizId)
      if (!session) return refuse({ status: 404, code: 'lesson_quiz_not_found' })

      const asked = session.queue[0]
      if (exerciseId !== asked) {
        // The answer just judged, sent again after its reply was lost: the first verdict.
        if (session.last?.exerciseId === exerciseId) return HttpResponse.json(session.last.reply)
        return refuse({ status: 409, code: 'lesson_quiz_out_of_order' })
      }
      const correct = rules.judge(asked, answer)
      session.queue = session.queue.slice(1)
      if (!correct) {
        session.mistakes += 1
        session.queue = [...session.queue, asked]
      }
      if (session.mistakes > rules.mistakesAllowed) {
        session.status = 'failed'
        session.queue = []
      } else if (session.queue.length === 0) {
        session.status = 'passed'
      }

      const passed = session.status === 'passed'
      const credential = passed ? `cred-${session.quizId}` : null
      if (credential) credentials.set(credential, { lessonId: session.lessonId })
      const reply = {
        ...quizView(session, spoken(request)),
        correct,
        credential,
        credentialExpiresAt: credential ? FAR_FUTURE : null,
      }
      session.last = { exerciseId, reply }
      if (rules.loseReply.includes(seen.quizAnswers.length)) return HttpResponse.error()
      return HttpResponse.json(reply)
    }),
    http.post(`${API}/practice/lessons/:lessonId/complete`, async ({ params, request }) => {
      const lessonId = String(params.lessonId)
      const raw = await request.text()
      const body = raw ? (JSON.parse(raw) as { quizCredential?: string }) : null
      const credential = body?.quizCredential ?? null
      seen.completes.push({ lessonId, credential })
      if (rules.completeRefusal) return refuse(rules.completeRefusal)
      if (credential) {
        const stored = credentials.get(credential)
        if (!stored || stored.lessonId !== lessonId) {
          return refuse({ status: 409, code: 'lesson_quiz_credential_invalid' })
        }
        // One completion per credential, as the backend spends it.
        credentials.delete(credential)
      } else {
        const unanswered = exerciseIds(lessonId).filter((id) => !answeredRight.has(id))
        if (unanswered.length > 0) {
          return refuse({
            status: 409,
            code: 'lesson_exercises_unanswered',
            extra: { unansweredCount: unanswered.length },
          })
        }
      }
      completed.add(lessonId)
      return HttpResponse.json({ lessonId, completed: true, nextLessonId: null, progressPoints: 10, studyStreak: 1, dailyGoalCompleted: false })
    }),
    // As stoa-backend's PracticeHintRequest: the key is required, and a 422 otherwise.
    http.post(`${API}/practice/hints`, async ({ request }) => {
      const body = (await request.json()) as { challengeId?: unknown; idempotencyKey?: unknown }
      seen.hints.push(body)
      const { challengeId, idempotencyKey } = body
      if (typeof challengeId !== 'string' || !challengeId) return HttpResponse.json({ detail: 'challengeId' }, { status: 422 })
      if (typeof idempotencyKey !== 'string' || !/^[A-Za-z0-9._~-]{1,64}$/.test(idempotencyKey))
        return HttpResponse.json({ detail: 'idempotencyKey' }, { status: 422 })
      const hint = rules.hint(challengeId)
      if (hint === 'fail') return HttpResponse.error()
      return HttpResponse.json({ challengeId, hintAvailable: hint !== null, hint })
    }),
  )
}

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
  return <p data-testid="where">{`${location.pathname}${location.search}`}</p>
}

function open(at: string, { width = 1280, reducedMotion = false } = {}) {
  emulate(width, { reducedMotion })
  const client = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } })
  // What AppProviders does when the reader changes language: every cached reply
  // is in the old one, so all of it is read again.
  const relearn = () => void client.invalidateQueries()
  i18n.on('languageChanged', relearn)
  afterUnmount.push(() => i18n.off('languageChanged', relearn))
  render(
    <I18nextProvider i18n={i18n}>
      <QueryClientProvider client={client}>
        <MemoryRouter initialEntries={[at]}>
          <Routes>
            <Route path="/chapter/:unitId" element={<ChapterPage />} />
            <Route path="/chapter/:unitId/:lessonId" element={<LessonStagePage />} />
          </Routes>
          <Where />
        </MemoryRouter>
      </QueryClientProvider>
    </I18nextProvider>,
  )
}

/** The exercise on screen, by its id. */
async function onScreen(lessonId = 'l-2') {
  const prompt = await screen.findByRole('heading', { level: 2, name: /^Exercise \d+:/ })
  const n = Number(prompt.textContent!.match(/^Exercise (\d+):/)![1])
  return exerciseId(lessonId, n)
}

const where = () => screen.getByTestId('where').textContent
const TEST_OUT_NOTE = 'The lesson counts as done. The star lights up once every exercise in this chapter has been answered right at least once.'
const strip = () => document.querySelector('[data-stage-actions]')!
const hearts = () => document.querySelector('[data-quiz-hearts]')
const trouble = () => document.querySelector('[data-quiz-trouble]')

/** Types into the exercise on screen and submits; the reply may be a refusal. */
async function typeAnswer(value: string) {
  const field = document.querySelector<HTMLInputElement>('[data-stage-exercise] input')!
  await user.type(field, `${value}{Enter}`)
}

async function answer(value: string) {
  await typeAnswer(value)
  await screen.findByText(/^(Correct|Not quite)$/)
}

/** Answers the exercise on screen right and goes on. */
async function answerRight(lessonId = 'l-2') {
  const id = await onScreen(lessonId)
  await answer(right(id))
  await user.click(screen.getByRole('button', { name: /^(Next question|Finish lesson|Finish the quiz)$/ }))
  return id
}

/** Answers the exercise on screen wrong; in a quiz, goes on. */
async function answerWrong(lessonId = 'l-2') {
  const id = await onScreen(lessonId)
  await answer('0')
  const go = screen.queryByRole('button', { name: 'Continue' })
  if (go) await user.click(go)
  return id
}

async function skip() {
  const id = await onScreen()
  await user.click(within(strip() as HTMLElement).getByRole('button', { name: 'Skip' }))
  return id
}

/** Every exercise of a quiz answered right, the ids in the order they came. */
async function passQuiz(lessonId = 'l-2') {
  const ids: string[] = []
  for (let step = 0; step < 20 && !screen.queryByRole('heading', { name: 'Lesson complete' }); step += 1) {
    if (!screen.queryByRole('textbox', { name: 'Your answer' })) break
    ids.push(await answerRight(lessonId))
    await waitFor(() =>
      expect(
        screen.queryByRole('heading', { name: 'Lesson complete' }) ??
          screen.queryByRole('textbox', { name: 'Your answer' }) ??
          trouble(),
      ).toBeTruthy(),
    )
  }
  return ids
}

/** Answers the first `rightOnes` right, skips the rest, and takes the quiz. */
async function skipIntoQuiz(rightOnes: number) {
  open('/chapter/u-5/l-2')
  for (let n = 1; n <= 6; n += 1) {
    if (n <= rightOnes) await answerRight()
    else await skip()
  }
  await user.click(await screen.findByRole('button', { name: 'Short quiz' }))
  await screen.findByText(/Quiz · Question 1 of \d+$/)
}

const originalMatchMedia = window.matchMedia
const afterUnmount: (() => void)[] = []
// user-event's default `delay: 0` waits on a real timer between every key and
// pointer step; `delay: null` keeps every action awaited and act()-wrapped and
// drops only the idle timer (#133).
let user: UserEvent

beforeAll(() => mswServer.listen({ onUnhandledRequest: 'error' }))
beforeEach(async () => {
  user = userEvent.setup({ delay: null })
  await i18n.changeLanguage('en')
  completed = new Set(['l-1'])
  answeredRight = new Set()
  quizzes = new Map()
  credentials = new Map()
  quizCounter = 0
  seen = { starts: [], quizAnswers: [], answers: [], completes: [], hints: [] }
  rules = {
    mistakesAllowed: 1,
    judge: (challengeId, value) => value === right(challengeId),
    paper: (all, kind) => (kind === 'testOut' ? all.slice(0, 5) : all),
    startRefusal: null,
    answerRefusal: null,
    completeRefusal: null,
    loseReply: [],
    hint: () => 'Add it to itself.',
    noHint: [],
    figures: false,
  }
  useAuthStore.setState({
    user: { id: 'u-1', name: 'Lina Meier', email: 'lina@example.com', role: 'student' } as CurrentUser,
    accessToken: 'token',
    isAuthenticated: true,
  })
  resetAsk()
  backend()
  // jsdom has no 2D canvas.
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null)
})
afterEach(() => {
  for (const undo of afterUnmount.splice(0)) undo()
  window.matchMedia = originalMatchMedia
  window.getSelection()?.removeAllRanges()
  mswServer.resetHandlers()
  sessionStorage.clear()
  vi.restoreAllMocks()
})
afterAll(() => mswServer.close())

// ---------------------------------------------------------------------------

describe('the quiz is judged by the backend, not here', () => {
  it('asks the backend for the paper, with the kind, and shows what came back', async () => {
    rules.paper = (all) => all.slice(0, 4)
    await skipIntoQuiz(0)

    expect(seen.starts).toEqual([{ lessonId: 'l-2', kind: 'skip' }])
    // Four, because the backend said four -- the lesson has six exercises.
    expect(screen.getByText(/Quiz · Question 1 of 4$/)).toBeInTheDocument()
    expect(await onScreen()).toBe('l-2-e1')
  })

  it('believes a verdict it could have worked out differently itself', async () => {
    // Every answer is right, says the backend, whatever the student typed.
    rules.judge = () => true
    await skipIntoQuiz(0)

    for (let n = 0; n < 6; n += 1) {
      await answer('definitely not the answer')
      expect(screen.getByText('Correct')).toBeInTheDocument()
      await user.click(screen.getByRole('button', { name: /^(Next question|Finish the quiz)$/ }))
    }
    expect(await screen.findByRole('heading', { name: 'Lesson complete' })).toBeInTheDocument()
    expect(seen.quizAnswers.map((item) => item.answer)).toEqual(Array(6).fill('definitely not the answer'))
  })

  // The backend judges the exercise the answer names, not whatever it thinks is
  // being asked (#589); a resend then gets the first verdict back.
  it('names the exercise on screen with every answer, a re-asked one included', async () => {
    await skipIntoQuiz(0)

    const missed = await answerWrong()
    const rest = await passQuiz()
    expect(await screen.findByRole('heading', { name: 'Lesson complete' })).toBeInTheDocument()
    expect(missed).toBe('l-2-e1')
    expect(rest).toEqual(['l-2-e2', 'l-2-e3', 'l-2-e4', 'l-2-e5', 'l-2-e6', 'l-2-e1'])
    expect(seen.quizAnswers.map((item) => item.exerciseId)).toEqual([missed, ...rest])
  })

  it('calls a right answer wrong when the backend does, and loses the quiz on it', async () => {
    rules.judge = () => false
    await skipIntoQuiz(0)

    const id = await onScreen()
    await answer(right(id))
    expect(screen.getByText('Not quite')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Continue' }))
    // On to the next question: the keyboard is on its prompt, not its answer.
    await waitFor(() => expect(document.querySelector('[data-stage-prompt]')).toHaveFocus())
    await answer(right(await onScreen()))
    await user.click(screen.getByRole('button', { name: 'Continue' }))
    expect(await screen.findByRole('heading', { name: 'Not yet' })).toBeInTheDocument()
    expect(seen.completes).toEqual([])
  })

  it('shows the hearts the backend sends, however many that is', async () => {
    rules.mistakesAllowed = 3
    await skipIntoQuiz(0)

    expect(hearts()).toHaveAccessibleName('4 of 4 hearts left')
    expect(hearts()!.querySelectorAll('[data-heart]')).toHaveLength(4)
    await answerWrong()
    expect(hearts()).toHaveAccessibleName('3 of 4 hearts left')
    await answerWrong()
    expect(hearts()).toHaveAccessibleName('2 of 4 hearts left')
    // Two mistakes would have lost it under the old frontend rule; here the
    // backend is still going.
    expect(screen.queryByRole('heading', { name: 'Not yet' })).not.toBeInTheDocument()
    expect(await screen.findByRole('textbox', { name: 'Your answer' })).toBeInTheDocument()
  })

  it('counts down what is left as the backend does, not by its own arithmetic', async () => {
    await skipIntoQuiz(0)
    expect(screen.getByText(/Quiz · Question 1 of 6$/)).toBeInTheDocument()
    await answerRight()
    expect(await screen.findByText(/Quiz · Question 2 of 6$/)).toBeInTheDocument()
    // A wrong answer goes to the back: still as many to go.
    await answerWrong()
    expect(await screen.findByText(/Quiz · Question 2 of 6$/)).toBeInTheDocument()
  })
})

describe('passing the quiz completes the lesson with its credential', () => {
  it('sends the credential the backend issued, and finishes once', async () => {
    await skipIntoQuiz(0)
    await passQuiz()

    expect(await screen.findByRole('heading', { name: 'Lesson complete' })).toHaveFocus()
    expect(seen.completes).toEqual([{ lessonId: 'l-2', credential: 'cred-q-1' }])
  })

  it('never completes before the backend says the quiz is passed', async () => {
    await skipIntoQuiz(0)
    for (let n = 0; n < 5; n += 1) {
      await answerRight()
      expect(seen.completes).toEqual([])
    }
    await answerRight()
    expect(await screen.findByRole('heading', { name: 'Lesson complete' })).toBeInTheDocument()
    expect(seen.completes).toHaveLength(1)
  })

  it('says the star is not lit by testing out alone', async () => {
    open('/chapter/u-5/l-2?mode=quiz')
    await screen.findByText(/Quiz · Question 1 of 5$/)
    expect(seen.starts).toEqual([{ lessonId: 'l-2', kind: 'testOut' }])
    await passQuiz()
    expect(await screen.findByRole('heading', { name: 'Lesson complete' })).toBeInTheDocument()
    expect(screen.getByText(TEST_OUT_NOTE)).toBeInTheDocument()
  })

  it('says it after the skip quiz too: the skipped exercises were never answered (#342)', async () => {
    await skipIntoQuiz(2)
    await passQuiz()
    expect(await screen.findByRole('heading', { name: 'Lesson complete' })).toBeInTheDocument()
    expect(screen.getByText(TEST_OUT_NOTE)).toBeInTheDocument()
  })

  it('does not say it after a lesson answered through', async () => {
    open('/chapter/u-5/l-2')
    for (let n = 1; n <= 6; n += 1) await answerRight()
    expect(await screen.findByRole('heading', { name: 'Lesson complete' })).toBeInTheDocument()
    expect(screen.queryByText(TEST_OUT_NOTE)).not.toBeInTheDocument()
  })
})

describe('what the student reads when it goes wrong', () => {
  it('a lesson with nothing to ask: its own sentence', async () => {
    rules.startRefusal = { status: 409, code: 'lesson_quiz_unavailable' }
    open('/chapter/u-5/l-2?mode=quiz')

    expect(await screen.findByText('This lesson has no exercise a quiz could ask yet.')).toBeInTheDocument()
    expect(trouble()).toHaveAttribute('data-quiz-trouble', 'lesson_quiz_unavailable')
  })

  it('an expired quiz: the reason, and a fresh paper from the same screen', async () => {
    open('/chapter/u-5/l-2?mode=quiz')
    await screen.findByText(/Quiz · Question 1 of 5$/)
    rules.answerRefusal = { status: 409, code: 'lesson_quiz_expired' }
    await typeAnswer(right(await onScreen()))

    expect(await screen.findByText('The quiz took too long and has expired. Start a new one.')).toBeInTheDocument()
    expect(trouble()).toHaveAttribute('data-quiz-trouble', 'lesson_quiz_expired')
    expect(seen.completes).toEqual([])

    rules.answerRefusal = null
    await user.click(screen.getByRole('button', { name: 'Start the quiz again' }))
    expect(await screen.findByText(/Quiz · Question 1 of 5$/)).toBeInTheDocument()
    // The second paper is a second ask, with the same kind.
    expect(seen.starts).toEqual([
      { lessonId: 'l-2', kind: 'testOut' },
      { lessonId: 'l-2', kind: 'testOut' },
    ])
  })

  it('a quiz the backend no longer has open: its own sentence', async () => {
    open('/chapter/u-5/l-2?mode=quiz')
    await screen.findByText(/Quiz · Question 1 of 5$/)
    quizzes.clear()
    await typeAnswer(right(await onScreen()))

    expect(await screen.findByText('This quiz is no longer open. Start a new one.')).toBeInTheDocument()
    expect(trouble()).toHaveAttribute('data-quiz-trouble', 'lesson_quiz_not_found')
    expect(screen.getByRole('button', { name: 'Start the quiz again' })).toBeInTheDocument()
  })

  // Not a failed check: Try again would send the same answer into the same refusal.
  it('an answer for a question the quiz is no longer asking: its own sentence, and a fresh paper (#589)', async () => {
    open('/chapter/u-5/l-2?mode=quiz')
    await screen.findByText(/Quiz · Question 1 of 5$/)
    // The paper moved on without this screen (another tab, say).
    quizzes.get('q-1')!.queue.shift()
    await typeAnswer(right(await onScreen()))

    expect(await screen.findByText('That answer was for a different question. Start a new quiz.')).toBeInTheDocument()
    expect(trouble()).toHaveAttribute('data-quiz-trouble', 'lesson_quiz_out_of_order')
    expect(screen.queryByText('Your answer could not be checked. Try again.')).not.toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Start the quiz again' }))
    expect(await screen.findByText(/Quiz · Question 1 of 5$/)).toBeInTheDocument()
    expect(seen.starts).toHaveLength(2)
  })

  it('a credential the backend will not take: the reason, not a shrug', async () => {
    open('/chapter/u-5/l-2?mode=quiz')
    await screen.findByText(/Quiz · Question 1 of 5$/)
    // Passed here, spent elsewhere: the completion is refused.
    rules.completeRefusal = { status: 409, code: 'lesson_quiz_credential_invalid' }
    await passQuiz()

    expect(await screen.findByText('The pass from that quiz does not work for this lesson. Take the quiz again.')).toBeInTheDocument()
    expect(trouble()).toHaveAttribute('data-quiz-trouble', 'lesson_quiz_credential_invalid')
    expect(screen.queryByRole('heading', { name: 'Lesson complete' })).not.toBeInTheDocument()
    expect(seen.completes).toEqual([{ lessonId: 'l-2', credential: 'cred-q-1' }])
    expect(screen.getByRole('button', { name: 'Start the quiz again' })).toBeInTheDocument()
  })

  it('a credential past its ten minutes: the reason says so', async () => {
    open('/chapter/u-5/l-2?mode=quiz')
    await screen.findByText(/Quiz · Question 1 of 5$/)
    rules.completeRefusal = { status: 409, code: 'lesson_quiz_credential_expired' }
    await passQuiz()

    expect(await screen.findByText('The pass from that quiz expired before the lesson was finished. Take the quiz again.')).toBeInTheDocument()
    expect(trouble()).toHaveAttribute('data-quiz-trouble', 'lesson_quiz_credential_expired')
  })

  it('an ordinary completion the backend refuses: the reason, beside the exercise', async () => {
    rules.completeRefusal = {
      status: 409,
      code: 'lesson_exercises_unanswered',
      extra: { unansweredCount: 3 },
    }
    open('/chapter/u-5/l-2')
    for (let n = 1; n <= 6; n += 1) await answerRight()

    expect(
      await screen.findByText('Answer every exercise of this lesson right, or pass the short quiz, before finishing it.'),
    ).toBeInTheDocument()
    expect(screen.queryByRole('heading', { name: 'Lesson complete' })).not.toBeInTheDocument()
    // The exercise stays on screen: this is a line beside it, not a dead end.
    expect(screen.getByRole('heading', { level: 2, name: /^Exercise/ })).toBeInTheDocument()
  })

  it.each([
    ['de', 'Dieses Quiz ist nicht mehr offen. Starte ein neues.'],
    ['fr', 'Ce quiz n’est plus ouvert. Lances-en un nouveau.'],
    ['it', 'Questo quiz non è più aperto. Avviane uno nuovo.'],
  ])('says it in %s too', async (language, sentence) => {
    await i18n.changeLanguage(language)
    open('/chapter/u-5/l-2?mode=quiz')
    await waitFor(() => expect(hearts()).not.toBeNull())
    quizzes.clear()
    await typeAnswer('2')

    expect(await screen.findByText(sentence)).toBeInTheDocument()
  })

  it('has all four languages for every refusal it names', () => {
    const KEYS = [
      'title',
      'restart',
      'unavailable',
      'notFound',
      'notStarted',
      'expired',
      'finished',
      'outOfOrder',
      'credentialInvalid',
      'credentialExpired',
      'unanswered',
      'unknown',
    ]
    const copy = Object.fromEntries(
      ['de', 'en', 'fr', 'it'].map((language) => [
        language,
        JSON.parse(
          readFileSync(path.resolve(__dirname, `../../src/i18n/locales/${language}/chapter.json`), 'utf8'),
        ).stage.trouble as Record<string, string>,
      ]),
    )
    for (const language of ['de', 'en', 'fr', 'it']) {
      expect(Object.keys(copy[language]).sort()).toEqual([...KEYS].sort())
      for (const key of KEYS) expect(copy[language][key].trim().length).toBeGreaterThan(0)
    }
    // Translated, not copied: every sentence differs from the English one.
    for (const language of ['de', 'fr', 'it']) {
      for (const key of KEYS) expect(copy[language][key]).not.toBe(copy.en[key])
    }
  })
})

// One request lost on the way is not the backend refusing the quiz (#266):
// before, any failure took the whole stage with "back to the chapter" only,
// and the quiz, its hearts and a skip quiz's lesson queue were gone.
describe('a request that fails on the way, not a refusal', () => {
  const PATH = `${API}/practice/lessons/:lessonId`

  it('an answer lost to the network keeps the quiz, says so, and goes on when sent again', async () => {
    open('/chapter/u-5/l-2?mode=quiz')
    await screen.findByText(/Quiz · Question 1 of 5$/)
    await answerRight()
    expect(await screen.findByText(/Quiz · Question 2 of 5$/)).toBeInTheDocument()

    mswServer.use(http.post(`${PATH}/quiz/:quizId/answer`, () => HttpResponse.error(), { once: true }))
    const id = await onScreen()
    await typeAnswer(right(id))

    expect(await screen.findByText('Your answer could not be checked. Try again.')).toBeInTheDocument()
    expect(trouble()).toBeNull()
    expect(screen.getByText(/Quiz · Question 2 of 5$/)).toBeInTheDocument()
    expect(hearts()).toHaveAccessibleName('2 of 2 hearts left')
    expect(await onScreen()).toBe(id)

    await user.click(screen.getByRole('button', { name: 'Check answer' }))
    expect(await screen.findByText('Correct')).toBeInTheDocument()
    expect(screen.queryByText('Your answer could not be checked. Try again.')).not.toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Next question' }))
    expect(await screen.findByText(/Quiz · Question 3 of 5$/)).toBeInTheDocument()
  })

  it('a reply lost after the backend judged: sent again for the same exercise, judged once (#589)', async () => {
    open('/chapter/u-5/l-2?mode=quiz')
    await screen.findByText(/Quiz · Question 1 of 5$/)
    await answerRight()
    expect(await screen.findByText(/Quiz · Question 2 of 5$/)).toBeInTheDocument()

    // The second answer is judged wrong -- one heart gone -- and the reply never arrives.
    rules.loseReply = [2]
    const id = await onScreen()
    await typeAnswer('0')
    expect(await screen.findByText('Your answer could not be checked. Try again.')).toBeInTheDocument()
    expect(await onScreen()).toBe(id)

    await user.click(screen.getByRole('button', { name: 'Check answer' }))
    expect(await screen.findByText('Not quite')).toBeInTheDocument()
    // Judged once: a second judgement would have taken the last heart and the quiz.
    expect(hearts()).toHaveAccessibleName('1 of 2 hearts left')
    expect(seen.quizAnswers.map((item) => item.exerciseId)).toEqual(['l-2-e1', id, id])
    await user.click(screen.getByRole('button', { name: 'Continue' }))
    expect(await onScreen()).not.toBe(id)
    expect(screen.queryByRole('heading', { name: 'Not yet' })).not.toBeInTheDocument()
  })

  it('a skip quiz keeps the lesson: a server error on an answer ends nothing', async () => {
    await skipIntoQuiz(4)
    mswServer.use(
      http.post(`${PATH}/quiz/:quizId/answer`, () => HttpResponse.json({ message: 'busy' }, { status: 503 }), {
        once: true,
      }),
    )
    await typeAnswer(right(await onScreen()))

    expect(await screen.findByText('Your answer could not be checked. Try again.')).toBeInTheDocument()
    expect(trouble()).toBeNull()
    expect(seen.starts).toHaveLength(1)
    await user.click(screen.getByRole('button', { name: 'Check answer' }))
    await screen.findByText('Correct')
    await user.click(screen.getByRole('button', { name: /^(Next question|Finish the quiz)$/ }))
    await passQuiz()
    expect(await screen.findByRole('heading', { name: 'Lesson complete' })).toBeInTheDocument()
  })

  it('a paper that could not be drawn: its own sentence, and a way to try again', async () => {
    mswServer.use(http.post(`${PATH}/quiz`, () => HttpResponse.error(), { once: true }))
    open('/chapter/u-5/l-2?mode=quiz')

    expect(
      await screen.findByText('The quiz could not be started. Check your connection and try again.'),
    ).toBeInTheDocument()
    expect(trouble()).toHaveAttribute('data-quiz-trouble', 'quiz_not_started')

    await user.click(screen.getByRole('button', { name: 'Start the quiz again' }))
    expect(await screen.findByText(/Quiz · Question 1 of 5$/)).toBeInTheDocument()
    expect(seen.starts).toEqual([{ lessonId: 'l-2', kind: 'testOut' }])
  })

  it('a passed quiz whose completion is lost stays passed, and finishing again sends the same credential', async () => {
    rules.paper = (all) => all.slice(0, 1)
    open('/chapter/u-5/l-2?mode=quiz')
    await screen.findByText(/Quiz · Question 1 of 1$/)
    mswServer.use(http.post(`${PATH}/complete`, () => HttpResponse.error(), { once: true }))
    await answerRight()

    expect(await screen.findByText('The lesson could not be finished. Try again.')).toBeInTheDocument()
    expect(trouble()).toBeNull()

    await user.click(screen.getByRole('button', { name: 'Finish the quiz' }))
    expect(await screen.findByRole('heading', { name: 'Lesson complete' })).toBeInTheDocument()
    expect(seen.completes).toEqual([{ lessonId: 'l-2', credential: 'cred-q-1' }])
  })
})

describe('skipping inside a lesson', () => {
  it('sends the exercise to the back of the queue, with no credit', async () => {
    open('/chapter/u-5/l-2')
    expect(await screen.findByText(/Question 1 of 6/)).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Short quiz' })).not.toBeInTheDocument()

    expect(await skip()).toBe('l-2-e1')
    expect(await onScreen()).toBe('l-2-e2')
    // The header names the exercise on screen, by its place in the lesson
    // (#734): it moved on with the skip, where it used to stay at 1.
    expect(screen.getByText(/Question 2 of 6$/)).toBeInTheDocument()

    for (const [n, expected] of ['l-2-e2', 'l-2-e3', 'l-2-e4', 'l-2-e5', 'l-2-e6'].entries()) {
      expect(screen.getByText(new RegExp(`Question ${n + 2} of 6$`))).toBeInTheDocument()
      expect(await answerRight()).toBe(expected)
    }
    // The skipped one comes round again with its own number, and says it was skipped.
    expect(await onScreen()).toBe('l-2-e1')
    expect(screen.getByText(/Question 1 of 6 · Skipped earlier$/)).toBeInTheDocument()
    expect(document.querySelector('[data-stage-prompt]')).toHaveAccessibleDescription('Skipped earlier')
    expect(seen.completes).toEqual([])

    await answer('2')
    await user.click(screen.getByRole('button', { name: 'Finish lesson' }))
    expect(await screen.findByRole('heading', { name: 'Lesson complete' })).toBeInTheDocument()
    // The ordinary road: no credential, no body at all.
    expect(seen.completes).toEqual([{ lessonId: 'l-2', credential: null }])
    expect(seen.starts).toEqual([])
  })

  it('never finishes the lesson by skipping everything: the quiz is offered instead of skipping again', async () => {
    open('/chapter/u-5/l-2')
    for (let n = 1; n <= 6; n += 1) expect(await skip()).toBe(`l-2-e${n}`)

    expect(await onScreen()).toBe('l-2-e1')
    expect(within(strip() as HTMLElement).queryByRole('button', { name: 'Skip' })).not.toBeInTheDocument()
    const offer = screen.getByRole('button', { name: 'Short quiz' })
    expect(offer).toHaveAccessibleDescription('Finish this lesson by passing a short quiz.')
    expect(seen.completes).toEqual([])
    expect(seen.starts).toEqual([])
  })

  it('finishes as before when every exercise is answered right', async () => {
    open('/chapter/u-5/l-2')
    for (let n = 1; n <= 6; n += 1) expect(await answerRight()).toBe(`l-2-e${n}`)

    expect(await screen.findByRole('heading', { name: 'Lesson complete' })).toHaveFocus()
    expect(seen.completes).toEqual([{ lessonId: 'l-2', credential: null }])
    expect(screen.getByText('2 of 4 lessons in Linear equations done')).toBeInTheDocument()
  })
})

describe('what a quiz turns off', () => {
  it('has no hints, no skip, and Ask off with a reason, on a wide screen', async () => {
    open('/chapter/u-5/l-2')
    // Closed on arrival since card 136; the tab on the stage's edge opens it.
    await user.click(await screen.findByRole('button', { name: /^Ask: / }))
    expect(await screen.findByRole('complementary', { name: 'Ask' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Hint' })).toBeInTheDocument()
    for (let n = 1; n <= 6; n += 1) await skip()
    await user.click(await screen.findByRole('button', { name: 'Short quiz' }))

    expect(await screen.findByText(/Quiz · Question 1 of 6$/)).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Hint' })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Skip' })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Short quiz' })).not.toBeInTheDocument()
    expect(screen.queryByRole('complementary', { name: 'Ask' })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /^Ask: / })).not.toBeInTheDocument()
    const composer = within(document.querySelector<HTMLElement>('[data-ask-docked]')!).getByRole('textbox')
    expect(composer).toBeDisabled()
    expect(composer).toHaveAccessibleDescription('Ask is off during the quiz.')
    // 「问这段」 does not come up on a selection.
    const range = document.createRange()
    range.selectNodeContents(screen.getByRole('heading', { level: 2, name: /^Exercise/ }))
    window.getSelection()!.removeAllRanges()
    window.getSelection()!.addRange(range)
    act(() => {
      document.dispatchEvent(new Event('selectionchange'))
    })
    expect(screen.queryByRole('button', { name: /Ask about/ })).not.toBeInTheDocument()

    expect(hearts()).toHaveAccessibleName('2 of 2 hearts left')
    await answer('0')
    expect(screen.queryByRole('button', { name: 'Try again' })).not.toBeInTheDocument()
    expect(screen.getByRole('textbox', { name: 'Your answer' })).toBeDisabled()
    expect(hearts()).toHaveAccessibleName('1 of 2 hearts left')
    expect(screen.getByText('That cost a heart. 1 heart left.')).toBeInTheDocument()
    expect(seen.hints).toEqual([])

    await user.click(screen.getByRole('button', { name: 'Continue' }))
    await passQuiz()
    // Switched on again, Ask is as on arrival: closed, its tab back on the edge.
    expect(await screen.findByRole('button', { name: /^Ask: / })).toBeInTheDocument()
  })

  it('keeps the phone composer disabled and never raises the sheet during the quiz', async () => {
    open('/chapter/u-5/l-2', { width: 375 })
    for (let n = 1; n <= 6; n += 1) await skip()
    await user.click(await screen.findByRole('button', { name: 'Short quiz' }))
    await screen.findByText(/Quiz · Question 1 of 6$/)

    expect(screen.queryByRole('button', { name: 'Hint' })).not.toBeInTheDocument()
    const composer = within(document.querySelector<HTMLElement>('[data-ask-docked]')!).getByRole('textbox')
    expect(composer).toBeDisabled()
    await user.type(composer, 'Help')
    expect(screen.queryByRole('dialog', { name: 'Ask' })).not.toBeInTheDocument()
    expect(document.querySelector('[data-ask-surface]')).toBeNull()
  })
})

describe('losing the quiz', () => {
  it('ends it where the backend says, with nothing finished, and it can be taken again', async () => {
    await skipIntoQuiz(4)
    await answerWrong()
    expect(hearts()).toHaveAttribute('data-quiz-hearts', '1')
    await answerWrong()

    const failed = await screen.findByRole('heading', { name: 'Not yet' })
    expect(failed).toHaveFocus()
    expect(screen.getByText('Keep practising and try again.')).toBeInTheDocument()
    expect(seen.completes).toEqual([])

    await user.click(screen.getByRole('button', { name: 'Back to the lesson' }))
    expect(['l-2-e5', 'l-2-e6']).toContain(await onScreen())
    await user.click(screen.getByRole('button', { name: 'Short quiz' }))
    expect(await screen.findByText(/Quiz · Question 1 of \d+$/)).toBeInTheDocument()
    expect(hearts()).toHaveAccessibleName('2 of 2 hearts left')
    expect(seen.starts).toHaveLength(2)
  })

  it('lost after testing out: back to the chapter with nothing changed, or the quiz again', async () => {
    open('/chapter/u-5/l-2?mode=quiz')
    await screen.findByText(/Quiz · Question 1 of 5$/)
    await answerWrong()
    await answerWrong()
    expect(await screen.findByRole('heading', { name: 'Not yet' })).toHaveFocus()
    expect(seen.completes).toEqual([])

    await user.click(screen.getByRole('button', { name: 'Try the quiz again' }))
    expect(await screen.findByText(/Quiz · Question 1 of 5$/)).toBeInTheDocument()
    expect(seen.starts).toEqual([
      { lessonId: 'l-2', kind: 'testOut' },
      { lessonId: 'l-2', kind: 'testOut' },
    ])
    await answerWrong()
    await answerWrong()

    await user.click(await screen.findByRole('link', { name: 'Back to the chapter' }))
    expect(where()).toBe('/chapter/u-5')
    const stops = within(await screen.findByRole('list', { name: 'Lessons' })).getAllByRole('link')
    expect(stops.map((stop) => stop.getAttribute('data-state'))).toEqual(['done', 'now', 'next', 'next'])
    expect(seen.completes).toEqual([])
  })
})

describe('testing out of a lesson from the chapter', () => {
  it('offers 「跳过这一课」 on every lesson not done yet, never on a done one (#96, ADR 0004)', async () => {
    open('/chapter/u-5')
    await user.click(await screen.findByRole('button', { name: 'More about this' }))
    const skips = screen.getAllByRole('link', { name: /^Skip this lesson/ })
    expect(skips.map((link) => link.getAttribute('href'))).toEqual(['l-2', 'l-3', 'l-4'].map((id) => `/chapter/u-5/${id}?mode=quiz`))
    expect(skips[0]).toHaveAccessibleName('Skip this lesson: Balancing both sides')
  })

  it('tests out of a lesson further on, before the one up next is done (ADR 0004)', async () => {
    open('/chapter/u-5/l-3?mode=quiz')
    expect(await screen.findByText(/Quiz · Question \d+ of \d+$/)).toBeInTheDocument()
    expect(seen.starts).toEqual([{ lessonId: 'l-3', kind: 'testOut' }])
  })

  it('opens a lesson already done as the lesson, not a quiz, even with ?mode=quiz (#96)', async () => {
    open('/chapter/u-5/l-1?mode=quiz')
    expect(await screen.findByRole('heading', { level: 2, name: /^Exercise \d+:/ })).toBeInTheDocument()
    expect(screen.queryByText(/Quiz · Question \d+ of \d+$/)).not.toBeInTheDocument()
    expect(seen.starts).toEqual([])
  })

  it('starts no quiz while the chapter cannot say the lesson is open: the frontend is the only gate (#96)', async () => {
    mswServer.use(http.get(`${API}/practice/physics/algebra/roadmap`, () => HttpResponse.json({ detail: 'down' }, { status: 500 })))
    open('/chapter/u-5/l-3?mode=quiz')
    expect(await screen.findByRole('heading', { level: 2, name: /^Exercise \d+:/ })).toBeInTheDocument()
    expect(seen.starts).toEqual([])
  })

  it('holds the hearts still under reduced motion', async () => {
    open('/chapter/u-5/l-2?mode=quiz', { reducedMotion: true })
    await screen.findByText(/Quiz · Question 1 of 5$/)
    expect(hearts()).toHaveAttribute('data-motion', 'none')
    await answerWrong()
    expect(hearts()?.querySelector('[data-heart="lost"]')).not.toBeNull()
    expect(hearts()).toHaveAttribute('data-motion', 'none')
  })

  it('lets the lost heart beat once with motion allowed', async () => {
    open('/chapter/u-5/l-2?mode=quiz')
    await screen.findByText(/Quiz · Question 1 of 5$/)
    expect(hearts()).toHaveAttribute('data-motion', 'beat')
  })
})

// The bank's line breaks are kept wherever a question is shown (#732); what
// `BankText` does with them is `bankTextLines732.test.tsx`.
describe('a question keeps its own lines (#732)', () => {
  const kept = () => document.querySelector('[data-stage-prompt] > [data-bank-text]')

  it('in the lesson', async () => {
    open('/chapter/u-5/l-2')
    await onScreen()
    expect(kept()).toHaveClass('whitespace-pre-line')
  })

  it('in the quiz that tests out of it', async () => {
    open('/chapter/u-5/l-2?mode=quiz')
    await screen.findByText(/Quiz · Question 1 of 5$/)
    expect(kept()).toHaveClass('whitespace-pre-line')
  })
})

describe('Hint (#325)', () => {
  const hintButton = () => screen.getByRole('button', { name: 'Hint' })

  it('names the exercise and the press, and shows the hint that comes back', async () => {
    open('/chapter/u-5/l-2')
    await onScreen()
    await user.click(hintButton())

    expect(await screen.findByText('Add it to itself.')).toBeInTheDocument()
    expect(seen.hints).toEqual([{ challengeId: 'l-2-e1', idempotencyKey: expect.stringMatching(/^[A-Za-z0-9._~-]{1,64}$/) }])
    expect(screen.queryByText('No hint right now. Try again in a moment.')).not.toBeInTheDocument()
  })

  it('says so when the exercise has no hint, instead of an empty bubble', async () => {
    rules.hint = () => null
    open('/chapter/u-5/l-2')
    await onScreen()
    await user.click(hintButton())

    expect(await screen.findByText('There’s no hint for this exercise.')).toBeInTheDocument()
    expect(screen.queryByText('No hint right now. Try again in a moment.')).not.toBeInTheDocument()
  })

  it('has no Hint button on an exercise the backend has no hint for', async () => {
    rules.noHint = ['l-2-e1']
    open('/chapter/u-5/l-2')
    expect(await onScreen()).toBe('l-2-e1')
    expect(screen.queryByRole('button', { name: 'Hint' })).not.toBeInTheDocument()

    await skip()
    expect(await onScreen()).toBe('l-2-e2')
    expect(hintButton()).toBeInTheDocument()
  })

  it('sends a press that failed on the way again with the same key, and a new press with a new one', async () => {
    let fail = true
    rules.hint = () => (fail ? 'fail' : 'Add it to itself.')
    open('/chapter/u-5/l-2')
    await onScreen()
    await user.click(hintButton())
    expect(await screen.findByText('No hint right now. Try again in a moment.')).toBeInTheDocument()

    fail = false
    await user.click(hintButton())
    expect(await screen.findByText('Add it to itself.')).toBeInTheDocument()
    const [first, again] = seen.hints as { idempotencyKey: string }[]
    expect(again.idempotencyKey).toBe(first.idempotencyKey)

    await skip()
    await onScreen()
    await user.click(hintButton())
    await waitFor(() => expect(seen.hints).toHaveLength(3))
    const [, , next] = seen.hints as { challengeId: string; idempotencyKey: string }[]
    expect(next.challengeId).toBe('l-2-e2')
    expect(next.idempotencyKey).not.toBe(first.idempotencyKey)
  })

  // iOS Safari 15.0–15.3 and a page outside https have no crypto.randomUUID:
  // the press threw before anything was sent, and Hint never answered (#369).
  describe('on a browser without crypto.randomUUID (#369)', () => {
    beforeEach(() => {
      const real = globalThis.crypto
      vi.stubGlobal('crypto', { getRandomValues: real.getRandomValues.bind(real), subtle: real.subtle })
    })
    afterEach(() => vi.unstubAllGlobals())

    it('sends the press with a key the backend takes, and a resend keeps it', async () => {
      expect(crypto.randomUUID).toBeUndefined()
      let fail = true
      rules.hint = () => (fail ? 'fail' : 'Add it to itself.')
      open('/chapter/u-5/l-2')
      await onScreen()
      await user.click(hintButton())
      expect(await screen.findByText('No hint right now. Try again in a moment.')).toBeInTheDocument()

      fail = false
      await user.click(hintButton())
      expect(await screen.findByText('Add it to itself.')).toBeInTheDocument()
      const [first, again] = seen.hints as { challengeId: string; idempotencyKey: string }[]
      expect(first).toEqual({ challengeId: 'l-2-e1', idempotencyKey: expect.stringMatching(/^[A-Za-z0-9._~-]{1,64}$/) })
      expect(again.idempotencyKey).toBe(first.idempotencyKey)
    })
  })
})

describe('a figure when the language changes (#504)', () => {
  const figureWord = () => document.querySelector('[data-exercise-figure] text')?.textContent

  it('changes at once in the lesson: the lesson is read again in the new language', async () => {
    rules.figures = true
    open('/chapter/u-5/l-2')
    await onScreen()
    await waitFor(() => expect(figureWord()).toBe('Cone'))

    await act(() => i18n.changeLanguage('fr'))
    await waitFor(() => expect(figureWord()).toBe('Cône'))
  })

  it('changes in a quiz from the next question: the one on screen came with the paper', async () => {
    rules.figures = true
    await skipIntoQuiz(0)
    expect(figureWord()).toBe('Cone')

    await act(() => i18n.changeLanguage('de'))
    // The quiz's exercise is the paper's, not a query: nothing reads it again.
    await new Promise((resolve) => setTimeout(resolve, 50))
    expect(figureWord()).toBe('Cone')

    // Answered in German now, so by what the controls are, not what they say.
    await typeAnswer(right(await onScreen()))
    const next = await waitFor(() => {
      const button = document.querySelector<HTMLElement>('[data-stage-primary]:not([disabled])')
      expect(button).not.toBeNull()
      return button!
    })
    await user.click(next)
    await waitFor(() => expect(figureWord()).toBe('Kegel'))
  })
})
