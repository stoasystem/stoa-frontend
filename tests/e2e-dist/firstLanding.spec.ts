import { readFileSync } from 'node:fs'
import type { Page } from '@playwright/test'
import { HOLDABLE_CLOCK } from './support/clock'
import { expect, test } from './support/fixtures'
import type { MockBackend } from './support/backend'
import { signInAsStudent } from './support/signIn'
import { StudentWorld } from './support/student'

/** Murmi's line over the carousel's card on the first landing (2026-12). */
const LANDING = 'Each constellation is a chapter, and its stars are what you’ll learn. Start with the first one.'

type Region = { regionId: string; subjectId: string; topics: string[]; units: string[] }

// A constellation of the real regions' table, so the carousel's card has its "Start" (card 138 A).
const data = readFileSync(new URL('../../src/features/starmap/constellation/constellationSky.data.ts', import.meta.url), 'utf8')
const REGIONS = JSON.parse(/export const REGIONS_137[^=]*=\s*(\[.*?\])\s*$/ms.exec(data)![1]) as Region[]
const INTEGERS = REGIONS.find((region) => region.regionId === 'math-counting-to-1000')!
const TOPIC = INTEGERS.topics[0]
const [FIRST, SECOND] = INTEGERS.units
const NAMES: Record<string, string> = { [FIRST]: 'Numbers to 20', [SECOND]: 'Adding to 10' }

/** That constellation's stars for a newcomer: nothing started, the first recommended; or (`firstLit`) the first just lit, the second next. */
function integersSky(firstLit: boolean) {
  const stars = INTEGERS.units.map((unitId, order) => {
    const lit = firstLit && unitId === FIRST
    const recommended = firstLit ? unitId === SECOND : unitId === FIRST
    return {
      unitId,
      name: NAMES[unitId] ?? unitId,
      nebulaId: TOPIC,
      order,
      state: lit ? 'lit' : 'ready',
      progress: lit ? 1 : 0,
      unmetExercises: 0,
      reviewDue: 0,
      recommendation: recommended ? (firstLit ? { source: 'system', reason: 'after_lit', relatedUnitId: FIRST } : { source: 'system', reason: 'start', relatedUnitId: null }) : null,
      x: 0.5,
      y: 0.5,
      skills: [],
      chapter: { lessonCount: 2, lessonsDone: lit ? 2 : 0, nextLesson: null },
      ...(lit ? { litAt: '2026-12-10T10:00:00Z', litAtSource: 'observed' } : {}),
    }
  })
  const lit = firstLit ? 1 : 0
  return {
    view: 'skeleton',
    subjectId: 'math',
    galaxies: [{ subjectId: 'math', name: 'Mathematics', lit, total: stars.length, enrolled: true }],
    nebulae: [{ topicId: TOPIC, name: 'Numbers', order: 0, subjectId: 'math' }],
    stars,
    prerequisites: [],
    summary: { lit, total: stars.length, streakDays: 0, score: 0 },
  }
}

function serveSky(backend: MockBackend, sky: () => ReturnType<typeof integersSky> & { unacknowledgedLit?: string[] }) {
  backend.on('GET', '/practice/knowledge-map', () => ({ status: 200, body: sky() }))
  backend.on('GET', '/practice/knowledge-map/stars', () => ({
    status: 200,
    body: { subjectId: 'math', focus: FIRST, stars: [{ ...sky().stars[0], relation: 'focus', prerequisiteUnitIds: [], practiceSets: [] }] },
  }))
}

/** The first star's chapter, as the catalog and its topic's roadmap say it: two lessons, none done. */
function installFirstChapter(backend: MockBackend) {
  const lesson = (id: string, order: number, status: string) => ({ id, title: `Lesson ${order}`, order, status, estimatedMinutes: 5, subjectId: 'math', gradeLevel: '6', topicId: TOPIC, unitId: FIRST, challengeCount: 2 })
  backend.on('GET', '/practice/curriculum/catalog', () => ({
    status: 200,
    body: {
      subjects: [],
      topics: [],
      units: [{ id: FIRST, subjectId: 'math', gradeLevel: '6', topicId: TOPIC, title: NAMES[FIRST], description: '', rolloutState: 'active', order: 0 }],
      lessons: [1, 2].map((order) => ({ id: `${FIRST}-${order}`, subjectId: 'math', gradeLevel: '6', unitId: FIRST, topicId: TOPIC, title: `Lesson ${order}`, objective: '', difficulty: 'intro', estimatedMinutes: 5, rolloutState: 'active', exerciseCount: 2, source: 'e2e' })),
      rolloutSubjects: ['math'],
      includePreview: false,
      source: 'e2e',
    },
  }))
  backend.on('GET', '/practice/{subject_id}/{topic_id}/roadmap', () => ({
    status: 200,
    body: {
      subjectId: 'math',
      topicId: TOPIC,
      gradeLevel: '6',
      topic: { id: TOPIC, subjectId: 'math', gradeLevel: '6', title: 'Numbers', description: '', progress: 0 },
      progress: 0,
      currentLessonId: `${FIRST}-1`,
      units: [{ id: FIRST, title: NAMES[FIRST], description: '', order: 0, lessons: [lesson(`${FIRST}-1`, 1, 'current'), lesson(`${FIRST}-2`, 2, 'locked')] }],
    },
  }))
}

/**
 * A newcomer signs in to the home (`/`, the solar system), as everyone does: the galaxy is shown
 * to them, Murmi says what it is, and the planet to start with calls. Choosing it opens its star map.
 */
async function fromTheGalaxy(page: Page) {
  await expect(page).toHaveURL('/')
  const reveal = page.getByRole('complementary', { name: 'This is your galaxy.' })
  await expect(reveal).toBeVisible()
  await expect(reveal).toContainText('Each planet is a subject; the sun shows how many stars you’ve lit in total.')
  const math = page.locator('[data-solar-planet="math"]')
  await expect(math).toHaveAttribute('data-solar-recommended', 'true')
  await math.click()
  await expect(page).toHaveURL('/map/math')
  await expect(reveal).toHaveCount(0)
}

// The first landing (#467; on constellations #747, #769; 2026-12): a student who has not started
// anything opens the planet to start with from the galaxy (#812) and lands on the whole view, the
// carousel resting on the constellation that holds the recommended star, Murmi over the card's "Start". A newcomer's "Start" goes straight into that
// star's chapter, where Murmi says what the stops are for; back on the star map, neither the
// landing nor the constellations' hint comes again.
test('a newcomer lands on the whole view, Murmi over the carousel card, whose "Start" opens the chapter', async ({ page, backend }) => {
  const world = new StudentWorld(backend)
  world.newcomer = true
  world.install()
  serveSky(backend, () => integersSky(false))
  installFirstChapter(backend)
  await signInAsStudent(page)

  // The home first, then the planet chosen: the whole view of its sky.
  await fromTheGalaxy(page)
  const landing = page.getByRole('complementary', { name: LANDING })
  await expect(landing).toBeVisible()
  await expect(landing.getByRole('button', { name: 'Find my own star' })).toBeVisible()
  await expect(page.locator(`[data-cluster-landing="${INTEGERS.regionId}"]`)).toHaveCount(1)
  await expect(page.getByRole('complementary', { name: 'Each area is a constellation' })).toHaveCount(0)
  const card = page.locator(`[data-carousel-card][data-carousel-region="${INTEGERS.regionId}"]`)
  await expect(card).toBeVisible()

  await card.locator('[data-carousel-primary]').click()
  await expect(page).toHaveURL(`/chapter/${FIRST}`)
  await expect(page.locator('[data-chapter-intro]')).toContainText('Finish these stops and the star lights up.')

  await page.goBack()
  // On the way back a still picture of the map is there too (`starFlight.spec.ts`).
  await expect(page.locator('[data-motion-passage]:not([hidden])')).toHaveCount(0)
  await expect(page.locator('[data-starmap-stage]')).toBeVisible()
  await expect(page.getByRole('complementary', { name: LANDING })).toHaveCount(0)
  await expect(page.getByRole('complementary', { name: 'Each area is a constellation' })).toHaveCount(0)
})

// The star on the carousel is the one that flies (`starFlight.spec.ts`), and Murmi's bubble, which
// says itself that it is to be seen, is not left standing over the chapter.
test('on a phone the newcomer’s "Start" flies the star in, and nothing of the map stays over the chapter', async ({ page, backend }) => {
  const world = new StudentWorld(backend)
  world.newcomer = true
  world.install()
  serveSky(backend, () => integersSky(false))
  installFirstChapter(backend)
  await page.addInitScript({ content: HOLDABLE_CLOCK })
  await page.emulateMedia({ reducedMotion: 'no-preference' })
  await page.setViewportSize({ width: 390, height: 844 })
  await signInAsStudent(page)
  await fromTheGalaxy(page)
  await expect(page.getByRole('complementary', { name: LANDING })).toBeVisible()
  await page.evaluate('__hold()')
  await page.locator(`[data-carousel-card][data-carousel-region="${INTEGERS.regionId}"] [data-carousel-primary]`).click()
  await expect(page.locator('[data-flight-star]')).toHaveCount(1)
  await expect(page.locator('[data-chapter-state="ready"]')).toBeAttached()
  await page.evaluate('__step(80)')
  await page.evaluate('__step(200)')
  const left = await page.evaluate(`[...document.querySelectorAll('[data-motion-copy] aside')].map((bubble) => {
    let seen = getComputedStyle(bubble).visibility === 'visible' ? 1 : 0
    for (let at = bubble; at; at = at.parentElement) seen *= Number(getComputedStyle(at).opacity)
    return seen
  })`)
  expect(left).toEqual([0])
  await page.evaluate('__go()')
  await expect(page.locator('[data-motion-passage]:not([hidden])')).toHaveCount(0)
})

// The first star lit (2026-12): back on the map, the flare, then the whole view with the carousel on
// the next star's constellation and Murmi beside that star, saying where a whole constellation goes.
test('the first star lit: Murmi beside the next star, on the whole view', async ({ page, backend }) => {
  const world = new StudentWorld(backend)
  world.newcomer = true
  world.install()
  let acknowledged = false
  serveSky(backend, () => ({ ...integersSky(true), ...(acknowledged ? {} : { unacknowledgedLit: [FIRST] }) }))
  backend.on('POST', '/practice/knowledge-map/acknowledged-lit', ({ body }) => {
    acknowledged = true
    return { status: 200, body: { acknowledged: (body as { unitIds: string[] }).unitIds } }
  })
  await signInAsStudent(page)
  // A star lit: sign-in opens the galaxy; the lighting moment is the subject's map's.
  await page.goto('/map/math')

  const reveal = page.getByRole('complementary', { name: 'Your first star is lit!' })
  await expect(reveal).toBeVisible({ timeout: 15000 })
  await expect(reveal).toContainText(`When a whole constellation is lit, it goes into your collection. Next: ${NAMES[SECOND]}`)
  await expect(reveal.getByRole('link', { name: 'Show me the next star' })).toBeVisible()
  // The constellation tree steps aside for it: nothing lies over the bubble.
  await expect(page.locator('[data-constellation-tree]')).toHaveCount(0)
  await reveal.getByRole('link', { name: 'Show me the next star' }).click({ trial: true })
  await reveal.getByRole('button', { name: 'Got it' }).click()
  await expect(reveal).toBeHidden()
  await expect(page.locator('[data-constellation-tree]')).toBeVisible()
})

// "About you" (#591): a newcomer whose profile has no year group is asked it,
// and the subjects school is on, on the home before the galaxy is shown. The
// answer is written as codes; the sky read again recommends by year group, and
// the landing follows it.
test('a newcomer with no year group is asked first, and lands where the year group starts', async ({ page, backend }) => {
  const world = new StudentWorld(backend)
  world.newcomer = true
  world.grade = ''
  world.primarySubjects = []
  world.install()
  await signInAsStudent(page)

  const about = page.getByRole('region', { name: 'About you' })
  await expect(about).toBeVisible()
  const grade = about.getByRole('combobox', { name: 'Your year group' })
  await expect(grade).toBeFocused()
  await expect(about.getByRole('checkbox', { name: 'Mathematics' })).toBeChecked()
  // One subject ticked: nothing to choose to start with.
  await expect(about.getByRole('group', { name: 'Which one do you want to start with?' })).toHaveCount(0)
  // On the home, the planets waiting behind the card.
  await expect(page).toHaveURL('/')
  await expect(page.locator('[data-solar-home]')).toHaveAttribute('data-solar-first-run', 'veiled')

  await grade.selectOption({ label: 'Year 6 (primary school)' })
  await about.getByRole('button', { name: 'Done' }).click()

  await expect(about).toBeHidden()
  expect(world.profileWrites).toEqual([{ grade: 'grade_6_primary', primarySubjects: ['math'] }])
  await fromTheGalaxy(page)
  await expect(page.getByRole('complementary', { name: LANDING })).toBeVisible()
})

test('"Later" (or Escape) lands as before, and is not asked again in this tab', async ({ page, backend }) => {
  const world = new StudentWorld(backend)
  world.newcomer = true
  world.grade = '6. Klasse'
  world.install()
  await signInAsStudent(page)

  const about = page.getByRole('region', { name: 'About you' })
  await expect(about).toBeVisible()
  // Old text the backend cannot read: nothing chosen.
  await expect(about.getByRole('combobox', { name: 'Your year group' })).toHaveValue('')
  await page.keyboard.press('Escape')

  await expect(about).toBeHidden()
  expect(world.profileWrites).toEqual([])
  await fromTheGalaxy(page)
  await expect(page.getByRole('complementary', { name: LANDING })).toBeVisible()

  // On the map in this tab: "Later" holds, nothing sends the student home again.
  await page.reload()
  await expect(page).toHaveURL('/map/math')
  await expect(page.getByRole('complementary', { name: LANDING })).toBeVisible()
  await expect(page.getByRole('region', { name: 'About you' })).toHaveCount(0)
  expect(world.profileWrites).toEqual([])
})

// A link straight to a star map (a notification, a bookmark) before "About you" is answered:
// the map asks nothing itself, the home does, and the student is back on that map after.
test('a newcomer opening a star map before "About you" answers it on the home, then is back on that map', async ({ page, backend }) => {
  const world = new StudentWorld(backend)
  world.newcomer = true
  world.grade = ''
  world.install()
  await signInAsStudent(page)
  await expect(page.getByRole('region', { name: 'About you' })).toBeVisible()

  await page.goto('/map/math')
  const about = page.getByRole('region', { name: 'About you' })
  await expect(about).toBeVisible()
  await expect(page).toHaveURL('/')
  await expect(page.locator('[data-starmap-route]')).toHaveCount(0)
  await about.getByRole('button', { name: 'Later' }).click()

  await expect(page).toHaveURL('/map/math')
  await expect(page.locator('[data-starmap-route]')).toBeVisible()
  await expect(page.getByRole('complementary', { name: 'This is your galaxy.' })).toHaveCount(0)
})
