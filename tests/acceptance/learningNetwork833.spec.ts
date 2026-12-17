import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { expect, test, type Page, type TestInfo } from '@playwright/test'

// Acceptance of the learning network (#833), run by `playwright.network833.config.ts`
// against the design preview with the fixture network. See that file for how to run it.
//
// What a browser here can and cannot stand in for:
// - WebKit is Playwright's WebKit build on Windows, not Safari on iOS.
// - Touch: Chromium gets real touch input through CDP (`Input.dispatchTouchEvent`); WebKit
//   cannot be given multi-touch, so its drag and pinch are pointer events dispatched in the
//   page, which reach the same handlers but not the browser's own gesture handling.
// - No screen reader runs: the accessibility tree and an axe scan are what is checked.

const NETWORK = '/src/dev/preview.html?path=%2Fmap%2Fmath%3Fnetwork%3D1&networkData=1'
const SHOTS = process.env.STOA_833_SHOTS

type Problems = string[]

function watchProblems(page: Page): Problems {
  const problems: Problems = []
  page.on('console', (message) => {
    if (message.type() === 'error') problems.push(`console: ${message.text()}`)
  })
  page.on('pageerror', (error) => problems.push(`pageerror: ${error.message}`))
  return problems
}

async function shot(page: Page, info: TestInfo, name: string) {
  if (!SHOTS) return
  mkdirSync(SHOTS, { recursive: true })
  await page.screenshot({ path: join(SHOTS, `${info.project.name}-${name}.png`) })
}

async function openNetwork(page: Page) {
  await page.goto(NETWORK)
  await expect(page.locator('[data-learning-network-frame]')).toBeVisible()
  await expect(page.locator('[data-band="view"] [data-zone]').first()).toBeAttached()
}

/** Where two view-band zones are on screen: the first tells the pan, their distance the zoom. */
async function cameraProbe(page: Page) {
  return page.evaluate(() => {
    const zones = [...document.querySelectorAll('[data-band="view"] [data-zone]')].slice(0, 6)
    const centers = zones.map((zone) => {
      const rect = zone.getBoundingClientRect()
      return { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 }
    })
    const [a, b] = [centers[0], centers.find((c) => Math.hypot(c.x - centers[0].x, c.y - centers[0].y) > 1) ?? centers[0]]
    return { x: a.x, y: a.y, spread: Math.hypot(a.x - b.x, a.y - b.y) }
  })
}

/** Nothing runs off the screen sideways; the frame and the zoom buttons are on screen and on top. */
async function layoutBreaks(page: Page) {
  return page.evaluate(() => {
    const breaks: string[] = []
    const { innerWidth: w, innerHeight: h } = window
    if (document.documentElement.scrollWidth > w + 1) breaks.push(`page scrolls sideways: ${document.documentElement.scrollWidth} > ${w}`)
    const frame = document.querySelector('[data-learning-network-frame]')!.getBoundingClientRect()
    if (frame.width < 200 || frame.height < 200) breaks.push(`frame too small: ${frame.width}x${frame.height}`)
    for (const button of document.querySelectorAll<HTMLElement>('[data-learning-network-zoom] button')) {
      const r = button.getBoundingClientRect()
      const cx = r.left + r.width / 2
      const cy = r.top + r.height / 2
      if (r.right > w || r.bottom > h || r.left < 0 || r.top < 0) breaks.push(`zoom button off screen: ${button.getAttribute('aria-label')}`)
      else if (!button.contains(document.elementFromPoint(cx, cy))) breaks.push(`zoom button covered: ${button.getAttribute('aria-label')} by ${document.elementFromPoint(cx, cy)?.outerHTML.slice(0, 80)}`)
      if (r.width < 40 || r.height < 40) breaks.push(`zoom button under 40px: ${r.width}x${r.height}`)
    }
    return breaks
  })
}

/** A gesture as pointer events dispatched in the page: the WebKit stand-in for touch. */
async function syntheticGesture(page: Page, tracks: { x: number; y: number }[][]) {
  await page.evaluate(async (fingers) => {
    const frame = document.querySelector<HTMLElement>('[data-learning-network-frame]')!
    // A made-up pointer cannot be captured; capture is not what is tested here.
    const capture = Element.prototype.setPointerCapture
    Element.prototype.setPointerCapture = function () {}
    const fire = (type: string, id: number, p: { x: number; y: number }) =>
      frame.dispatchEvent(new PointerEvent(type, { pointerId: id, pointerType: 'touch', isPrimary: id === 1, clientX: p.x, clientY: p.y, bubbles: true, cancelable: true }))
    fingers.forEach((track, i) => fire('pointerdown', i + 1, track[0]))
    const steps = fingers[0].length
    for (let s = 1; s < steps; s++) {
      fingers.forEach((track, i) => fire('pointermove', i + 1, track[s]))
      await new Promise((r) => requestAnimationFrame(r))
    }
    fingers.forEach((track, i) => fire('pointerup', i + 1, track[steps - 1]))
    Element.prototype.setPointerCapture = capture
  }, tracks)
}

type Cdp = Awaited<ReturnType<ReturnType<Page['context']>['newCDPSession']>>

/** Real touch input in Chromium, through the browser's input pipeline. */
async function cdpGesture(cdp: Cdp, tracks: { x: number; y: number }[][], stepMs = 16) {
  const points = (s: number) => tracks.map((track, i) => ({ x: track[s].x, y: track[s].y, id: i }))
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: points(0) })
  for (let s = 1; s < tracks[0].length; s++) {
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: points(s) })
    await new Promise((r) => setTimeout(r, stepMs))
  }
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
}

function line(from: { x: number; y: number }, to: { x: number; y: number }, steps: number) {
  return Array.from({ length: steps + 1 }, (_, i) => ({ x: from.x + ((to.x - from.x) * i) / steps, y: from.y + ((to.y - from.y) * i) / steps }))
}

async function frameCenter(page: Page) {
  const box = (await page.locator('[data-learning-network-frame]').boundingBox())!
  return { x: box.x + box.width / 2, y: box.y + box.height / 2, box }
}

const isPhone = (info: TestInfo) => info.project.name.startsWith('iphone') || info.project.name.startsWith('pixel')
const isChromium = (info: TestInfo) => info.project.name.endsWith('chromium')

test('loads, with no console error and no layout break', async ({ page }, info) => {
  const problems = watchProblems(page)
  await openNetwork(page)
  await page.waitForTimeout(500)
  await shot(page, info, '01-loaded')
  const zones = await page.locator('[data-band="view"] [data-zone]').count()
  info.annotations.push({ type: 'zones in view band', description: String(zones) })
  expect(zones).toBeGreaterThan(0)
  expect(await layoutBreaks(page)).toEqual([])
  expect(problems).toEqual([])
})

test('drag pans and zoom zooms (mouse and wheel on desktop, touch on a phone)', async ({ page }, info) => {
  const problems = watchProblems(page)
  await openNetwork(page)
  const c = await frameCenter(page)
  const before = await cameraProbe(page)

  if (!isPhone(info)) {
    await page.mouse.move(c.x, c.y)
    await page.mouse.down()
    await page.mouse.move(c.x + 120, c.y + 60, { steps: 10 })
    await page.mouse.up()
  } else if (isChromium(info)) {
    const cdp = await page.context().newCDPSession(page)
    await cdpGesture(cdp, [line(c, { x: c.x + 120, y: c.y + 60 }, 12)])
  } else {
    await syntheticGesture(page, [line(c, { x: c.x + 120, y: c.y + 60 }, 12)])
  }
  const panned = await cameraProbe(page)
  info.annotations.push({ type: 'pan dx,dy', description: `${(panned.x - before.x).toFixed(1)},${(panned.y - before.y).toFixed(1)}` })
  expect(Math.abs(panned.x - before.x - 120)).toBeLessThan(6)
  expect(Math.abs(panned.y - before.y - 60)).toBeLessThan(6)

  if (!isPhone(info)) {
    await page.mouse.move(c.x, c.y)
    await page.mouse.wheel(0, -200)
  } else {
    const a = line({ x: c.x - 30, y: c.y }, { x: c.x - 110, y: c.y }, 12)
    const b = line({ x: c.x + 30, y: c.y }, { x: c.x + 110, y: c.y }, 12)
    if (isChromium(info)) await cdpGesture(await page.context().newCDPSession(page), [a, b])
    else await syntheticGesture(page, [a, b])
  }
  await page.waitForTimeout(100)
  const zoomed = await cameraProbe(page)
  info.annotations.push({ type: 'zoom spread ratio', description: (zoomed.spread / panned.spread).toFixed(2) })
  expect(zoomed.spread / panned.spread).toBeGreaterThan(1.1)
  await shot(page, info, '02-panned-zoomed')

  // Pinch back in.
  if (isPhone(info)) {
    const a = line({ x: c.x - 110, y: c.y }, { x: c.x - 30, y: c.y }, 12)
    const b = line({ x: c.x + 110, y: c.y }, { x: c.x + 30, y: c.y }, 12)
    if (isChromium(info)) await cdpGesture(await page.context().newCDPSession(page), [a, b])
    else await syntheticGesture(page, [a, b])
    const pinchedIn = await cameraProbe(page)
    expect(pinchedIn.spread).toBeLessThan(zoomed.spread / 1.1)
  }

  // The page itself did not scroll or zoom under the gesture.
  const pageState = await page.evaluate(() => ({ scrollX, scrollY, scale: window.visualViewport?.scale ?? 1 }))
  expect(pageState).toEqual({ scrollX: 0, scrollY: 0, scale: 1 })
  expect(await layoutBreaks(page)).toEqual([])
  expect(problems).toEqual([])
})

test('the zoom buttons work by tap or click', async ({ page }, info) => {
  await openNetwork(page)
  const before = await cameraProbe(page)
  const zoomIn = page.locator('[data-learning-network-zoom] button').nth(0)
  if (isPhone(info)) await zoomIn.tap()
  else await zoomIn.click()
  const after = await cameraProbe(page)
  expect(after.spread).toBeGreaterThan(before.spread * 1.05)
  const fit = page.locator('[data-learning-network-zoom] button').nth(2)
  if (isPhone(info)) await fit.tap()
  else await fit.click()
  const refit = await cameraProbe(page)
  expect(Math.abs(refit.spread - before.spread)).toBeLessThan(2)
})

test('keyboard only: Tab reaches the network with a visible focus ring; arrows, + − and 0 move it', async ({ page, browserName }, info) => {
  test.skip(isPhone(info), 'keyboard is checked on desktop')
  await openNetwork(page)
  const frame = page.locator('[data-learning-network-frame]')
  // Tab from the top of the page until the frame has focus; count the stops.
  await page.locator('body').focus()
  let stops = 0
  const visited: string[] = []
  // WebKit's default Tab skips links and buttons unless the platform setting says so; Alt+Tab does what Tab does in Safari with that setting on.
  const tab = browserName === 'webkit' ? 'Alt+Tab' : 'Tab'
  while (stops < 40) {
    await page.keyboard.press(tab)
    stops++
    const here = await page.evaluate(() => {
      const el = document.activeElement as HTMLElement | null
      return el ? `${el.tagName.toLowerCase()}${el.hasAttribute('data-learning-network-frame') ? '[frame]' : ''} ${el.getAttribute('aria-label') ?? el.textContent?.trim().slice(0, 30) ?? ''}` : 'none'
    })
    visited.push(here)
    if (await frame.evaluate((el) => el === document.activeElement)) break
  }
  info.annotations.push({ type: 'tab stops to the network', description: `${stops}: ${visited.join(' | ')}` })
  await expect(frame).toBeFocused()
  const ring = await frame.evaluate((el) => {
    const style = getComputedStyle(el)
    return { outline: `${style.outlineStyle} ${style.outlineWidth} ${style.outlineColor}`, shadow: style.boxShadow, focusVisible: el.matches(':focus-visible') }
  })
  info.annotations.push({ type: 'frame focus style', description: JSON.stringify(ring) })
  await shot(page, info, '03-keyboard-focus')
  expect(ring.focusVisible).toBe(true)
  expect(ring.outline.startsWith('none') && ring.shadow === 'none').toBe(false)

  const start = await cameraProbe(page)
  await page.keyboard.press('ArrowLeft')
  const left = await cameraProbe(page)
  expect(left.x).toBeGreaterThan(start.x)
  await page.keyboard.press('ArrowUp')
  expect((await cameraProbe(page)).y).toBeGreaterThan(left.y)
  await page.keyboard.press('+')
  const plus = await cameraProbe(page)
  expect(plus.spread).toBeGreaterThan(start.spread)
  await page.keyboard.press('-')
  await page.keyboard.press('-')
  expect((await cameraProbe(page)).spread).toBeLessThan(plus.spread)
  await page.keyboard.press('0')
  expect(Math.abs((await cameraProbe(page)).spread - start.spread)).toBeLessThan(2)

  // The zoom buttons are reachable after the frame and show focus too.
  await page.keyboard.press(tab)
  const focused = await page.evaluate(() => {
    const el = document.activeElement as HTMLElement
    const style = getComputedStyle(el)
    return { label: el.getAttribute('aria-label'), outline: `${style.outlineStyle} ${style.outlineWidth}`, shadow: style.boxShadow, focusVisible: el.matches(':focus-visible') }
  })
  info.annotations.push({ type: 'after frame', description: JSON.stringify(focused) })
  await shot(page, info, '04-keyboard-zoom-button')
})

test('screen-reader structure: roles and names, and an axe scan', async ({ page }, info) => {
  test.skip(isPhone(info) && info.project.name !== 'iphone-webkit', 'one phone is enough here')
  await openNetwork(page)
  const section = page.locator('[data-learning-network]')
  const snapshot = await section.ariaSnapshot()
  if (SHOTS) {
    mkdirSync(SHOTS, { recursive: true })
    writeFileSync(join(SHOTS, `${info.project.name}-aria.yaml`), snapshot)
  }
  info.annotations.push({ type: 'aria snapshot lines', description: String(snapshot.split('\n').length) })
  // The frame is an application with a name-giving description; the zones are a list by subject.
  const frame = page.locator('[data-learning-network-frame]')
  await expect(frame).toHaveAttribute('role', 'application')
  await expect(frame).toHaveAccessibleDescription(/.+/)
  await expect(section.getByRole('list').first()).toBeAttached()
  await expect(page.locator('[data-learning-network-zoom] button')).toHaveCount(3)
  for (const button of await page.locator('[data-learning-network-zoom] button').all()) await expect(button).toHaveAccessibleName(/.+/)

  const axePath = process.env.STOA_833_AXE
  if (!axePath) {
    info.annotations.push({ type: 'axe', description: 'not run: STOA_833_AXE not set' })
    return
  }
  await page.addScriptTag({ content: readFileSync(axePath, 'utf8') })
  const result = await page.evaluate(async () => {
    // @ts-expect-error injected
    const r = await window.axe.run(document.querySelector('[data-learning-network]'), { resultTypes: ['violations'] })
    return r.violations.map((v: { id: string; impact: string; help: string; nodes: { target: string[]; failureSummary: string }[] }) => ({
      id: v.id,
      impact: v.impact,
      help: v.help,
      nodes: v.nodes.slice(0, 5).map((n) => `${n.target.join(' ')} :: ${n.failureSummary.split('\n').slice(0, 3).join(' ')}`),
    }))
  })
  info.annotations.push({ type: 'axe violations', description: JSON.stringify(result, null, 1) })
  if (SHOTS) writeFileSync(join(SHOTS, `${info.project.name}-axe.json`), JSON.stringify(result, null, 2))
})

test('frame times under CPU throttling, while dragging and pinching', async ({ page }, info) => {
  test.skip(info.project.name !== 'pixel-chromium', 'CPU throttling and touch through CDP need Chromium; one phone profile')
  test.setTimeout(180_000)
  await openNetwork(page)
  const cdp = await page.context().newCDPSession(page)
  const report: Record<string, unknown> = {}
  for (const rate of [1, 4, 6]) {
    await cdp.send('Emulation.setCPUThrottlingRate', { rate })
    await page.evaluate(() => {
      const w = window as unknown as { __frames: number[]; __long: number[]; __rec: boolean; __obs?: PerformanceObserver }
      w.__frames = []
      w.__long = []
      w.__rec = true
      const tick = (t: number) => {
        if (!w.__rec) return
        w.__frames.push(t)
        requestAnimationFrame(tick)
      }
      requestAnimationFrame(tick)
      try {
        w.__obs = new PerformanceObserver((list) => list.getEntries().forEach((e) => w.__long.push(e.duration)))
        w.__obs.observe({ type: 'longtask', buffered: false })
      } catch {
        /* no longtask */
      }
    })
    const c = await frameCenter(page)
    // Drag around for ~2 s, then pinch out and in.
    for (let i = 0; i < 2; i++) {
      await cdpGesture(cdp, [line({ x: c.x - 100, y: c.y - 80 }, { x: c.x + 100, y: c.y + 80 }, 30)])
      await cdpGesture(cdp, [line({ x: c.x + 100, y: c.y + 80 }, { x: c.x - 100, y: c.y - 80 }, 30)])
    }
    await cdpGesture(cdp, [line({ x: c.x - 30, y: c.y }, { x: c.x - 120, y: c.y }, 30), line({ x: c.x + 30, y: c.y }, { x: c.x + 120, y: c.y }, 30)])
    await cdpGesture(cdp, [line({ x: c.x - 120, y: c.y }, { x: c.x - 30, y: c.y }, 30), line({ x: c.x + 120, y: c.y }, { x: c.x + 30, y: c.y }, 30)])
    const data = await page.evaluate(() => {
      const w = window as unknown as { __frames: number[]; __long: number[]; __rec: boolean; __obs?: PerformanceObserver }
      w.__rec = false
      w.__obs?.disconnect()
      return { frames: w.__frames, long: w.__long }
    })
    const deltas = data.frames.slice(1).map((t, i) => t - data.frames[i]).sort((a, b) => a - b)
    const q = (p: number) => deltas[Math.min(deltas.length - 1, Math.floor(p * deltas.length))]
    report[`${rate}x`] = {
      frames: deltas.length,
      medianMs: +q(0.5).toFixed(1),
      p95Ms: +q(0.95).toFixed(1),
      maxMs: +deltas[deltas.length - 1].toFixed(1),
      over33ms: deltas.filter((d) => d > 33.4).length,
      longTasks: data.long.length,
      longTaskMaxMs: data.long.length ? +Math.max(...data.long).toFixed(0) : 0,
      longTaskTotalMs: +data.long.reduce((a, b) => a + b, 0).toFixed(0),
    }
    await page.locator('[data-learning-network-zoom] button').nth(2).tap()
  }
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: 1 })
  info.annotations.push({ type: 'frame times', description: JSON.stringify(report, null, 1) })
  if (SHOTS) writeFileSync(join(SHOTS, `${info.project.name}-frametimes.json`), JSON.stringify(report, null, 2))
  console.log(JSON.stringify(report, null, 2))
})
