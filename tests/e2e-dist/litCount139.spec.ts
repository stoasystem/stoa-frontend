/// <reference lib="dom" />
import { readFileSync } from 'node:fs'
import type { MockBackend } from './support/backend'
import { expect, test } from './support/fixtures'
import { signInOnTheMap } from './support/signIn'
import { StudentWorld } from './support/student'

// 卡 139 S：刚点亮一颗星后第一次回到学科页，计数就要是新的，不是刷新后才对。

type Region = { regionId: string; subjectId: string; topics: string[]; units: string[] }

const data = readFileSync(new URL('../../src/features/starmap/constellation/constellationSky.data.ts', import.meta.url), 'utf8')
const REGIONS = JSON.parse(/export const REGIONS_137[^=]*=\s*(\[.*?\])\s*$/ms.exec(data)![1]) as Region[]
const ENGLISH = REGIONS.filter((region) => region.subjectId === 'english')
const ARIES = ENGLISH.find((region) => region.regionId === 'english-sounds')!
const LAST = ARIES.units[3]

function englishSky(lastLit: boolean) {
  const topicOf = new Map<string, string>()
  for (const region of ENGLISH) for (const unit of region.units) topicOf.set(unit, unit.split('-').slice(0, 2).join('-'))
  const topics = [...new Set(topicOf.values())]
  const stars = ENGLISH.flatMap((region) =>
    region.units.map((unitId, order) => {
      const lit = region === ARIES && (unitId !== LAST || lastLit)
      return {
        unitId,
        name: unitId,
        nebulaId: topicOf.get(unitId)!,
        order,
        state: lit ? 'lit' : region === ARIES ? 'in_progress' : 'ready',
        progress: lit ? 1 : 0,
        unmetExercises: 0,
        reviewDue: 0,
        recommendation: null,
        x: 0.5,
        y: 0.5,
        skills: [],
        chapter: { lessonCount: 2, lessonsDone: lit ? 2 : 0, nextLesson: null },
        ...(lit ? { litAt: '2026-12-10T10:00:00Z', litAtSource: 'observed' } : {}),
      }
    }),
  )
  const lit = stars.filter((star) => star.state === 'lit').length
  return {
    view: 'skeleton',
    subjectId: 'english',
    galaxies: [{ subjectId: 'english', name: 'English', lit, total: stars.length, enrolled: true }],
    nebulae: topics.map((topicId, order) => ({ topicId, name: topicId, order, subjectId: 'english' })),
    stars,
    prerequisites: [],
    summary: { lit, total: stars.length, streakDays: 0, score: 0 },
    ...(lastLit ? { unacknowledgedLit: [LAST] } : {}),
  }
}

function serveSky(backend: MockBackend, sky: () => ReturnType<typeof englishSky>) {
  backend.on('GET', '/practice/knowledge-map', () => ({ status: 200, body: sky() }))
  backend.on('GET', '/practice/knowledge-map/stars', () => ({ status: 200, body: { subjectId: 'english', focus: ARIES.units[0], stars: [] } }))
  backend.on('POST', '/practice/knowledge-map/acknowledged-lit', ({ body }) => ({ status: 200, body: { acknowledged: (body as { unitIds: string[] }).unitIds } }))
}

test('back on the subject after lighting a star, the counts are the new ones the first time', async ({ page, backend }) => {
  const world = new StudentWorld(backend)
  world.install()
  let lastLit = false
  serveSky(backend, () => englishSky(lastLit))
  await signInOnTheMap(page)
  await page.goto('/map/english')
  // 卡 140：学科页默认是星座树，计数写在节点的读屏名里，收齐看节点的 data-state。
  // 一次只画一条航线（#859）：先切到它那条。
  const toItsRoute = () => page.locator('[data-route="english-language"]').click()
  await toItsRoute()
  const node = page.locator(`[data-tree-node="${ARIES.regionId}"]`)
  await expect(node).toHaveAttribute('aria-label', /3 of 4 lit/)
  await expect.poll(() => page.evaluate(() => Object.keys(localStorage).filter((key) => key.startsWith('stoa.starmap.sky.')).length)).toBe(1)

  lastLit = true
  await page.goto('/map/english')
  await toItsRoute()
  await expect(node).toHaveAttribute('aria-label', /4 of 4 lit/)
  await expect(node).toHaveAttribute('data-state', 'done')
})

test('a star just lit lights up on the tree, behind its planet, its words over the tree', async ({ page, backend }) => {
  const world = new StudentWorld(backend)
  world.install()
  serveSky(backend, () => englishSky(true))
  await page.emulateMedia({ reducedMotion: 'no-preference' })
  await signInOnTheMap(page)
  await page.goto('/map/english')
  // The light at its height, in the frame it is: where it is, and where the planet is.
  const at = await page.waitForFunction((id) => {
    const glow = document.querySelector<HTMLElement>('[data-tree-glow]')
    const planet = document.querySelector(`[data-tree-node="${id}"]`)
    if (!glow || !planet || Number(glow.style.opacity) < 0.3) return null
    const middle = (element: Element) => {
      const { x, y, width, height } = element.getBoundingClientRect()
      return { x: x + width / 2, y: y + height / 2 }
    }
    return { glow: middle(glow), planet: middle(planet) }
  }, ARIES.regionId)
  const { glow, planet } = (await at.jsonValue())!
  expect(Math.hypot(glow.x - planet.x, glow.y - planet.y)).toBeLessThan(2)

  // Its words, once they show, lie over the tree.
  const onTop = await page.waitForFunction(() => {
    const caption = document.querySelector<HTMLElement>('[data-lighting-caption]')
    if (!caption || Number(caption.style.opacity) < 0.9) return null
    caption.style.pointerEvents = 'auto'
    const { x, y, width, height } = caption.getBoundingClientRect()
    return { underTree: document.elementFromPoint(x + width / 2, y + height / 2)?.closest('[data-constellation-tree]') != null }
  })
  expect(await onTop.jsonValue()).toEqual({ underTree: false })
  await expect(page.locator('[data-lighting]')).toHaveAttribute('data-lighting', 'done')
})

const LESSON = `${LAST}-1`
const CHALLENGE = `${LESSON}-e1`

/** The last lesson of Aries' fourth star: one exercise, answered right, lights it. */
function installLastLesson(backend: MockBackend, light: () => void) {
  const topicId = ARIES.topics[0]
  backend.on('GET', '/practice/curriculum/catalog', () => ({
    status: 200,
    body: {
      subjects: [],
      topics: [],
      units: [{ id: LAST, subjectId: 'english', gradeLevel: '6', topicId, title: LAST, description: '', rolloutState: 'active', order: 3 }],
      lessons: [{ id: LESSON, subjectId: 'english', gradeLevel: '6', unitId: LAST, topicId, title: 'Last lesson', objective: '', difficulty: 'intro', estimatedMinutes: 5, rolloutState: 'active', exerciseCount: 1, source: 'e2e' }],
      rolloutSubjects: ['english'],
      includePreview: false,
      source: 'e2e',
    },
  }))
  backend.on('GET', '/practice/{subject_id}/{topic_id}/roadmap', () => ({
    status: 200,
    body: {
      subjectId: 'english',
      topicId,
      gradeLevel: '6',
      topic: { id: topicId, subjectId: 'english', gradeLevel: '6', title: topicId, description: '', progress: 0 },
      progress: 0,
      currentLessonId: LESSON,
      units: [
        {
          id: LAST,
          title: LAST,
          description: '',
          order: 3,
          lessons: [{ id: LESSON, title: 'Last lesson', order: 1, status: 'current', estimatedMinutes: 5, subjectId: 'english', gradeLevel: '6', topicId, unitId: LAST, challengeCount: 1 }],
        },
      ],
    },
  }))
  backend.on('GET', '/practice/lessons/{lesson_id}', () => ({
    status: 200,
    body: {
      id: LESSON,
      unitId: LAST,
      subjectId: 'english',
      gradeLevel: '6',
      topicId,
      title: 'Last lesson',
      topic: LAST,
      difficulty: 'intro',
      status: 'available',
      estimatedMinutes: 5,
      challenges: [{ challengeId: CHALLENGE, lessonId: LESSON, unitId: LAST, subjectId: 'english', gradeLevel: '6', topicId, topic: LAST, type: 'multiple_choice', prompt: 'Pick B', options: ['A', 'B'], hintAvailable: false }],
    },
  }))
  backend.on('POST', '/practice/challenges/{challenge_id}/answer', () => {
    light()
    return { status: 200, body: { attemptId: 'a1', challengeId: CHALLENGE, correct: true, standardAnswer: 'B', explanation: 'B is right.', feedback: 'Right.', retryAllowed: false, attemptsRemaining: 0 } }
  })
  backend.on('POST', '/practice/lessons/{lesson_id}/complete', () => ({
    status: 200,
    body: { lessonId: LESSON, subjectId: 'english', gradeLevel: '6', topicId, correctCount: 1, totalCount: 1, progressPoints: 10, studyStreak: 1, timeSpentSeconds: 30, mistakes: [] },
  }))
}

test('lit in a lesson, then back on the subject in the same tab: the counts are the new ones the first time', async ({ page, backend }) => {
  const world = new StudentWorld(backend)
  world.install()
  let lastLit = false
  // The read the page makes right after the lesson does not have the star yet; every later one does.
  let lagging = 0
  serveSky(backend, () => {
    if (lastLit && lagging > 0) {
      lagging -= 1
      return englishSky(false)
    }
    return englishSky(lastLit)
  })
  installLastLesson(backend, () => {
    lastLit = true
    lagging = 1
  })
  await signInOnTheMap(page)
  await page.goto(`/chapter/${LAST}/${LESSON}`)
  await page.getByRole('radio', { name: 'B' }).locator('xpath=ancestor::label').click()
  await page.getByRole('button', { name: 'Check answer' }).click()
  await page.getByRole('button', { name: 'Finish lesson' }).click()
  await expect.poll(() => lagging).toBe(0)

  await page.getByRole('link', { name: 'See it on the star map' }).click()
  await page.getByRole('link', { name: 'Back to the star map' }).click()
  await expect(page).toHaveURL(/\/map\/english$/)
  const node = page.locator(`[data-tree-node="${ARIES.regionId}"]`)
  await expect(node).toHaveAttribute('aria-label', /4 of 4 lit/)
  await expect(node).toHaveAttribute('data-state', 'done')
})
