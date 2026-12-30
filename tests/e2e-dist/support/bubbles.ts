import { expect, type Page } from '@playwright/test'
import type { MockBackend } from './backend'
import { HOLDABLE_CLOCK } from './clock'
import { integersSky, serveSky } from './newcomerSky'
import { signInAsStudent, signInOnTheMap } from './signIn'
import { StudentWorld } from './student'

/** Murmi's small bubbles, each brought to where it is about to come, with the page's clock held at its first frame. */

export const SIZES = { wide: { width: 1280, height: 800 }, phone: { width: 390, height: 844 } } as const
export type Size = keyof typeof SIZES

export type Scene = {
  /** The bubble itself. */
  bubble: string
  /** What it comes out of and goes back into. */
  home: string
  /** Where that is another thing by the width. */
  homeOn?: Record<Size, string>
  open: (page: Page, backend: MockBackend, size: Size) => Promise<void>
  /** Its own way out. */
  later: string
}

const HOLD_AT = `(() => {
  window.__holdAt = (selector) => {
    const look = () => {
      if (!document.querySelector(selector + '[data-motion-travelling]')) return
      watch.disconnect()
      window.__hold()
      window.__heldAt = selector
    }
    const watch = new MutationObserver(look)
    watch.observe(document, { subtree: true, childList: true, attributes: true, attributeFilter: ['data-motion-travelling'] })
  }
})()`

export async function begin(page: Page, size: Size, reducedMotion: 'reduce' | 'no-preference' = 'no-preference') {
  await page.addInitScript({ content: HOLDABLE_CLOCK })
  await page.addInitScript({ content: HOLD_AT })
  await page.emulateMedia({ reducedMotion })
  await page.setViewportSize(SIZES[size])
}
/** From now on the clock stops with this bubble's first frame. */
const holdAt = (page: Page, selector: string) => page.evaluate(`__holdAt(${JSON.stringify(selector)})`)
const held = (page: Page, selector: string) => page.waitForFunction((at) => (window as unknown as { __heldAt?: string }).__heldAt === at, selector, { polling: 50 })

export const step = (page: Page, ms: number) => page.evaluate(`__step(${ms})`)
export const letGo = (page: Page) => page.evaluate('__go()')

type Seen = { left: number; top: number; width: number; height: number; opacity: number }
/** The box that is seen of the bubble now, cut as it is; null, it is not there. */
export const seen = (page: Page, selector: string) =>
  page.evaluate<Seen | null, string>((of) => {
    const element = document.querySelector<HTMLElement>(of)
    if (!element || getComputedStyle(element).visibility === 'hidden') return null
    const box = element.getBoundingClientRect()
    const style = getComputedStyle(element)
    const inset = /inset\(([^)]*?)(?: round .*)?\)/.exec(style.clipPath)?.[1].split(' ').map(Number.parseFloat) ?? [0]
    const [top, right = top, bottom = top, left = right] = inset
    // Below nothing, the cut only leaves room for the shadow.
    const cut = [top, right, bottom, left].map((each) => Math.max(0, each))
    return { left: box.left + cut[3], top: box.top + cut[0], width: box.width - cut[1] - cut[3], height: box.height - cut[0] - cut[2], opacity: Number(style.opacity) }
  }, selector)

export const boxOf = (page: Page, selector: string) =>
  page.evaluate((of) => {
    const { left, top, width, height } = document.querySelector(of)!.getBoundingClientRect()
    return { left, top, width, height }
  }, selector)

const UNIT = 'reducing'
const LESSON = 'reducing-1'

/** The chapter of the star the world always has: one lesson, one exercise. */
function installLesson(backend: MockBackend) {
  const lesson = { id: LESSON, subjectId: 'math', gradeLevel: '8', unitId: UNIT, topicId: 'fractions', title: 'Halves', estimatedMinutes: 5 }
  backend.on('GET', '/practice/curriculum/catalog', () => ({
    status: 200,
    body: {
      subjects: [],
      topics: [],
      units: [{ id: UNIT, subjectId: 'math', gradeLevel: '8', topicId: 'fractions', title: 'Reducing fractions', description: '', rolloutState: 'active', order: 0 }],
      lessons: [{ ...lesson, objective: '', difficulty: 'intro', rolloutState: 'active', exerciseCount: 1, source: 'e2e' }],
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
      currentLessonId: LESSON,
      units: [{ id: UNIT, title: 'Reducing fractions', description: '', order: 0, lessons: [{ ...lesson, order: 1, status: 'current', challengeCount: 1 }] }],
    },
  }))
  const challenge = { challengeId: 'reducing-1-e1', lessonId: LESSON, unitId: UNIT, subjectId: 'math', gradeLevel: '8', topicId: 'fractions', topic: 'Reducing fractions', type: 'multiple_choice' }
  backend.on('GET', '/practice/lessons/{lesson_id}', () => ({
    status: 200,
    body: { ...lesson, topic: 'Reducing fractions', difficulty: 'intro', status: 'available', challenges: [{ ...challenge, prompt: 'What is 2/4?', options: ['1/2', '1/3', '1/4'], hintAvailable: false }] },
  }))
  backend.on('POST', '/practice/challenges/{challenge_id}/answer', () => ({
    status: 200,
    body: { attemptId: 'a1', challengeId: challenge.challengeId, correct: false, standardAnswer: '1/2', explanation: 'Two of four are one of two.', feedback: 'Not yet.', retryAllowed: true, attemptsRemaining: 2 },
  }))
}

const REVIEWS = { dueCount: 3, scheduledCount: 5, nextDueAt: '2026-09-29T08:00:00Z' }

export const SCENES = {
  /** Beside a star: the review reminder's. */
  star: {
    bubble: '[data-review-reminder-bubble] > aside',
    home: '[data-unit="reducing"]',
    later: '[data-review-reminder-way="got-it"]',
    async open(page, backend) {
      const world = new StudentWorld(backend)
      world.reviewSummary = REVIEWS
      world.install()
      await signInOnTheMap(page)
      await tipsRead(page)
      await holdAt(page, this.bubble)
      await page.locator('[data-review-reminder-open]').click()
      await held(page, this.bubble)
    },
  },
  /** Beside the carousel's card. */
  landing: {
    bubble: '[data-cluster-landing] > aside',
    home: '[data-carousel-card] [data-carousel-primary]',
    later: '[data-bubble-ways] button:last-child',
    async open(page, backend) {
      const world = new StudentWorld(backend)
      world.newcomer = true
      world.install()
      serveSky(backend, () => integersSky(false))
      await signInAsStudent(page)
      await expect(page.locator('[data-galaxy-reveal]')).toBeVisible()
      await page.locator('[data-solar-planet="math"]').click()
      await holdAt(page, this.bubble)
      await held(page, this.bubble)
    },
  },
  /** By a control over the map: the tip under the review chip. */
  reviewTip: {
    bubble: '[data-tip="reviewTip"]',
    home: '[data-review-reminder-open]',
    later: '[data-context-tip-got-it]',
    async open(page, backend) {
      const world = new StudentWorld(backend)
      world.reviewSummary = REVIEWS
      world.install()
      await signInAsStudent(page)
      await page.goto('/map/math', { waitUntil: 'commit' })
      await holdAt(page, this.bubble)
      await held(page, this.bubble)
    },
  },
  /** By a star's card, or in it on a phone: what is best learned first. */
  prerequisitesTip: {
    bubble: '[data-tip="prerequisitesTip"]',
    home: '[data-star-relations] a',
    later: '[data-context-tip-got-it]',
    async open(page, backend, size) {
      const world = new StudentWorld(backend)
      world.subject = 'physics'
      world.neighbours = true
      world.otherSubjects = true
      world.install()
      await signInAsStudent(page)
      await page.goto('/map/physics/physics-waves-sound-light/oscillations')
      await holdAt(page, this.bubble)
      if (size === 'phone') await page.locator('[data-star-sheet] [aria-expanded]').click()
      await held(page, this.bubble)
    },
  },
  /** On the home, the galaxy shown for the first time. */
  galaxy: {
    bubble: '.solar-reveal-bubble',
    home: '[data-solar-sun]',
    later: 'button:last-child',
    async open(page, backend) {
      const world = new StudentWorld(backend)
      world.newcomer = true
      world.install()
      await page.addInitScript(`document.addEventListener('DOMContentLoaded', () => __holdAt('.solar-reveal-bubble'))`)
      await signInAsStudent(page)
      await held(page, this.bubble)
    },
  },
  /** Ask's tour, at "Ask a teacher". */
  askTour: {
    bubble: '[data-ask-tour-bubble]',
    home: '[data-help-action] button',
    later: '[data-ask-tour-done]',
    async open(page, backend) {
      new StudentWorld(backend).install()
      await signInAsStudent(page)
      await page.getByRole('textbox', { name: 'Your question' }).fill('Why is the sky blue?')
      await holdAt(page, this.bubble)
      await page.locator('[data-ask-surface]').getByRole('textbox', { name: 'Your question' }).press('Enter')
      await held(page, this.bubble)
    },
  },
  /** On the practice stage: by the edge's tab, or over the docked composer. */
  stage: {
    bubble: '[data-stage-ask-tip]',
    home: '[data-ask-handle]',
    homeOn: { wide: '[data-ask-handle]', phone: '[data-ask-docked] [data-composer]' },
    later: '[data-stage-ask-tip] button',
    async open(page, backend) {
      new StudentWorld(backend).install()
      installLesson(backend)
      await signInAsStudent(page)
      await page.goto(`/chapter/${UNIT}/${LESSON}`)
      await page.getByRole('radio', { name: '1/3' }).locator('xpath=ancestor::label').click()
      await holdAt(page, this.bubble)
      await page.getByRole('button', { name: 'Check answer' }).click()
      await held(page, this.bubble)
    },
  },
} satisfies Record<string, Scene>

/** The map's own first-time tips have been seen: they wait for no bubble in the way of this one. */
async function tipsRead(page: Page) {
  const tip = page.locator('[data-context-tip-got-it]')
  await tip.click({ timeout: 6000 })
  await expect(page.locator('[data-context-tip]')).toHaveCount(0)
}
