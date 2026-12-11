import type { Locator, Page } from '@playwright/test'
import type { MockBackend } from './support/backend'
import { expect, test } from './support/fixtures'
import { signInAsStudent, signInOnTheMap } from './support/signIn'
import { StudentWorld } from './support/student'

/*
 * The onboarding cards over the map keep clear of the map's own controls
 * (#625). "About you" lay over the map key at 840 x 760 (by 38 px) and
 * 1280 x 640 (89 px), over the phone's "?" at 375 x 667, and over the
 * where-you-are line there in German; #628 only painted the card on top.
 * jsdom lays nothing out, so this is checked in the built app, in all four
 * languages (German's longer words make a taller card; French wraps a
 * nebula's top line on a wide stage).
 *
 * Four subjects, so the chips wrap to two rows and the card is at its
 * tallest. Where the card is taller than the room between the controls it
 * scrolls there: what is drawn of it (the card clipped by whatever clips it)
 * is what must keep clear, the wheel must scroll it (the map took every wheel
 * for its zoom), and "Done" must be reachable.
 *
 * Since #643 no full key stays on the map at any width: a "?" opens it. Since
 * card 136 the "?" stands in the status strip at the top right, the zoom pair
 * (always shown since its follow-up) bottom right, and a wide stage keeps a
 * four-line key of the star glyphs bottom left. The cards keep clear of all of them.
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
  { locale: 'en', done: 'Done', unsure: 'Not sure' },
  { locale: 'de', done: 'Fertig', unsure: 'Weiss nicht' },
  { locale: 'fr', done: 'C’est bon', unsure: 'Je ne sais pas' },
  { locale: 'it', done: 'Fatto', unsure: 'Non lo so' },
] as const

/**
 * In a nebula the wide top line says "Star map / <nebula> · 0 of 1 lit"
 * beside four subjects' switcher, and wraps where that leaves it too little
 * room: in French at 768-900 it ended at 83, under the card band's 76, with
 * "Carte du ciel" on three lines; it now takes a second row (down to 104) in
 * every language at 768-840. Short enough that the card fills its band, so
 * a band starting too high shows.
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
 * A nebula's where-you-are line reads whole: "Star map" on one line (it
 * stood as "Carte / du / ciel" in French at 768-900), the lit count neither
 * cut nor under the subject switcher, and the nebula's whole name in its
 * title when it is cut short.
 */
async function expectTopLineReads(page: Page) {
  const line = (await page.evaluate(`(() => {
    const stage = document.querySelector('[data-starmap-stage]')
    const cell = stage.querySelector(':scope > [data-starmap-overlay] > *')
    const label = stage.querySelector('[data-starmap-map-link] span')
    const lit = stage.querySelector('[data-starmap-lit]')
    const name = stage.querySelector(':scope > [data-starmap-overlay] h1')
    const switcher = cell.nextElementSibling.getBoundingClientRect()
    return {
      label: label.getBoundingClientRect().height,
      lineHeight: parseFloat(getComputedStyle(label).lineHeight),
      litClipped: lit.scrollWidth > lit.clientWidth + 0.5,
      litRight: lit.getBoundingClientRect().right,
      cellRight: cell.getBoundingClientRect().right,
      litOverSwitcher: lit.getBoundingClientRect().right > switcher.left && lit.getBoundingClientRect().bottom > switcher.top && lit.getBoundingClientRect().top < switcher.bottom,
      title: name.getAttribute('title'),
      name: name.textContent,
    }
  })()`)) as { label: number; lineHeight: number; litClipped: boolean; litRight: number; cellRight: number; litOverSwitcher: boolean; title: string | null; name: string }
  expect(Math.abs(line.label - line.lineHeight), `"Star map" on one line (${line.label} tall, a line is ${line.lineHeight})`).toBeLessThanOrEqual(1)
  expect(line.litClipped, 'the lit count is not cut').toBe(false)
  expect(line.litRight, 'the lit count stays in its column').toBeLessThanOrEqual(line.cellRight + 0.5)
  expect(line.litOverSwitcher, 'the lit count is not under the subject switcher').toBe(false)
  expect(line.title, 'the whole name in the title').toBe(line.name)
}

/** The card starts at least 12 px under the top line as drawn (`TOP_LINE_GAP`). */
async function expectUnderTheTopLine(page: Page, cardSelector: string) {
  const card = await drawnBox(page, cardSelector)
  let bottom = 0
  for (const part of await CONTROLS['the top line'](page).all()) {
    const box = await part.boundingBox()
    if (box) bottom = Math.max(bottom, box.y + box.height)
  }
  expect(bottom, 'the top line is drawn').toBeGreaterThan(0)
  expect(card.y - bottom, 'the room between the top line and the card').toBeGreaterThanOrEqual(11.5)
}

/** The map's controls the card must not cover, those drawn at this size. */
const CONTROLS: Record<string, (page: Page) => Locator> = {
  'the "?"': (page) => page.locator('[data-starmap-help-button]'),
  // Drawn on the map only while the usage period is paused (#615); a press on the composer is the way back otherwise.
  "Ask's button": (page) => page.locator('[data-ask-reopen]'),
  'the status strip': (page) => page.locator('[data-starmap-status]'),
  'the zoom pair': (page) => page.locator('[data-starmap-zoom]'),
  'the glyph key': (page) => page.locator('[data-starmap-key]'),
  "Ask's docked composer": (page) => page.locator('[data-composer=docked]'),
  // The stage's first overlay: the where-you-are line, the subject switcher, the tally.
  'the top line': (page) => page.locator('[data-starmap-stage] > [data-starmap-overlay]').first().locator('> *'),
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
 * No full key on the map; the help star in the status strip at the top right
 * (card 136; #643 had it bottom left), a 44 px target (`TOUCH_TARGET`) at
 * every width, the star drawn smaller inside it. The zoom pair is bottom right,
 * out of the strip, + over -, each button 44 px too; under 560 it steps aside
 * while the onboarding card is up.
 * A wide stage keeps the four glyphs' key bottom left; a phone has it in the
 * help only. "Wide" is the stage's own width (768); these viewports leave the
 * stage the whole width, so a viewport under 768 is a phone.
 */
async function expectHelpInTheStrip(page: Page, viewport: { width: number; height: number }) {
  // The "Signed in" toast stands over the top for a few seconds; the strip is measured once it has gone.
  await expect(page.locator('[data-sonner-toast]')).toHaveCount(0, { timeout: 10_000 })
  await expect(page.locator('[data-starmap-legend]')).toHaveCount(0)
  const help = page.locator('[data-starmap-help-button]')
  await expect(help).toBeVisible()
  const box = (await help.boundingBox())!
  const strip = (await page.locator('[data-starmap-status]').boundingBox())!
  expect(await help.evaluate((el) => Boolean(el.closest('[data-starmap-status]'))), 'the "?" is in the status strip').toBe(true)
  expect(box.x + box.width / 2, 'the "?" is on the right').toBeGreaterThan(viewport.width / 2)
  expect(await help.evaluate((el) => el.closest('[data-starmap-stage]')!.querySelector(':scope > [data-starmap-overlay]')!.contains(el)), 'the "?" is in the top line').toBe(true)
  expect(box.y + box.height, 'the "?" is in the top half').toBeLessThan(viewport.height / 2)
  const star = (await help.locator('svg').boundingBox())!
  expect(star.width, 'the star drawn smaller than its target').toBeLessThan(box.width)

  const reach = await hitSpan(page, '[data-starmap-help-button]')
  expect(reach.width, 'the "?" takes a tap 44 px wide').toBeGreaterThanOrEqual(TAP)
  expect(reach.height, 'the "?" takes a tap 44 px tall').toBeGreaterThanOrEqual(TAP)
  expect(reach.width, 'a pointer finds the "?" where it is drawn').toBeLessThanOrEqual(box.width + 1)
  expect(reach.height, 'a pointer finds the "?" where it is drawn').toBeLessThanOrEqual(box.height + 1)

  // The zoom pair (card 136, follow-up): always there, bottom right, + over -, out of the strip.
  await expect(page.locator('[data-starmap-zoom-toggle]')).toHaveCount(0)
  const pair = page.locator('[data-starmap-zoom]')
  expect(await pair.evaluate((el) => Boolean(el.closest('[data-starmap-status]'))), 'the zoom pair is not in the strip').toBe(false)
  if (viewport.width < 560) {
    // Under 560 an onboarding card reaches across its corner: the pair steps aside while the card is up.
    await expect(pair).toBeHidden()
  } else {
    await expect(pair).toBeVisible()
    const pairBox = (await pair.boundingBox())!
    expect(pairBox.x + pairBox.width / 2, 'the zoom pair is on the right').toBeGreaterThan(viewport.width / 2)
    expect(pairBox.y, 'the zoom pair is in the bottom half').toBeGreaterThan(viewport.height / 2)
    const zoomIn = (await page.locator('[data-starmap-zoom-step="in"]').boundingBox())!
    const zoomOut = (await page.locator('[data-starmap-zoom-step="out"]').boundingBox())!
    expect(zoomIn.y + zoomIn.height, '+ stands over -').toBeLessThanOrEqual(zoomOut.y + 0.5)
    for (const [name, selector] of [['zoom in', '[data-starmap-zoom-step="in"]'], ['zoom out', '[data-starmap-zoom-step="out"]']] as const) {
      const span = await hitSpan(page, selector)
      expect(span.width, `${name} takes a tap 44 px wide`).toBeGreaterThanOrEqual(TAP)
      expect(span.height, `${name} takes a tap 44 px tall`).toBeGreaterThanOrEqual(TAP)
    }
  }
  const shown = (await page.locator('[data-starmap-status]').boundingBox())!
  expect(shown.x + shown.width, 'the strip stays on the stage').toBeLessThanOrEqual(viewport.width + 0.5)
  expect(Math.abs(shown.y - strip.y), 'the strip keeps its line').toBeLessThanOrEqual(1)

  const key = page.locator('[data-starmap-key]')
  if (viewport.width < 768) {
    await expect(key, 'no glyph key on a phone').toHaveCount(0)
  } else {
    await expect(key).toBeVisible()
    // 卡 137：六种星态，与画布同形：点亮、学习中、可以学、未解锁、推荐、该复习。
    await expect(key.locator('li')).toHaveCount(6)
    const drawn = (await key.boundingBox())!
    expect(drawn.x + drawn.width, 'the key is on the left').toBeLessThan(viewport.width / 2)
    expect(drawn.y, 'the key is at the bottom').toBeGreaterThan(viewport.height / 2)
  }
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
  // The whole 44 px target is drawn (card 136), the star smaller inside it.
  expect(box.width, 'a 44 px target').toBeCloseTo(TAP, 0)
  expect(box.height, 'a 44 px target').toBeCloseTo(TAP, 0)
  const star = (await help.locator('svg').boundingBox())!
  expect(box.y + 4, 'the tap lands above the star').toBeLessThan(star.y)
  await expect(page.locator('[data-starmap-help-dialog]')).toHaveCount(0)
  await page.mouse.click(box.x + box.width / 2, box.y + 4)
  await expect(page.locator('[data-starmap-help-dialog]')).toBeVisible()
})

for (const language of LANGUAGES) {
  for (const viewport of VIEWPORTS) {
    const size = `${viewport.width} x ${viewport.height}`

    test(`"About you" keeps clear of the map's controls at ${size}, in ${language.locale}`, async ({ page, backend }) => {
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
      await expect(card.getByRole('checkbox')).toHaveCount(4)
      await expectHelpInTheStrip(page, viewport)
      await expectClearOfControls(page, '[data-about-you] section', 'as it opens')
      await expectCentred(page, '[data-about-you] section', viewport.width)

      // The buttons keep a gap under the subjects (#625: "Done" touched the chips).
      const done = card.getByRole('button', { name: language.done, exact: true })
      const fieldset = (await card.locator('fieldset').boundingBox())!
      const buttons = (await done.locator('..').boundingBox())!
      expect(buttons.y - (fieldset.y + fieldset.height), 'the gap over the buttons').toBeGreaterThanOrEqual(12)

      // Taller than the room it has, the card scrolls under the wheel (or a finger),
      // whichever of it and its wrapper holds the overflow.
      const scrollers = [card, card.locator('..')]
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

    test(`the first question keeps clear of the map's controls at ${size}, in ${language.locale}`, async ({ page, backend }) => {
      const world = new StudentWorld(backend)
      world.newcomer = true
      world.primarySubjects = []
      world.locale = language.locale
      world.install()
      fourSubjects(backend)
      await page.setViewportSize(viewport)
      await signInAsStudent(page)

      const card = page.locator('[data-first-question] section')
      await expect(card).toBeVisible()
      await expectHelpInTheStrip(page, viewport)
      await expectClearOfControls(page, '[data-first-question] section', 'as it opens')
      await expectCentred(page, '[data-first-question] section', viewport.width)
      const unsure = card.getByRole('button', { name: language.unsure })
      await expectHitAtCentre(page, unsure, '[data-first-question] section > button:last-child')
      await expectClearOfControls(page, '[data-first-question] section', '"Not sure" in view')
      await expectNoSidewaysScroll(page, viewport.width)
    })
  }

  for (const viewport of NEBULA_VIEWPORTS) {
    const size = `${viewport.width} x ${viewport.height}`

    test(`"About you" starts under the top line however it wraps, in a nebula at ${size}, in ${language.locale}`, async ({ page, backend }) => {
      const world = new StudentWorld(backend)
      world.newcomer = true
      world.grade = ''
      world.primarySubjects = []
      world.locale = language.locale
      world.install()
      fourSubjects(backend)
      await page.setViewportSize(viewport)
      await signInAsStudent(page)
      await expect(page.locator('[data-about-you] section')).toBeVisible()
      await intoNebula(page)

      await expect(page.locator('[data-about-you] section')).toBeVisible()
      await expectTopLineReads(page)
      await expectUnderTheTopLine(page, '[data-about-you] section')
      await expectClearOfControls(page, '[data-about-you] section', 'in a nebula')
    })
    // The first question is asked on the whole map only (`useFirstLanding`):
    // it goes when a nebula is chosen, so it never meets a nebula's top line.
  }
}
