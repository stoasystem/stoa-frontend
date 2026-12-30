import type { Page } from '@playwright/test'
import type { MockBackend } from './backend'
import { HOLDABLE_CLOCK } from './clock'
import { signInAsStudent } from './signIn'
import { StudentWorld } from './student'

/** A lesson of five exercises, the second of three in its chapter, for what moves from one to the next. */

const UNIT = 'reducing'
const LESSON = 'reducing-2'
export const LESSON_PATH = `/chapter/${UNIT}/${LESSON}`
export const STAR_QUIZ_PATH = `/star-quiz/${UNIT}`
export const LESSON_QUIZ_PATH = `${LESSON_PATH}?mode=quiz`

const PASSAGE = Array.from({ length: 7 }, (_, index) => `[${index + 1}] The mill stood by the river for a hundred years, and paragraph ${index + 1} tells what became of it, of the people who lived there and of the road to the town.`).join('\n\n')
const LONG = Array.from({ length: 9 }, (_, index) => `${index + 1}. A train leaves the station and travels for some time at a speed of $${40 + index}\\,\\mathrm{km/h}$ before it stops again.`).join('\n')

const base = { lessonId: LESSON, unitId: UNIT, subjectId: 'math', gradeLevel: '8', topicId: 'fractions', topic: 'Reducing fractions', hintAvailable: false }
const EXERCISES = [
  { ...base, challengeId: 'e1', type: 'multiple_choice', prompt: 'Which fraction equals $\\frac{2}{4}$ in lowest terms?', options: ['1/3', '1/2', '1/4', '2/3'], hintAvailable: true },
  { ...base, challengeId: 'e2', type: 'short_answer', prompt: '$\\frac{3}{4} + \\frac{1}{4} = ?$' },
  { ...base, challengeId: 'e3', type: 'multiple_choice', prompt: LONG, options: ['One', 'Two', 'Three'], hintAvailable: true },
  { ...base, challengeId: 'e4', type: 'multiple_choice', prompt: 'What stood by the river?', options: ['A mill', 'A church', 'A school'], passage: { title: 'The mill', text: PASSAGE } },
  { ...base, challengeId: 'e5', type: 'multiple_choice', prompt: 'Which is larger?', options: ['One half', 'One third'] },
]
const RIGHT = ['1/2', '1', 'One', 'A mill', 'One half']

/** `exercises`: which of the five, counted from 1. `prompt`: what the first one asks instead, read at each request (#979). */
export function installFlow(backend: MockBackend, exercises: number[] = [1, 2, 3, 4, 5], prompt?: () => string) {
  const lessons = [1, 2, 3].map((n) => ({ id: `reducing-${n}`, title: `Part ${n}`, subjectId: 'math', gradeLevel: '8', unitId: UNIT, topicId: 'fractions', estimatedMinutes: 5 }))
  let done = 1
  Object.assign(new StudentWorld(backend), { locale: flowLocale }).install()
  backend.on('GET', '/practice/curriculum/catalog', () => ({
    status: 200,
    body: {
      subjects: [],
      topics: [],
      units: [{ id: UNIT, subjectId: 'math', gradeLevel: '8', topicId: 'fractions', title: 'Reducing fractions', description: '', rolloutState: 'active', order: 0 }],
      lessons: lessons.map((lesson) => ({ ...lesson, objective: '', difficulty: 'intro', rolloutState: 'active', exerciseCount: exercises.length, source: 'e2e' })),
      rolloutSubjects: ['math'],
      includePreview: false,
      source: 'e2e',
    },
  }))
  backend.on('GET', '/practice/{subject_id}/{topic_id}/roadmap', () => ({
    status: 200,
    body: {
      subjectId: 'math',
      topicId: 'fractions',
      gradeLevel: '8',
      topic: { id: 'fractions', subjectId: 'math', gradeLevel: '8', title: 'Fractions', description: '', progress: 0 },
      progress: 0,
      currentLessonId: lessons[done].id,
      units: [
        {
          id: UNIT,
          title: 'Reducing fractions',
          description: '',
          order: 0,
          lessons: lessons.map((lesson, index) => ({ ...lesson, order: index + 1, status: index < done ? 'completed' : index === done ? 'current' : 'available', challengeCount: exercises.length })),
        },
      ],
    },
  }))
  backend.on('GET', '/practice/lessons/{lesson_id}', () => ({
    status: 200,
    body: {
      ...lessons[1],
      topic: 'Reducing fractions',
      difficulty: 'intro',
      status: 'available',
      challenges: exercises.map((n, index) => (index === 0 && prompt ? { ...EXERCISES[n - 1], prompt: prompt() } : EXERCISES[n - 1])),
    },
  }))
  backend.on('POST', '/practice/challenges/{challenge_id}/answer', ({ body, pathname }) => {
    const index = EXERCISES.findIndex((exercise) => pathname.includes(`/${exercise.challengeId}/`))
    const correct = (body as { answer?: unknown }).answer === RIGHT[index]
    return {
      status: 200,
      body: {
        attemptId: 'a1',
        challengeId: EXERCISES[index].challengeId,
        correct,
        standardAnswer: RIGHT[index],
        explanation: 'Divide the number above and the number below by the same: $\\frac{2}{4} = \\frac{2 : 2}{4 : 2} = \\frac{1}{2}$.\nThe value stays what it was.',
        feedback: correct ? 'Right.' : 'Look at what both numbers can be divided by, and divide them both by it.',
        retryAllowed: !correct,
        attemptsRemaining: correct ? 0 : 2,
      },
    }
  })
  backend.on('POST', '/practice/hints', ({ body }) => ({
    status: 200,
    body: { challengeId: (body as { challengeId: string }).challengeId, hintAvailable: true, hint: 'Both numbers can be divided by two. What is left above, and what below?' },
  }))
  backend.on('POST', '/practice/lessons/{lesson_id}/complete', () => {
    done = 2
    return {
      status: 200,
      body: { lessonId: LESSON, subjectId: 'math', gradeLevel: '8', topicId: 'fractions', correctCount: exercises.length, totalCount: exercises.length, progressPoints: 10, studyStreak: 1, timeSpentSeconds: 60, mistakes: [] },
    }
  })
  // The quiz out of the lesson: these exercises once each, one heart to lose.
  let quizAt = 0
  let quizWrong = 0
  const quiz = () => {
    const status = quizWrong > 0 ? 'failed' : quizAt >= exercises.length ? 'passed' : 'inProgress'
    return {
      quizId: 'q1',
      lessonId: LESSON,
      kind: 'testOut',
      status,
      heartsLeft: 1 - quizWrong,
      mistakesAllowed: 0,
      remaining: exercises.length - quizAt,
      expiresAt: '2099-01-01T00:00:00Z',
      exercise: status === 'inProgress' ? EXERCISES[exercises[quizAt] - 1] : null,
    }
  }
  backend.on('POST', '/practice/lessons/{lesson_id}/quiz', () => {
    quizAt = quizWrong = 0
    return { status: 200, body: quiz() }
  })
  backend.on('POST', '/practice/lessons/{lesson_id}/quiz/{quiz_id}/answer', ({ body }) => {
    const correct = (body as { answer?: unknown }).answer === RIGHT[exercises[quizAt] - 1]
    quizAt += 1
    if (!correct) quizWrong += 1
    return { status: 200, body: { ...quiz(), correct, credential: null, credentialExpiresAt: null } }
  })
  // The quiz of the whole star: two hearts.
  let starAt = 0
  let starWrong = 0
  const star = () => {
    const status = starWrong > 1 ? 'failed' : starAt >= exercises.length ? 'passed' : 'inProgress'
    return {
      quizId: 's1',
      unitId: UNIT,
      status,
      total: exercises.length,
      answered: starAt,
      mistakes: starWrong,
      mistakesAllowed: 1,
      expiresAt: '2099-01-01T00:00:00Z',
      exercise: status === 'inProgress' ? EXERCISES[exercises[starAt] - 1] : null,
      retryAt: status === 'failed' ? '2099-11-01T22:10:00Z' : null,
    }
  }
  backend.on('POST', '/practice/knowledge-map/stars/{unit_id}/quiz', () => {
    starAt = starWrong = 0
    return { status: 200, body: star() }
  })
  backend.on('POST', '/practice/knowledge-map/stars/{unit_id}/quiz/{quiz_id}/answer', ({ body }) => {
    const correct = (body as { answer?: unknown }).answer === RIGHT[exercises[starAt] - 1]
    starAt += 1
    if (!correct) starWrong += 1
    return { status: 200, body: { ...star(), correct } }
  })
  // The same exercises, come back for review.
  backend.on('GET', '/practice/review/due', () => ({
    status: 200,
    body: {
      dueCount: exercises.length,
      items: exercises.map((n) => {
        const { challengeId, lessonId, subjectId, topicId, type, prompt, options = [], passage } = EXERCISES[n - 1] as (typeof EXERCISES)[number] & { options?: string[]; passage?: { title: string; text: string } }
        return { challengeId, lessonId, subjectId, topicId, type, prompt, options, ...(passage && { passage }), dueAt: '2026-09-28T08:00:00Z', lapses: 0, reps: 1 }
      }),
    },
  }))
}

/** The account's language for `installFlowIn` (#975): what is measured there is the labels' width. */
let flowLocale: StudentWorld['locale'] = 'en'

/** `installFlow` for an account in `locale`. */
export function installFlowIn(locale: StudentWorld['locale'], backend: MockBackend, exercises?: number[]) {
  flowLocale = locale
  try {
    installFlow(backend, exercises)
  } finally {
    flowLocale = 'en'
  }
}

export async function openFlow(page: Page, size: { width: number; height: number }, reducedMotion: 'reduce' | 'no-preference' = 'no-preference', path = LESSON_PATH) {
  await page.addInitScript({ content: HOLDABLE_CLOCK })
  await page.emulateMedia({ reducedMotion })
  await page.setViewportSize(size)
  await signInAsStudent(page)
  await page.goto(path)
  await page.locator('[data-stage-exercise]').waitFor()
}
