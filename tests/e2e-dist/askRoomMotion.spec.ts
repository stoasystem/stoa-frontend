import type { Page } from '@playwright/test'
import { expect, test } from './support/fixtures'
import { ASK, openTalk, talkOnTheMap, TALK } from './support/askRoom'
import { boxOf, letGo, step } from './support/bubbles'
import { HOLDABLE_CLOCK } from './support/clock'
import type { StudentWorld } from './support/student'

/**
 * Ask over the map, over the whole window and beside the map is one surface that goes from place to place, on the page's
 * own clock held still, so every step is a known number of ms. Places and sizes only, never pixels: the map breathes.
 */

type Box = { left: number; top: number; width: number; height: number }
const RISEN = { left: 320, top: 80, width: 640, height: 698 }
const WHOLE = { left: 0, top: 0, width: 1280, height: 800 }
const BESIDE = { left: 860, top: 56, width: 420, height: 744 }

const FULL = `${ASK} [data-ask-full-screen-toggle]`
const FOLLOW = `${ASK} [data-ask-target] a`
const RAISE = `${ASK} button[aria-label="Show bigger"]`
const CLOSE = `${ASK} button[aria-label="Close"]`
const PAGE = '[data-ask-page]:not([data-motion-copy])'

/** What is followed frame by frame, each by its own box. */
const PARTS = [ASK, `${ASK} [data-motion-live="header"]`, `${ASK} [data-motion-live="composer"]`]
const boxes = (page: Page) => Promise.all(PARTS.map((part) => boxOf(page, part)))
/** The largest difference of any edge. */
const off = (a: Box, b: Box) => Math.max(...[a.left - b.left, a.top - b.top, a.left + a.width - b.left - b.width, a.top + a.height - b.top - b.height].map(Math.abs))
const press = (page: Page, selector: string) => page.evaluate((at) => document.querySelector<HTMLElement>(at)!.click(), selector)

/** Nothing of the way is left: no copy, and none of what it paints. */
const leftovers = (page: Page) =>
  page.evaluate((ask) => {
    const names = ['transform', 'translate', 'clip-path', 'mask-image', 'will-change', 'opacity', 'overflow', 'outline']
    const all = Array.from(document.querySelectorAll<HTMLElement>(`${ask}, ${ask} [data-motion-inner], ${ask} [data-motion-live], ${ask} [data-motion-fade], [data-ask-page], [data-ask-page] canvas, [data-top-bar-dim], [data-ask-backdrop]`))
    return [
      ...all.flatMap((element) => names.filter((name) => element.style.getPropertyValue(name)).map((name) => `${element.tagName} ${name}`)),
      ...Array.from(document.querySelectorAll('[data-motion-copy], [data-motion-placing], [data-motion-moving]'), (element) => element.outerHTML.slice(0, 80)),
    ]
  }, ASK)

/** Lets it go to its end in steps of 10 ms; none is longer than a spring this quick makes. */
async function follow(page: Page, to: Box) {
  let last = await boxes(page)
  const whole = Math.max(off(last[0], to), 60)
  const longest = [0, 0, 0]
  for (let at = 0; at < 900; at += 10) {
    await step(page, 10)
    const now = await boxes(page)
    now.forEach((box, index) => (longest[index] = Math.max(longest[index], off(box, last[index]))))
    last = now
  }
  longest.forEach((one, index) => expect(one, `the longest step of ${PARTS[index]}`).toBeLessThan(whole * 0.12))
  expect(off(last[0], to), 'where it ends').toBeLessThan(1)
  expect(await leftovers(page)).toEqual([])
}

let world: StudentWorld

test.beforeEach(async ({ page, backend }, { title }) => {
  await page.addInitScript({ content: HOLDABLE_CLOCK })
  await page.emulateMedia({ reducedMotion: title.includes('reduced') ? 'reduce' : 'no-preference' })
  world = await talkOnTheMap(page, backend)
  await openTalk(page)
  await expect.poll(() => leftovers(page)).toEqual([])
  await page.evaluate('__hold()')
})

test('full screen, and back: from where it was, header and composer with it, and no jump at either end', async ({ page }) => {
  for (const [from, to] of [[RISEN, WHOLE], [WHOLE, RISEN]]) {
    const before = await boxes(page)
    expect(off(before[0], from)).toBeLessThan(1)
    await press(page, FULL)
    ;(await boxes(page)).forEach((box, index) => expect(off(box, before[index]), PARTS[index]).toBeLessThan(1.5))
    await follow(page, to)
  }
  await letGo(page)
})

test('full screen turned round midway, and closed midway: on from where it is', async ({ page }) => {
  await press(page, FULL)
  await step(page, 90)
  const midway = await boxes(page)
  expect(midway[0].width).toBeGreaterThan(700)
  expect(midway[0].width).toBeLessThan(1200)
  await press(page, FULL)
  ;(await boxes(page)).forEach((box, index) => expect(off(box, midway[index]), PARTS[index]).toBeLessThan(1.5))
  // It has its speed still: a little further before it comes back.
  await step(page, 8)
  expect((await boxOf(page, ASK)).width).toBeGreaterThanOrEqual(midway[0].width - 1)
  await follow(page, RISEN)

  await press(page, FULL)
  await step(page, 90)
  const { top, width } = await boxOf(page, ASK)
  await page.keyboard.press('Escape')
  await step(page, 8)
  const after = await boxOf(page, ASK)
  expect(Math.abs(after.width - width)).toBeLessThan(80)
  expect(Math.abs(after.top - top)).toBeLessThan(10)
  await step(page, 900)
  await expect(page.locator(ASK)).toHaveCount(0)
  await letGo(page)
  await expect(page.locator('[data-ask-docked] [data-composer-field]')).toBeFocused()
  await expect(page.locator('[data-ask-docked] [data-composer-field]')).toHaveValue('And then')
  expect(await leftovers(page)).toEqual([])
})

test('beside the map and raised again: one surface, the map laid out anew once each way, the thread still at its end', async ({ page }) => {
  await page.evaluate(() => {
    const canvas = document.querySelector<HTMLCanvasElement>('[data-ask-page] canvas')!
    const widths: number[] = []
    Object.assign(window, { widths })
    new ResizeObserver(() => widths.push(canvas.clientWidth)).observe(canvas)
  })
  const widths = () => page.evaluate(() => (window as unknown as { widths: number[] }).widths)
  // The width it starts from comes with the browser's next frame: pressed before that, it would never be told.
  await expect.poll(widths).toEqual([1280])
  const atEnd = () => page.locator(`${ASK} [role="log"]`).evaluate((log) => log.scrollHeight - log.clientHeight - log.scrollTop)
  for (const [button, to, right] of [[FOLLOW, BESIDE, '420px'], [RAISE, RISEN, '0px']] as const) {
    const before = await boxes(page)
    await press(page, button)
    ;(await boxes(page)).forEach((box, index) => expect(off(box, before[index]), PARTS[index]).toBeLessThan(1.5))
    expect(await page.locator(PAGE).evaluate((element) => element.style.right)).toBe(right)
    await follow(page, to)
    expect(await atEnd()).toBeLessThan(2)
  }
  await letGo(page)
  await expect(page.locator(`${ASK} [data-composer-field]`)).toHaveValue('And then')
  expect(await widths()).toEqual([1280, 860, 1280])
})

test('read further up, the thread stays at the message that was being read', async ({ page }) => {
  const log = page.locator(`${ASK} [role="log"]`)
  // The scroll event comes with the browser's next frame, not with a step: pressed before that, the thread still counts as at its end.
  await log.evaluate(
    (element) =>
      new Promise<void>((done) => {
        element.addEventListener('scroll', () => setTimeout(done), { once: true })
        element.scrollTop = 150
      }),
  )
  await step(page, 50)
  const reading = () =>
    log.evaluate((element) => {
      const { top } = element.getBoundingClientRect()
      const entry = Array.from(element.querySelectorAll('[data-message-role]')).find((one) => one.getBoundingClientRect().bottom > top)!
      return { text: entry.textContent!.slice(0, 20), from: Math.round(entry.getBoundingClientRect().top - top) }
    })
  const before = await reading()
  for (const button of [FULL, FULL, FOLLOW, RAISE]) {
    await press(page, button)
    await step(page, 1000)
    const now = await reading()
    expect(now.text).toBe(before.text)
    expect(Math.abs(now.from - before.from)).toBeLessThan(3)
  }
  await letGo(page)
})

test('closed from beside the map: gone at once, a copy goes to the docked composer, the map has its room back', async ({ page }) => {
  await press(page, FOLLOW)
  await step(page, 1000)
  await press(page, CLOSE)
  await expect(page.locator(ASK)).toHaveCount(0)
  const copy = '[data-ask-surface][data-motion-copy]'
  expect(off(await boxOf(page, copy), BESIDE)).toBeLessThan(2)
  // The star's card is where it was, and seen once.
  const card = () => page.locator(`${PAGE} [data-star-card]`).evaluate((element) => element.getBoundingClientRect().left)
  let last = await card()
  expect(Math.abs(last - 476)).toBeLessThan(3)
  for (let at = 0; at < 600; at += 10) {
    await step(page, 10)
    const now = await card()
    expect(now - last).toBeGreaterThan(-1)
    expect(now - last).toBeLessThan(65)
    last = now
  }
  expect(Math.abs(last - 896)).toBeLessThan(1)
  await step(page, 600)
  expect(await leftovers(page)).toEqual([])
  await letGo(page)
})

test('pressed again and again, another window size and another page leave nothing behind', async ({ page }) => {
  for (const ms of [30, 70, 20, 110, 50]) {
    await press(page, FULL)
    await step(page, ms)
  }
  await press(page, FOLLOW)
  await step(page, 60)
  await press(page, RAISE)
  await step(page, 40)
  await page.setViewportSize({ width: 1200, height: 760 })
  await letGo(page)
  await expect.poll(() => leftovers(page)).toEqual([])
  await expect.poll(() => boxOf(page, ASK).then(({ width }) => width)).toBe(640)
  await press(page, FULL)
  await page.goBack().catch(() => {})
  await expect.poll(() => page.locator('[data-motion-copy], [data-motion-placing]').count()).toBe(0)
})

test('reduced motion: there at once, with nothing on its way', async ({ page }) => {
  await press(page, FULL)
  expect(off(await boxOf(page, ASK), WHOLE)).toBeLessThan(1)
  await step(page, 200)
  expect(await leftovers(page)).toEqual([])
  await press(page, FULL)
  await step(page, 200)
  await press(page, FOLLOW)
  // Somewhere else: it comes up there, it does not go there.
  expect(off(await boxOf(page, ASK), BESIDE)).toBeLessThan(1)
  await expect(page.locator('[data-ask-surface][data-motion-copy], [data-ask-page][data-motion-copy]')).toHaveCount(0)
  await step(page, 300)
  expect(await leftovers(page)).toEqual([])
  await letGo(page)
})

test('a star followed at /ask leads to the map with Ask beside it, on from where it was', async ({ page }) => {
  await letGo(page)
  await page.goto(`/ask/${TALK}`)
  await expect(page.locator(`${ASK}:not([data-motion-moving])`)).toBeVisible()
  await expect(page.locator(FOLLOW)).toBeVisible()
  const before = await boxOf(page, ASK)
  await page.evaluate((ask) => {
    const seen: number[] = []
    Object.assign(window, { seen })
    const look = () => {
      const element = document.querySelector(ask)
      if (location.pathname.startsWith('/map') && element) seen.push(element.getBoundingClientRect().left)
      if (seen.length < 40) requestAnimationFrame(look)
    }
    look()
  }, ASK)
  await press(page, FOLLOW)
  await expect.poll(() => boxOf(page, ASK).then(({ left }) => left)).toBe(BESIDE.left)
  const [first] = await page.evaluate(() => (window as unknown as { seen: number[] }).seen)
  expect(first).toBeLessThan(before.left + 300)
  await expect.poll(() => leftovers(page)).toEqual([])
})

type Drawn = { star: { x: number; y: number }; name: { x: number; y: number }; alpha: number }
/** The chosen star and its name as each drawing of the map shows them, in px of the screen, with how much of that drawing is seen. */
const drawn = (page: Page) =>
  page.evaluate<Drawn[]>(() =>
    Array.from(document.querySelectorAll<HTMLCanvasElement>('[data-ask-page] canvas')).flatMap((canvas) => {
      const box = canvas.getBoundingClientRect()
      if (!(canvas.width > 300) || !(box.width > 0)) return []
      const k = canvas.width / box.width
      const height = Math.round(canvas.height * 0.7)
      const { data } = canvas.getContext('2d')!.getImageData(0, 0, canvas.width, height)
      const middle = (is: (r: number, g: number, b: number) => boolean, within?: { x: number; y: number }) => {
        let [n, x, y] = [0, 0, 0]
        for (let i = 0; i < data.length; i += 4) {
          if (data[i + 3] < 200 || !is(data[i], data[i + 1], data[i + 2])) continue
          const [px, py] = [(i / 4) % canvas.width, Math.floor(i / 4 / canvas.width)]
          if (within && (Math.abs(px / k - within.x) > 90 || py / k < within.y + 35 || py / k > within.y + 90)) continue
          n += 1
          x += px / k
          y += py / k
        }
        return n > 20 ? { x: x / n, y: y / n } : null
      }
      const star = middle((r, g, b) => r > 180 && g > 140 && b < 140)
      const name = star && middle((r, g, b) => Math.min(r, g, b) > 170, star)
      if (!star || !name) return []
      let alpha = 1
      for (let at: Element | null = canvas; at; at = at.parentElement) alpha *= Number(getComputedStyle(at).opacity)
      // The picture lies under the page: seen as far as that lets it through.
      const live = document.querySelector('[data-ask-page]:not([data-motion-copy])')!
      if (canvas.closest('[data-motion-copy]')) alpha *= 1 - Number(getComputedStyle(live).opacity)
      const onScreen = (at: { x: number; y: number }) => ({ x: box.left + at.x, y: box.top + at.y })
      return [{ star: onScreen(star), name: onScreen(name), alpha }]
    }),
  )

test('the star and its name are never seen in two places, in, out and closed', async ({ page }) => {
  test.setTimeout(120_000)
  let both = 0
  for (const button of [FOLLOW, RAISE, FOLLOW, CLOSE]) {
    await press(page, button)
    for (let at = 0; at < 500; at += 20) {
      await step(page, 20)
      const seen = (await drawn(page)).filter(({ alpha }) => alpha > 0.05)
      if (seen.length < 2) continue
      both += 1
      const [one, other] = seen
      for (const part of ['star', 'name'] as const) {
        const apart = Math.hypot(one[part].x - other[part].x, one[part].y - other[part].y)
        expect(apart, `${part}, ${at + 20} ms after ${button}`).toBeLessThan(2.5)
      }
    }
    await step(page, 600)
    await letGo(page)
    await page.waitForTimeout(300)
    await page.evaluate('__hold()')
  }
  // It was looked at while both were there.
  expect(both).toBeGreaterThan(12)
  await letGo(page)
})

test('closed from beside the map there is one composer all the way, and the docked one is written in at once', async ({ page }) => {
  await press(page, FOLLOW)
  await step(page, 1000)
  const beside = await boxOf(page, `${ASK} [data-composer]`)
  await page.locator(CLOSE).focus()
  await press(page, CLOSE)
  const LEAVING = '[data-ask-surface][data-motion-copy] [data-composer]'
  const DOCKED = '[data-ask-docked] [data-composer]'
  await expect(page.locator(`${DOCKED} [data-composer-field]`)).toBeFocused()
  /** Each composer that can be seen: its box, and how much of it there is. */
  const composers = () =>
    page.evaluate(
      (each) =>
        each.flatMap((selector) => {
          const element = document.querySelector(selector)
          if (!element) return []
          let alpha = 1
          for (let at: Element | null = element; at; at = at.parentElement) alpha *= Number(getComputedStyle(at).opacity)
          const { left, top, width, height } = element.getBoundingClientRect()
          return alpha > 0.05 ? [{ left, top, width, height }] : []
        }),
      [LEAVING, DOCKED],
    )
  let last: Box = beside
  for (let at = 0; at < 600; at += 10) {
    const seen = await composers()
    expect(seen.length, `${at} ms`).toBeGreaterThan(0)
    // Two only where one lies on the other.
    if (seen.length > 1) expect(off(seen[0], seen[1]), `${at} ms`).toBeLessThan(6)
    expect(off(seen[0], last), `${at} ms`).toBeLessThan(95)
    last = seen[0]
    await step(page, 10)
  }
  expect(off(last, await boxOf(page, DOCKED))).toBeLessThan(1)
  await expect(page.locator(`${DOCKED} [data-composer-field]`)).toHaveValue('And then')
  expect(await leftovers(page)).toEqual([])

  // Written in before the other has come to it: that is Ask again, with every letter.
  await page.keyboard.type('!')
  await step(page, 1000)
  await press(page, FOLLOW)
  await step(page, 1000)
  await page.locator(CLOSE).focus()
  await press(page, CLOSE)
  await step(page, 50)
  await page.keyboard.type('?')
  await step(page, 1000)
  await letGo(page)
  await expect(page.locator(`${ASK} [data-composer-field]`)).toBeFocused()
  await expect(page.locator(`${ASK} [data-composer-field]`)).toHaveValue('And then!?')
  expect(await leftovers(page)).toEqual([])
})

test('an answer on its way arrives during a move, once, in the same thread', async ({ page }) => {
  world.autoFinishAfterReads = null
  await letGo(page)
  await page.locator(`${ASK} [data-composer-field]`).press('Enter')
  await expect(page.locator(`${ASK} [role="log"]`)).toContainText('Thinking…')
  await page.locator(`${ASK} [role="log"]`).evaluate((log) => Object.assign(window, { log }))
  await page.locator(`${ASK} [data-composer-field]`).fill('A draft')
  await page.evaluate('__hold()')
  await press(page, FULL)
  await step(page, 60)
  world.autoFinishAfterReads = 1
  // What is live in the thread, not the picture of how it was.
  const answer = page.locator(`${ASK} [data-message-role]:not([data-motion-copy] *)`).filter({ hasText: 'Here is ho' })
  await expect(answer).toHaveCount(1)
  await step(page, 40)
  await press(page, FULL)
  await step(page, 1000)
  await letGo(page)
  await expect(answer).toHaveCount(1)
  expect(await page.locator(`${ASK} [role="log"]`).evaluate((log) => log === (window as unknown as { log: Element }).log)).toBe(true)
  await expect(page.locator(`${ASK} [data-composer-field]`)).toHaveValue('A draft')
  await expect.poll(() => page.locator(`${ASK} [role="log"]`).evaluate((log) => log.scrollHeight - log.clientHeight - log.scrollTop)).toBeLessThan(2)
  expect(await leftovers(page)).toEqual([])
})

test('on a phone a way to /ask inside the app brings it up from the lower edge', async ({ page, backend }) => {
  const event = { eventId: 'n-1', recipientRole: 'student', eventType: 'teacher_reply', targetType: 'conversation', targetId: TALK, title: 'Your teacher replied', summary: 'Have a look.', status: 'created', createdAt: '2026-09-29T07:20:00Z', metadata: {} }
  backend.on('GET', '/notifications', () => ({ status: 200, body: { items: [event], count: 1 } }))
  backend.on('POST', '/notifications/{event_id}/read', () => ({ status: 200, body: { ...event, status: 'read' } }))
  await letGo(page)
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto('/map/math')
  await page.locator(CLOSE).click()
  await expect(page.locator('[data-ask-docked]')).toBeVisible()
  await page.getByRole('button', { name: /^Notifications/ }).first().click()
  await expect(page.locator('[data-notification-panel]:not([data-motion-moving])')).toBeVisible()
  await page.evaluate('__hold()')
  await press(page, '[data-notification-target]')
  await expect(page.locator(ASK)).toBeAttached()
  const shown = () => page.locator(ASK).evaluate((element) => {
    const top = Number(/inset\((-?[\d.]+)px/.exec(getComputedStyle(element).clipPath)?.[1] ?? 0)
    return element.getBoundingClientRect().top + top
  })
  const from = await shown()
  expect(from).toBeGreaterThan(700)
  let last = from
  for (let at = 0; at < 900; at += 20) {
    await step(page, 20)
    const now = await shown()
    expect(now).toBeLessThan(last + 1)
    expect(last - now).toBeLessThan(200)
    last = now
  }
  // Full screen there is up to the bar.
  expect(Math.abs(last - (await boxOf(page, ASK)).top)).toBeLessThan(1)
  expect(last).toBeLessThan(60)
  await letGo(page)
  expect(await leftovers(page)).toEqual([])
})
