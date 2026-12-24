import type { Page } from '@playwright/test'
import type { MockBackend } from './support/backend'
import { expect, test } from './support/fixtures'
import { guideAlreadySeen } from './support/guide'
import { signInAsStudent } from './support/signIn'
import { StudentWorld } from './support/student'

/**
 * From a star into its chapter and back (`src/features/chapter/flight`), in a
 * real browser with real layout. The page's animation clock is held and moved
 * by hand, so what is seen half way does not depend on how fast the machine is.
 */

const STAR = '/map/math/fractions/reducing'
const CHAPTER = '/chapter/reducing'
const NAME = 'Reducing fractions'

/** Animation frames that run only when stepped, once held. */
const HOLDABLE_CLOCK = `
  const raf = window.requestAnimationFrame.bind(window)
  const caf = window.cancelAnimationFrame.bind(window)
  const now = performance.now.bind(performance)
  let held = false, at = 0, behind = 0, id = 1e9, waiting = new Map()
  const live = new Map()
  performance.now = () => (held ? at : now() - behind)
  window.requestAnimationFrame = (frame) => {
    const own = ++id
    if (held) waiting.set(own, frame)
    else live.set(own, raf((time) => {
      live.delete(own)
      if (held) waiting.set(own, frame)
      else frame(time - behind)
    }))
    return own
  }
  window.cancelAnimationFrame = (own) => {
    waiting.delete(own)
    if (live.has(own)) caf(live.get(own))
    live.delete(own)
  }
  const run = () => {
    const due = [...waiting.values()]
    waiting = new Map()
    for (const frame of due) frame(performance.now())
  }
  window.__hold = () => { at = now() - behind; held = true }
  window.__step = async (ms) => {
    for (let left = ms; left > 0; left -= 10) {
      at += Math.min(10, left)
      run()
      // Whatever a frame set off (React, a query) has its turn before the next.
      await new Promise((done) => setTimeout(done, 0))
    }
  }
  window.__go = () => { behind = now() - at; held = false; run() }
  window.__frames = () => waiting.size
`

const WIDE = { width: 1440, height: 900 }
const PHONE = { width: 390, height: 844 }

async function openTheStar(page: Page, backend: MockBackend, { size = WIDE, reduced = false, prepare }: { size?: typeof WIDE; reduced?: boolean; prepare?: (world: StudentWorld) => void } = {}) {
  const world = new StudentWorld(backend)
  world.secondStar = true
  world.install()
  prepare?.(world)
  await page.addInitScript({ content: `(() => {${HOLDABLE_CLOCK}})()` })
  await page.emulateMedia({ reducedMotion: reduced ? 'reduce' : 'no-preference' })
  await page.setViewportSize(size)
  await guideAlreadySeen(page)
  await signInAsStudent(page)
  await page.goto(STAR)
  await expect(page.locator('[data-star-primary]').first()).toBeVisible()
  await still(page)
  return world
}

/** The map stands still: its star is where it stays. */
const still = async (page: Page) => {
  await expect(page.locator('[data-motion-moving]')).toHaveCount(0)
  await page.waitForTimeout(600)
}
const hold = (page: Page) => page.evaluate('__hold()')
const step = (page: Page, ms: number) => page.evaluate(`__step(${ms})`)
const go = (page: Page) => page.evaluate('__go()')
const primary = (page: Page) => page.locator('[data-star-primary]').first()
const back = (page: Page) => page.locator('[data-chapter-back]')
const flying = (page: Page) => page.locator('[data-flight-star]')

/** Where the star that flies is drawn, in the window. */
async function starAt(page: Page) {
  const style = (await flying(page).getAttribute('style')) ?? ''
  const [, x, y] = /translate\(([-\d.]+)px(?:, ([-\d.]+)px)?/.exec(style)!
  const [, left, top] = /transform-origin: ([\d.]+)px ([\d.]+)px/.exec(style)!
  return { x: Number(x) + Number(left), y: Number(y ?? 0) + Number(top) }
}
async function middle(page: Page, selector: string) {
  const box = (await page.locator(selector).boundingBox())!
  return { x: box.x + box.width / 2, y: box.y + box.height / 2 }
}
const apart = (a: { x: number; y: number }, b: { x: number; y: number }) => Math.hypot(a.x - b.x, a.y - b.y)

/** Nothing of it is left: no layers, no copies, and not one inline style on the pages. */
async function expectNothingLeft(page: Page) {
  await expect(page.locator('[data-motion-passage]:not([hidden])')).toHaveCount(0)
  await expect(page.locator('[data-motion-passage] > *')).toHaveCount(0)
  const left = await page.evaluate(`
    ['[data-app-shell]', 'main', '.chapter-page', '[data-top-bar]', '.chapter-head *', '.flight-slot', '.flight-card', '.flight-leg']
      .flatMap((selector) => [...document.querySelectorAll(selector)])
      .filter((element) => /opacity|transform|background: none|z-index/.test(element.getAttribute('style') ?? ''))
      .map((element) => element.tagName + '.' + element.className + ' ' + element.getAttribute('style'))
  `)
  expect(left).toEqual([])
}
/** Until it is over, in its own time. */
const over = (page: Page) => expect(page.locator('[data-motion-passage]:not([hidden])')).toHaveCount(0)

/** The star stands where the page has its own when the flight hands over to it. */
async function flyIn(page: Page, home: string) {
  await expect(page.locator('[data-chapter-state="ready"]')).toBeAttached()
  let last = await starAt(page)
  for (let i = 0; i < 200 && (await flying(page).count()) > 0; i += 1) {
    last = await starAt(page)
    await step(page, 10)
  }
  expect(apart(last, await middle(page, home))).toBeLessThan(6)
}

for (const [name, size, home] of [
  ['wide: to the end of the route', WIDE, '[data-flight-destination] .flight-star'],
  ['on a phone: into the heading', PHONE, '[data-chapter-star]'],
] as const) {
  test(`into the chapter, ${name}, and back to the open card`, async ({ page, backend }) => {
    await openTheStar(page, backend, { size })
    await hold(page)
    await primary(page).click()
    // There at once, before a single frame: the address, and the star drawn where it was.
    await expect(page).toHaveURL(CHAPTER)
    await expect(flying(page)).toHaveCount(1)
    const from = await starAt(page)
    await flyIn(page, home)
    await expect(page.getByRole('heading', { level: 1, name: NAME })).toBeVisible()
    await expectNothingLeft(page)
    await expect.poll(() => page.evaluate<number>('__frames()')).toBe(0)

    await back(page).click()
    await expect(page).toHaveURL(STAR)
    await step(page, 60)
    await expect(flying(page)).toHaveCount(1)
    let last = await starAt(page)
    expect(apart(last, from)).toBeGreaterThan(20)
    await expect(async () => {
      for (let i = 0; i < 40 && (await flying(page).count()) > 0; i += 1) {
        last = await starAt(page)
        await step(page, 10)
      }
      expect(await flying(page).count()).toBe(0)
    }).toPass()
    expect(apart(last, from)).toBeLessThan(6)
    await expect(primary(page)).toBeVisible()
    await expectNothingLeft(page)
    await go(page)
  })
}

test('turned round half way it goes back from where it is, and forward again', async ({ page, backend }) => {
  await openTheStar(page, backend)
  await hold(page)
  await primary(page).click()
  await expect(page.locator('[data-chapter-state="ready"]')).toBeAttached()
  await step(page, 200)
  const caught = await starAt(page)

  // The browser's own back button, this time.
  await page.goBack()
  await expect(page).toHaveURL(STAR)
  expect(apart(await starAt(page), caught)).toBeLessThan(1)
  await step(page, 120)
  const returning = await starAt(page)
  expect(apart(returning, caught)).toBeGreaterThan(1)

  await expect(primary(page)).toBeAttached()
  await primary(page).click()
  await expect(page).toHaveURL(CHAPTER)
  expect(apart(await starAt(page), returning)).toBeLessThan(1)
  await flyIn(page, '[data-flight-destination] .flight-star')
  await expectNothingLeft(page)
  await go(page)
})

test('clicked again and again it ends where the last click leads, and leaves nothing', async ({ page, backend }) => {
  await openTheStar(page, backend)
  for (let i = 0; i < 4; i += 1) {
    await primary(page).click()
    await expect(page).toHaveURL(CHAPTER)
    await back(page).click()
    await expect(page).toHaveURL(STAR)
  }
  await over(page)
  await expect(page.locator('[data-starmap-stage]')).toHaveCount(1)
  await expect(primary(page)).toBeVisible()
  await expectNothingLeft(page)
})

test('the chapter can be used while it is still on its way, and has the keyboard', async ({ page, backend }) => {
  await openTheStar(page, backend)
  await hold(page)
  await primary(page).focus()
  await page.keyboard.press('Enter')
  await expect(page).toHaveURL(CHAPTER)
  await expect(page.locator('[data-chapter-state="ready"]')).toBeAttached()
  await step(page, 350)
  await expect(flying(page)).toHaveCount(1)
  // Focus as on any page change, not in the copy of the page that is going.
  expect(await page.evaluate("Boolean(document.activeElement?.closest('[data-motion-passage]'))")).toBe(false)
  await back(page).focus()
  await expect(back(page)).toBeFocused()

  await page.locator('[data-flight-actions] a[href*="reducing-2"]').first().click()
  await expect(page).toHaveURL(`${CHAPTER}/reducing-2`)
  // The lesson is another page: nothing of the flight stands over it.
  await expectNothingLeft(page)
  await go(page)
})

test('a chapter that takes its time: the star waits near, and then it all comes', async ({ page, backend }) => {
  let answer = () => {}
  const until = new Promise<void>((done) => (answer = done))
  await openTheStar(page, backend, { prepare: () => backend.holdUntil('GET', '/practice/curriculum/catalog', () => until) })
  await hold(page)
  await primary(page).click()
  await expect(page).toHaveURL(CHAPTER)
  await step(page, 1500)
  await expect(page.locator('[data-chapter-state="loading"]')).toBeAttached()
  await expect(flying(page)).toHaveCount(1)
  const waits = await starAt(page)
  await step(page, 300)
  expect(apart(await starAt(page), waits)).toBe(0)
  answer()
  await flyIn(page, '[data-flight-destination] .flight-star')
  await expectNothingLeft(page)
  await go(page)
})

test('a chapter that cannot be read shows that it cannot', async ({ page, backend }) => {
  await openTheStar(page, backend, { prepare: () => backend.on('GET', '/practice/curriculum/catalog', () => ({ status: 503, body: { detail: { code: 'unavailable', message: 'Down.', correlationId: 'e2e-correlation' } } })) })
  await primary(page).click()
  await expect(page).toHaveURL(CHAPTER)
  await expect(page.locator('[data-chapter-state="error"]')).toBeVisible({ timeout: 30_000 })
  await expect(page.getByRole('alert')).toBeVisible()
  await over(page)
  await expectNothingLeft(page)
})

test('reduced motion: out and in, nothing moves', async ({ page, backend }) => {
  await openTheStar(page, backend, { reduced: true })
  await hold(page)
  await primary(page).click()
  await expect(page.locator('[data-chapter-state="ready"]')).toBeAttached()
  const from = await starAt(page)
  await step(page, 60)
  expect(await starAt(page)).toEqual(from)
  expect(Number(/opacity: ([\d.]+)/.exec((await flying(page).getAttribute('style'))!)![1])).toBeLessThan(0.8)
  await step(page, 400)
  await expect(flying(page)).toHaveCount(0)
  await expectNothingLeft(page)
  await go(page)
})

test('opened from its address or read again, the chapter is just there', async ({ page, backend }) => {
  await openTheStar(page, backend)
  await primary(page).click()
  await over(page)
  await page.evaluate("sessionStorage.setItem('seen', '')")
  // Whether anything was ever put on the stage after the reload.
  await page.addInitScript({
    content: `new MutationObserver(() => {
      if (document.querySelector('[data-flight-star]')) sessionStorage.setItem('seen', 'flight')
    }).observe(document, { subtree: true, childList: true })`,
  })
  await page.reload()
  await expect(page.getByRole('heading', { level: 1, name: NAME })).toBeVisible()
  expect(await page.evaluate("sessionStorage.getItem('seen')")).toBe('')
  // It still knows the card it came from, with no flight to it.
  await back(page).click()
  await expect(page).toHaveURL(STAR)
  await expect(primary(page)).toBeVisible()
  await page.goto(CHAPTER)
  await expect(page.getByRole('heading', { level: 1, name: NAME })).toBeVisible()
  await expect(back(page)).toHaveAttribute('href', '/map/math/fractions')
  expect(await page.evaluate("sessionStorage.getItem('seen')")).toBe('')
})

test('another window size on the way: the page is there at once', async ({ page, backend }) => {
  await openTheStar(page, backend)
  await hold(page)
  await primary(page).click()
  await expect(page.locator('[data-chapter-state="ready"]')).toBeAttached()
  await step(page, 150)
  await expect(flying(page)).toHaveCount(1)
  await page.setViewportSize({ width: 1100, height: 800 })
  await over(page)
  await expectNothingLeft(page)
  await go(page)
})

test('lit in the chapter: back to the constellation, the card closed, where the lighting plays once the star is there', async ({ page, backend }) => {
  await openTheStar(page, backend)
  await primary(page).click()
  await over(page)
  await page.locator('[data-flight-actions] a[href*="reducing-2"]').first().click()
  await page.getByRole('radio', { name: 'B' }).locator('xpath=ancestor::label').click()
  await page.getByRole('button', { name: 'Check answer' }).click()
  await page.getByRole('button', { name: 'Finish lesson' }).click()
  await page.locator(`a[href="${CHAPTER}"]`).last().click()
  await expect(page.locator('[data-star-lit]').first()).toBeAttached()
  await expect(back(page)).toHaveAttribute('href', '/map/math/fractions')

  await hold(page)
  await back(page).click()
  await expect(page).toHaveURL('/map/math/fractions')
  await expect(flying(page)).toHaveCount(1)
  await step(page, 100)
  // Nothing is celebrated under it.
  expect(backend.callsTo('POST', '/practice/knowledge-map/acknowledged-lit')).toHaveLength(0)
  await go(page)
  await over(page)
  await expect(page.locator('[data-star-primary]')).toHaveCount(0)
  await expect.poll(() => backend.callsTo('POST', '/practice/knowledge-map/acknowledged-lit').length).toBe(1)
  await expectNothingLeft(page)
})

test('an open card reads its chapter ahead, once', async ({ page, backend }) => {
  await openTheStar(page, backend)
  await expect.poll(() => backend.callsTo('GET', '/practice/{subject_id}/{topic_id}/roadmap').length).toBe(1)
  await primary(page).click()
  await expect(page.getByRole('heading', { level: 1, name: NAME })).toBeVisible()
  await over(page)
  expect(backend.callsTo('GET', '/practice/curriculum/catalog')).toHaveLength(1)
  expect(backend.callsTo('GET', '/practice/{subject_id}/{topic_id}/roadmap')).toHaveLength(1)
})

test('a long German name wraps in the phone’s heading, beside the star', async ({ page, backend }) => {
  await openTheStar(page, backend, {
    size: { width: 320, height: 700 },
    prepare: (world) => {
      world.locale = 'de'
      const long = 'Oberflächeninhalt und Volumen zusammengesetzter Rotationskörper'
      backend.on('GET', '/practice/curriculum/catalog', () => ({
        status: 200,
        body: {
          subjects: [], topics: [],
          units: [{ id: 'reducing', subjectId: 'math', gradeLevel: '8', topicId: 'fractions', title: long, description: '', rolloutState: 'active', order: 0 }],
          lessons: [], rolloutSubjects: ['math'], includePreview: false, source: 'e2e',
        },
      }))
    },
  })
  await page.goto(CHAPTER)
  const heading = page.getByRole('heading', { level: 1 })
  await expect(heading).toBeVisible()
  const [words, star, disc] = [await heading.boundingBox(), await page.locator('[data-chapter-star]').boundingBox(), await page.locator('.flight-slot').first().boundingBox()]
  expect(words!.x).toBeGreaterThanOrEqual(star!.x + star!.width)
  expect(words!.x + words!.width).toBeLessThanOrEqual(320)
  expect(Math.abs(star!.x + star!.width / 2 - (disc!.x + disc!.width / 2))).toBeLessThanOrEqual(1)
  expect(await page.evaluate<number>('document.documentElement.scrollWidth')).toBeLessThanOrEqual(320)
})
