import { readFileSync } from 'node:fs'
import type { Locator, Page } from '@playwright/test'
import type { MockBackend } from './support/backend'
import { expect, test } from './support/fixtures'
import { signInAsStudent, signInOnTheMap } from './support/signIn'
import { StudentWorld } from './support/student'

/*
 * "About you" keeps clear of what is around it (#625), and the map's own
 * controls are where they belong. "About you" lay over the map key at
 * 840 x 760 (by 38 px) and 1280 x 640 (89 px), over the phone's "?" at
 * 375 x 667, and over the where-you-are line there in German; #628 only
 * painted the card on top. Since the main path moved to the home, the card
 * is asked there, centred, the planets waiting behind it: it keeps clear of
 * Ask's docked composer, and the map never shows it. jsdom lays nothing out,
 * so this is checked in the built app, in all four languages (German's
 * longer words make a taller card; French wraps a nebula's top line on a
 * wide stage).
 *
 * Four subjects, so the chips wrap to two rows, the row "which one to start
 * with" is there too, and the card is at its tallest. Where the card is
 * taller than the room it has it scrolls there: what is drawn of it (the card
 * clipped by whatever clips it) is what must keep clear, the wheel must
 * scroll it, and "Done" must be reachable.
 *
 * Since #643 no full key stays on the map at any width: a "?" opens it. Since
 * card 136's follow-ups the help star stands bottom left, the zoom pair bottom
 * right, and no key of glyphs stays on the map.
 */

const VIEWPORTS = [
  { width: 375, height: 812 },
  { width: 375, height: 667 },
  // 卡 139：手机顶栏分了三行，常见机型与矮屏也量一遍。
  { width: 390, height: 844 },
  { width: 360, height: 640 },
  { width: 840, height: 760 },
  { width: 1280, height: 800 },
  { width: 1280, height: 640 },
]

const LANGUAGES = [
  { locale: 'en', done: 'Done' },
  { locale: 'de', done: 'Fertig' },
  { locale: 'fr', done: 'C’est bon' },
  { locale: 'it', done: 'Fatto' },
] as const

/**
 * In a nebula the wide top line used to say "Star map / <nebula> · 0 of 1 lit"
 * beside four subjects' switcher, and wrapped where that left it too little
 * room: in French at 768-900 it ended at 83, under the card band's 76, with
 * "Carte du ciel" on three lines. Since card 136's follow-up (dce78324) the
 * left keeps only the way back ("< Galaxy / <subject>"); the nebula's name and
 * its count stand at the top right, after the subject's planet that opens the
 * switch, with the tools row under them. Narrow wide stages are where the two
 * columns are tightest.
 */
const NEBULA_VIEWPORTS = [
  { width: 768, height: 560 },
  { width: 840, height: 560 },
  { width: 840, height: 760 },
]

/** The view of one nebula, as its link on the map goes there. */
async function intoNebula(page: Page) {
  await page.evaluate(`history.pushState({}, '', '/map/math/math-basics'); dispatchEvent(new PopStateEvent('popstate'))`)
  await expect(page.locator('[data-starmap-stage]')).toHaveAttribute('data-layer', 'nebula')
}

/**
 * A nebula's top line reads whole: the way back on the left on one line (it
 * stood as "Carte / du / ciel" in French at 768-900); the nebula's count in
 * the right column, in the nebula's heading, neither cut nor running out of
 * that column, the stage, or into the way back, nor under the subject's
 * planet before it; and the nebula's whole name in its title when it is cut
 * short.
 */
async function expectTopLineReads(page: Page) {
  const line = (await page.evaluate(`(() => {
    const stage = document.querySelector('[data-starmap-stage]')
    const overlay = stage.querySelector('[data-starmap-map-rows] > [data-starmap-overlay]')
    const where = overlay.querySelector('[data-starmap-top-where]').getBoundingClientRect()
    const tools = overlay.querySelector('[data-starmap-top-tools]')
    const column = tools.getBoundingClientRect()
    const label = stage.querySelector('[data-starmap-map-link] span')
    const lit = stage.querySelector('[data-starmap-lit]')
    const at = lit.getBoundingClientRect()
    const planet = tools.querySelector('[data-planet-toggle]').getBoundingClientRect()
    const meets = (r) => at.left < r.right && at.right > r.left && at.top < r.bottom && at.bottom > r.top
    const name = tools.querySelector('[data-region-heading] h1')
    return {
      label: label.getBoundingClientRect().height,
      lineHeight: parseFloat(getComputedStyle(label).lineHeight),
      litInHeading: Boolean(lit.closest('[data-region-heading]')) && tools.contains(lit),
      litClipped: lit.scrollWidth > lit.clientWidth + 0.5,
      litLeft: at.left,
      litRight: at.right,
      columnLeft: column.left,
      columnRight: column.right,
      stageRight: stage.getBoundingClientRect().right,
      litOverWhere: meets(where),
      litOverPlanet: meets(planet),
      title: name.getAttribute('title'),
      name: name.textContent,
    }
  })()`)) as {
    label: number
    lineHeight: number
    litInHeading: boolean
    litClipped: boolean
    litLeft: number
    litRight: number
    columnLeft: number
    columnRight: number
    stageRight: number
    litOverWhere: boolean
    litOverPlanet: boolean
    title: string | null
    name: string
  }
  expect(Math.abs(line.label - line.lineHeight), `the way back on one line (${line.label} tall, a line is ${line.lineHeight})`).toBeLessThanOrEqual(1)
  expect(line.litInHeading, "the lit count is in the nebula's heading, top right").toBe(true)
  expect(line.litClipped, 'the lit count is not cut').toBe(false)
  expect(line.litRight, 'the lit count stays in its column').toBeLessThanOrEqual(line.columnRight + 0.5)
  expect(line.litLeft, 'the lit count stays in its column').toBeGreaterThanOrEqual(line.columnLeft - 0.5)
  expect(line.litRight, 'the lit count stays on the stage').toBeLessThanOrEqual(line.stageRight + 0.5)
  expect(line.litOverWhere, 'the lit count is not over the way back').toBe(false)
  expect(line.litOverPlanet, "the lit count is not under the subject's planet").toBe(false)
  expect(line.title, 'the whole name in the title').toBe(line.name)
}

/** The map's controls the card must not cover, those drawn at this size. */
const CONTROLS: Record<string, (page: Page) => Locator> = {
  'the help star': (page) => page.locator('[data-starmap-help-button]'),
  // Drawn on the map only while the usage period is paused (#615); a press on the composer is the way back otherwise.
  "Ask's button": (page) => page.locator('[data-ask-reopen]'),
  'the status strip': (page) => page.locator('[data-starmap-status]'),
  'the zoom pair': (page) => page.locator('[data-starmap-zoom]'),
  "Ask's docked composer": (page) => page.locator('[data-composer=docked]'),
  // The stage's first overlay: the where-you-are line, the subject switcher, the tally.
  'the top line': (page) => page.locator('[data-starmap-map-rows] > [data-starmap-overlay]').first().locator('> *'),
}

type Box = { x: number; y: number; width: number; height: number }

function intersection(a: Box, b: Box): Box | null {
  const x = Math.max(a.x, b.x)
  const y = Math.max(a.y, b.y)
  const width = Math.min(a.x + a.width, b.x + b.width) - x
  const height = Math.min(a.y + a.height, b.y + b.height) - y
  return width > 0.5 && height > 0.5 ? { x, y, width, height } : null
}

/** Four galaxies, each with a star to start: the sky of a student on four subjects. */
function fourSubjects(backend: MockBackend) {
  const subjects = [
    ['math', 'Mathematics'],
    ['physics', 'Physics'],
    ['german', 'German'],
    ['english', 'English'],
  ]
  backend.on('GET', '/practice/knowledge-map', () => ({
    status: 200,
    body: {
      view: 'skeleton',
      subjectId: 'math',
      galaxies: subjects.map(([subjectId, name]) => ({ subjectId, name, lit: 0, total: 1, enrolled: true })),
      nebulae: subjects.map(([subjectId, name], order) => ({ topicId: `${subjectId}-basics`, name: `${name} basics`, order, subjectId })),
      stars: subjects.map(([subjectId], index) => ({
        unitId: `${subjectId}-first`,
        name: `First ${subjectId} star`,
        nebulaId: `${subjectId}-basics`,
        order: 0,
        state: 'ready',
        progress: 0,
        unmetExercises: 2,
        reviewDue: 0,
        recommendation: { source: 'system' },
        x: 0.2 + index * 0.2,
        y: 0.5,
        skills: [],
        chapter: { lessonCount: 2, lessonsDone: 0, nextLesson: null },
      })),
      prerequisites: [],
      summary: { lit: 0, total: 4, streakDays: 0, score: 0 },
    },
  }))
}

/** What is drawn of `selector`: its box clipped by every ancestor that clips. */
async function drawnBox(page: Page, selector: string): Promise<Box> {
  return page.evaluate(`(() => {
    const card = document.querySelector(${JSON.stringify(selector)})
    const r = card.getBoundingClientRect()
    let left = r.left, top = r.top, right = r.right, bottom = r.bottom
    for (let el = card.parentElement; el; el = el.parentElement) {
      const style = getComputedStyle(el)
      if (style.overflowX === 'visible' && style.overflowY === 'visible') continue
      const c = el.getBoundingClientRect()
      left = Math.max(left, c.left); top = Math.max(top, c.top); right = Math.min(right, c.right); bottom = Math.min(bottom, c.bottom)
    }
    return { x: left, y: top, width: Math.max(0, right - left), height: Math.max(0, bottom - top) }
  })()`)
}

async function expectClearOfControls(page: Page, cardSelector: string, when: string) {
  const card = await drawnBox(page, cardSelector)
  expect(card.height, `the card is drawn (${when})`).toBeGreaterThan(40)
  for (const [name, controls] of Object.entries(CONTROLS)) {
    for (const control of await controls(page).all()) {
      if (!(await control.isVisible())) continue
      const box = await control.boundingBox()
      if (!box) continue
      expect(intersection(card, box), `the card against ${name} (${when})`).toBeNull()
    }
  }
}

/** A phone's touch target (`TOUCH_TARGET`, components/base/sizes.ts). */
const TAP = 44

/** The corner controls as drawn: the `regular` button's 40 (button/text ratio), reaching to `TAP` on a touch screen. */
const DRAWN = 40

/** What a tap must get on this page: `TAP` where the pointer is coarse (the invisible reach), else what is drawn. */
async function tapFor(page: Page) {
  return (await page.evaluate(`matchMedia('(pointer: coarse)').matches`)) ? TAP : DRAWN
}

/**
 * What a tap takes as `selector`'s button, in whole pixels: along the row and
 * the column through the middle of its drawn box, how many pixels hit it
 * (itself or what is inside it, its invisible `::before` included), the first
 * and past-the-last row that do, and the drawn box. Probed pixel by pixel
 * with `elementFromPoint` (Chrome hit-tests a point at its whole pixel).
 */
async function hitSpan(page: Page, selector: string) {
  return page.evaluate(`(() => {
    const button = document.querySelector(${JSON.stringify(selector)})
    const r = button.getBoundingClientRect()
    const cx = Math.round(r.left + r.width / 2), cy = Math.round(r.top + r.height / 2)
    const hits = (x, y) => { const at = document.elementFromPoint(x, y); return Boolean(at && button.contains(at)) }
    const reach = (dx, dy) => { let d = 1; while (d < 60 && hits(cx + dx * d, cy + dy * d)) d += 1; return d - 1 }
    const left = reach(-1, 0), right = reach(1, 0), up = reach(0, -1), down = reach(0, 1)
    return { width: left + right + 1, height: up + down + 1, top: cy - up, bottom: cy + down + 1, drawn: { top: r.top, bottom: r.bottom, width: r.width, height: r.height } }
  })()`) as Promise<{ width: number; height: number; top: number; bottom: number; drawn: { top: number; bottom: number; width: number; height: number } }>
}

/**
 * No key on the map at all (card 136 follow-up): the help star bottom left,
 * the zoom pair's mirror bottom right, each drawn 40 and a 44 px target on a
 * touch screen (`TOUCH_TARGET`, an invisible ::before; a mouse gets what is drawn),
 * the star drawn smaller inside its button. A phone has both too, standing
 * over the carousel card that runs across the bottom (`placeCornerControl`);
 * they step aside only while an onboarding card is up on a stage under 560
 * (`zoomPairCorner136.test.ts`), and none is up here. "Wide" is the stage's
 * own width (768); these viewports leave the stage the whole width, so a
 * viewport under 768 is a phone.
 */
async function expectCornerControls(page: Page, viewport: { width: number; height: number }) {
  // The "Signed in" toast stands over the top for a few seconds; the controls are measured once it has gone.
  await expect(page.locator('[data-sonner-toast]')).toHaveCount(0, { timeout: 10_000 })
  // On a phone the corners stand over the carousel card, which blinks out every few frames while the
  // landing zoom plays (half a second, on main too); measured once the corners and the card hold still.
  await holdStill(page, ['[data-starmap-help-button]', '[data-starmap-zoom]', '[data-carousel-card]', '[data-starmap-view-toggle]'])
  await expect(page.locator('[data-starmap-legend]')).toHaveCount(0)
  await expect(page.locator('[data-starmap-key]'), 'no glyph key on the map').toHaveCount(0)
  await expect(page.locator('[data-starmap-zoom-toggle]')).toHaveCount(0)
  const help = page.locator('[data-starmap-help-button]')
  const pair = page.locator('[data-starmap-zoom]')
  expect(await help.evaluate((el) => Boolean(el.closest('[data-starmap-status]'))), 'the help star is not in the strip').toBe(false)
  expect(await pair.evaluate((el) => Boolean(el.closest('[data-starmap-status]'))), 'the zoom pair is not in the strip').toBe(false)
  await expect(help).toBeVisible()
  const box = (await help.boundingBox())!
  expect(box.x + box.width / 2, 'the help star is on the left').toBeLessThan(viewport.width / 2)
  expect(box.y, 'the help star is in the bottom half').toBeGreaterThan(viewport.height / 2)
  const star = (await help.locator('svg').boundingBox())!
  expect(star.width, 'the star drawn smaller than its target').toBeLessThan(box.width)
  const tap = await tapFor(page)
  expect(box.width, 'the help star drawn 40').toBeCloseTo(DRAWN, 0)
  const reach = await hitSpan(page, '[data-starmap-help-button]')
  expect(reach.width, `the help star takes a tap ${tap} px wide`).toBeGreaterThanOrEqual(tap)
  expect(reach.height, `the help star takes a tap ${tap} px tall`).toBeGreaterThanOrEqual(tap)
  expect(reach.width, 'a tap reaches no further than the target').toBeLessThanOrEqual(tap + 1)
  expect(reach.height, 'a tap reaches no further than the target').toBeLessThanOrEqual(tap + 1)

  await expect(pair).toBeVisible()
  const pairBox = (await pair.boundingBox())!
  expect(pairBox.x + pairBox.width / 2, 'the zoom pair is on the right').toBeGreaterThan(viewport.width / 2)
  expect(Math.abs(pairBox.y + pairBox.height - (box.y + box.height)), 'the pair and the star mirror each other').toBeLessThanOrEqual(3)
  const zoomIn = (await page.locator('[data-starmap-zoom-step="in"]').boundingBox())!
  const zoomOut = (await page.locator('[data-starmap-zoom-step="out"]').boundingBox())!
  expect(zoomIn.y + zoomIn.height, '+ stands over -').toBeLessThanOrEqual(zoomOut.y + 0.5)
  for (const [name, selector] of [['zoom in', '[data-starmap-zoom-step="in"]'], ['zoom out', '[data-starmap-zoom-step="out"]']] as const) {
    const span = await hitSpan(page, selector)
    expect(span.width, `${name} takes a tap ${tap} px wide`).toBeGreaterThanOrEqual(tap)
    expect(span.height, `${name} takes a tap ${tap} px tall`).toBeGreaterThanOrEqual(tap)
  }
  await expectViewToggle(page, pairBox, box, tap)
  if (viewport.width < 768) {
    // The carousel card spans a phone's bottom: both corners stand over it, neither is under it.
    // 卡 140：第 1 级默认是星座树，转盘（与它的卡）只在切过去时才有。
    const cards = page.locator('[data-carousel-card]')
    if ((await cards.count()) > 0) {
      const card = (await cards.boundingBox())!
      expect(box.y + box.height, 'the help star stands over the carousel card').toBeLessThanOrEqual(card.y + 0.5)
      expect(pairBox.y + pairBox.height, 'the zoom pair stands over the carousel card').toBeLessThanOrEqual(card.y + 0.5)
    }
  }
}

type Drawn = { x: number; y: number; width: number; height: number }

/**
 * 卡 140：星座树的「一次看一座」自成角上按钮，叠在缩放这一对上方（矮屏上方放不下时在它左边），
 * 不压缩放、帮助星、Ask、轮播卡与树上的星座，点得到。转盘上没有它：返回 false。
 */
async function expectViewToggle(page: Page, pairBox: Drawn, box: Drawn, tap: number) {
  const toggle = page.locator('[data-starmap-view-toggle]')
  if ((await toggle.count()) === 0) return false
  await expect(toggle).toBeVisible()
  const t = (await toggle.boundingBox())!
  const meets = (o: { x: number; y: number; width: number; height: number }) => t.x < o.x + o.width && o.x < t.x + t.width && t.y < o.y + o.height && o.y < t.y + t.height
  expect(meets(pairBox), 'the view toggle and the zoom pair do not overlap').toBe(false)
  const above = Math.abs(t.x - pairBox.x) <= 1
  const gap = above ? pairBox.y - (t.y + t.height) : pairBox.x - (t.x + t.width)
  expect(gap, 'the view toggle stands 8-12 px from the zoom pair').toBeGreaterThanOrEqual(8)
  expect(gap, 'the view toggle stands 8-12 px from the zoom pair').toBeLessThanOrEqual(12)
  if (!above) expect(Math.abs(t.y - pairBox.y), 'beside the pair, level with its top').toBeLessThanOrEqual(1)
  expect(meets(box), 'the view toggle is clear of the help star').toBe(false)
  for (const selector of ['[data-ask-docked]', '[data-carousel-card]', '[data-tree-node]']) {
    for (const other of await page.locator(selector).all()) {
      const o = await other.boundingBox()
      if (o) expect(meets(o), `the view toggle is clear of ${selector}`).toBe(false)
    }
  }
  const span = await hitSpan(page, '[data-tree-to-carousel]')
  expect(span.width, `the view toggle takes a tap ${tap} px wide`).toBeGreaterThanOrEqual(tap)
  expect(span.height, `the view toggle takes a tap ${tap} px tall`).toBeGreaterThanOrEqual(tap)
  return true
}

/**
 * Resolves once what `selectors` draw (their boxes, or their absence) has not
 * changed for `frames` frames in a row; fails after `timeout` ms.
 */
async function holdStill(page: Page, selectors: string[], frames = 20, timeout = 5_000) {
  const held = await page.evaluate(
    `new Promise((resolve) => {
      const selectors = ${JSON.stringify(selectors)}
      const read = () => selectors.map((s) => { const e = document.querySelector(s); if (!e) return 'none'; const r = e.getBoundingClientRect(); return [r.x, r.y, r.width, r.height].join(',') }).join('|')
      const until = performance.now() + ${timeout}
      let last = read(), still = 0
      const tick = () => {
        const now = read()
        still = now === last ? still + 1 : 0
        last = now
        if (still >= ${frames}) resolve(true)
        else if (performance.now() > until) resolve(false)
        else requestAnimationFrame(tick)
      }
      requestAnimationFrame(tick)
    })`,
  )
  expect(held, `${selectors.join(', ')} hold still for ${frames} frames`).toBe(true)
}

/** `target` is scrolled into view and is what the page has at its centre. */
async function expectHitAtCentre(page: Page, target: Locator, selector: string) {
  await target.scrollIntoViewIfNeeded()
  const box = await target.boundingBox()
  expect(box, 'the button is laid out').not.toBeNull()
  const hit = await page.evaluate(`(() => {
    const target = document.querySelector(${JSON.stringify(selector)})
    const at = document.elementFromPoint(${box!.x + box!.width / 2}, ${box!.y + box!.height / 2})
    return Boolean(at && target.contains(at))
  })()`)
  expect(hit, 'the element at the button\'s centre is the button').toBe(true)
}

async function expectNoSidewaysScroll(page: Page, width: number) {
  expect(await page.locator('html').evaluate((root) => root.scrollWidth), 'the page does not scroll sideways').toBeLessThanOrEqual(width)
}

/**
 * The card has the same room on both sides (#645): a phone kept the right
 * edge for Ask's button there, which is in the composer's row now.
 */
async function expectCentred(page: Page, cardSelector: string, width: number) {
  const card = (await page.locator(cardSelector).boundingBox())!
  const left = card.x
  const right = width - (card.x + card.width)
  expect(Math.abs(left - right), `the card's room left (${left}) and right (${right})`).toBeLessThanOrEqual(1)
}

test('a tap 4 px inside the edge of the phone\'s "?", off its star, still opens what the map\'s glyphs mean, at 375 x 812', async ({ page, backend }) => {
  new StudentWorld(backend).install()
  await page.setViewportSize({ width: 375, height: 812 })
  await signInOnTheMap(page)
  const help = page.locator('[data-starmap-help-button]')
  await expect(help).toBeVisible()
  const box = (await help.boundingBox())!
  // Drawn 40 (the regular button's height), the star smaller inside it; a touch screen reaches 44.
  expect(box.width, 'drawn 40').toBeCloseTo(DRAWN, 0)
  expect(box.height, 'drawn 40').toBeCloseTo(DRAWN, 0)
  const star = (await help.locator('svg').boundingBox())!
  expect(box.y + 4, 'the tap lands above the star').toBeLessThan(star.y)
  await expect(page.locator('[data-starmap-help-dialog]')).toHaveCount(0)
  await page.mouse.click(box.x + box.width / 2, box.y + 4)
  await expect(page.locator('[data-starmap-help-dialog]')).toBeVisible()
})

for (const language of LANGUAGES) {
  for (const viewport of VIEWPORTS) {
    const size = `${viewport.width} x ${viewport.height}`

    test(`"About you" on the home keeps clear of what is around it at ${size}, in ${language.locale}`, async ({ page, backend }) => {
      const world = new StudentWorld(backend)
      world.newcomer = true
      world.grade = ''
      world.primarySubjects = []
      world.locale = language.locale
      world.install()
      fourSubjects(backend)
      await page.setViewportSize(viewport)
      await signInAsStudent(page)

      const card = page.locator('[data-about-you] section')
      await expect(card).toBeVisible()
      await expect(page).toHaveURL('/')
      await expect(card.getByRole('checkbox')).toHaveCount(4)
      // Four ticked: which one to start with, the first chosen to begin with.
      await expect(card.locator('[data-start-with] input[type=radio]')).toHaveCount(4)
      await expect(card.locator('[data-start-with] input[type=radio]').first()).toBeChecked()
      // The "Signed in" toast stands over the top for a few seconds.
      await expect(page.locator('[data-sonner-toast]')).toHaveCount(0, { timeout: 10_000 })
      await expectClearOfControls(page, '[data-about-you] section', 'as it opens')
      await expectCentred(page, '[data-about-you] section', viewport.width)

      // The buttons keep a gap under the chips above them (#625: "Done" touched the chips).
      const done = card.getByRole('button', { name: language.done, exact: true })
      const fieldset = (await card.locator('fieldset').last().boundingBox())!
      const buttons = (await done.locator('..').boundingBox())!
      expect(buttons.y - (fieldset.y + fieldset.height), 'the gap over the buttons').toBeGreaterThanOrEqual(12)

      // Taller than the room it has, the card scrolls under the wheel (or a finger),
      // whichever of it, its wrapper and what it asks (under Murmi and the title, which stay) holds the overflow.
      const scrollers = [card, card.locator('..'), card.locator('[data-about-you-asks]')]
      let scroller: Locator | null = null
      for (const candidate of scrollers) {
        if (await candidate.evaluate((el) => el.scrollHeight > el.clientHeight + 1)) scroller = candidate
      }
      if (scroller) {
        const drawn = await drawnBox(page, '[data-about-you] section')
        await page.mouse.move(drawn.x + drawn.width / 2, drawn.y + drawn.height / 2)
        await page.mouse.wheel(0, 400)
        await expect.poll(() => scroller.evaluate((el) => el.scrollTop), 'the card scrolls under the wheel').toBeGreaterThan(0)
        await expectClearOfControls(page, '[data-about-you] section', 'scrolled')
      }

      await expectHitAtCentre(page, done, '[data-about-you] button[type=submit]')
      await expectClearOfControls(page, '[data-about-you] section', '"Done" in view')
      await expectNoSidewaysScroll(page, viewport.width)
    })

    // Plan B's separate question is gone: "About you" asks which one to start with. The map's
    // controls are still checked where they stand, as they were beside the cards.
    test(`the map's help star and zoom stand in their corners at ${size}, in ${language.locale}`, async ({ page, backend }) => {
      const world = new StudentWorld(backend)
      world.locale = language.locale
      world.install()
      fourSubjects(backend)
      await page.setViewportSize(viewport)
      await signInOnTheMap(page)
      await expect(page.locator('[data-about-you], [data-first-question]')).toHaveCount(0)
      await expectCornerControls(page, viewport)
      await expectNoSidewaysScroll(page, viewport.width)
    })
  }

  for (const viewport of NEBULA_VIEWPORTS) {
    const size = `${viewport.width} x ${viewport.height}`

    // "About you" is asked on the home only: a nebula's top line never meets a card. It still reads whole.
    test(`a nebula's top line reads whole however it wraps, at ${size}, in ${language.locale}`, async ({ page, backend }) => {
      const world = new StudentWorld(backend)
      world.locale = language.locale
      world.install()
      fourSubjects(backend)
      await page.setViewportSize(viewport)
      await signInOnTheMap(page)
      await intoNebula(page)
      await expectTopLineReads(page)
    })
  }
}

// 卡 140：星座树（第 1 级默认）上，「一次看一座」与缩放这一对各占一处，互不相压（合并后它曾正好盖住「放大」）。
// 数学是最大的一棵树。灯塔抽屉自己打开着：矮手机上按钮叠不到缩放上方，站到它左边，树得让出那一条。
type Region = { regionId: string; subjectId: string; units: string[] }
const REGIONS = JSON.parse(
  /export const REGIONS_137[^=]*=\s*(\[.*?\])\s*$/ms.exec(readFileSync(new URL('../../src/features/starmap/constellation/constellationSky.data.ts', import.meta.url), 'utf8'))![1],
) as Region[]

function mathTree(backend: MockBackend) {
  const math = REGIONS.filter((region) => region.subjectId === 'math')
  const topicOf = (unitId: string) => unitId.split('-').slice(0, 2).join('-')
  const stars = math.flatMap((region) =>
    region.units.map((unitId, order) => ({
      unitId,
      name: unitId,
      nebulaId: topicOf(unitId),
      order,
      state: 'ready',
      progress: 0,
      unmetExercises: 0,
      reviewDue: 0,
      recommendation: null,
      x: 0.5,
      y: 0.5,
      skills: [],
      chapter: { lessonCount: 2, lessonsDone: 0, nextLesson: null },
    })),
  )
  const topics = [...new Set(stars.map((star) => star.nebulaId))]
  backend.on('GET', '/practice/knowledge-map', () => ({
    status: 200,
    body: {
      view: 'skeleton',
      subjectId: 'math',
      galaxies: [{ subjectId: 'math', name: 'Mathematics', lit: 0, total: stars.length, enrolled: true }],
      nebulae: topics.map((topicId, order) => ({ topicId, name: topicId, order, subjectId: 'math' })),
      stars,
      prerequisites: [],
      summary: { lit: 0, total: stars.length, streakDays: 0, score: 0 },
    },
  }))
  backend.on('GET', '/practice/knowledge-map/stars', () => ({ status: 200, body: { subjectId: 'math', focus: stars[0].unitId, stars: [] } }))
}

for (const viewport of [
  { width: 375, height: 812 },
  { width: 360, height: 640 },
  { width: 1280, height: 800 },
  { width: 1440, height: 900 },
]) {
  test(`the tree's view toggle stands clear of the zoom pair at ${viewport.width} x ${viewport.height}`, async ({ page, backend }) => {
    new StudentWorld(backend).install()
    mathTree(backend)
    await page.setViewportSize(viewport)
    await signInOnTheMap(page)
    await expect(page.locator('[data-constellation-tree]')).toBeVisible()
    await expect(page.locator('[data-sonner-toast]')).toHaveCount(0, { timeout: 10_000 })
    await holdStill(page, ['[data-starmap-help-button]', '[data-starmap-zoom]', '[data-starmap-view-toggle]'])
    const pairBox = (await page.locator('[data-starmap-zoom]').boundingBox())!
    const box = (await page.locator('[data-starmap-help-button]').boundingBox())!
    expect(await expectViewToggle(page, pairBox, box, await tapFor(page)), 'the tree shows its view toggle').toBe(true)
    // 「放大」点在正中点得到（合并后它被「一次看一座」盖住）。
    const span = await hitSpan(page, '[data-starmap-zoom-step="in"]')
    expect(span.width, 'zoom in is hit at its centre').toBeGreaterThan(0)
  })
}

// 树会滚动：按钮那一条竖道里一座也不能有，不只是此刻不压着。灯塔抽屉开着、放下，各看一遍。
test('no planet can be scrolled under the corner buttons of a phone, with the lighthouse drawer up or put aside', async ({ page, backend }) => {
  test.setTimeout(120_000)
  new StudentWorld(backend).install()
  mathTree(backend)
  await page.setViewportSize({ width: 390, height: 844 })
  await signInOnTheMap(page)
  const drawer = page.locator('[data-lighthouse-drawer]')
  await expect(drawer).toBeVisible()
  const beside: string[] = []
  const look = async (when: string) => {
    for (const [width, height] of [[320, 568], [320, 700], [360, 640], [375, 667], [390, 844], [412, 915], [430, 932], [640, 360]]) {
      const at = `${width} x ${height}, ${when}`
      await page.setViewportSize({ width, height })
      await holdStill(page, ['[data-starmap-zoom]', '[data-starmap-view-toggle]', '[data-tree-node]'])
      const toggle = page.locator('[data-starmap-view-toggle]')
      // A stage too low for the drawer and the buttons: they step aside (`placeCornerControl`).
      if (!(await toggle.isVisible())) {
        expect(when, `${at}: the buttons are there`).toBe('drawer up')
        continue
      }
      const t = (await toggle.boundingBox())!
      const pair = (await page.locator('[data-starmap-zoom]').boundingBox())!
      if (t.x + t.width < pair.x) beside.push(at)
      const lane = Math.min(t.x, pair.x)
      const rights = await page.locator('[data-tree-node]').evaluateAll((nodes) => nodes.map((node) => node.getBoundingClientRect().right))
      expect(rights.length).toBeGreaterThan(20)
      expect(Math.max(...rights), `${at}: every planet stands left of the buttons`).toBeLessThanOrEqual(lane)
    }
  }
  await look('drawer up')
  expect(beside, 'the toggle was seen beside the pair').not.toEqual([])
  await page.setViewportSize({ width: 390, height: 844 })
  await page.locator('[data-lighthouse-later]').click()
  await expect(drawer).toHaveCount(0)
  await look('drawer put aside')
})
