import type { Page } from '@playwright/test'
import { expect, test } from './support/fixtures'
import { ASK } from './support/askRoom'
import { begin, letGo, SCENES, step } from './support/bubbles'

/**
 * #970 review: at 1024 px the question goes back to 680 px wide as Ask closes, laid out once at that width while its
 * box is still narrower. With classic scrollbars, as Windows draws them, that showed a sideways scrollbar for a moment.
 * Nothing sticks out sideways while it moves, and the line being read stays where it was.
 */

// Headless Chromium hides scrollbars unless told not to; this file is about them.
test.use({ launchOptions: { ignoreDefaultArgs: ['--hide-scrollbars'] } })

const OPEN = '[data-ask-handle]:not([data-motion-copy] *)'
const CLOSE = `${ASK} button[aria-label="Close"]`
const press = (page: Page, selector: string) => page.evaluate((at) => document.querySelector<HTMLElement>(at)!.click(), selector)

test('no sideways scrollbar while the wider question comes back, and the reading place kept', async ({ page, backend }) => {
  await begin(page, 'wide')
  await SCENES.stage.open(page, backend)
  await letGo(page)
  await page.locator('[data-stage-ask-tip] button').click()
  await expect(page.locator('[data-stage-ask-tip]')).toHaveCount(0)
  // Low enough that the exercise scrolls in its own box, with a scrollbar beside it.
  await page.setViewportSize({ width: 1024, height: 600 })
  const scroller = page.locator('[data-stage-scroll]:not([data-motion-copy] *)')
  // A sideways scrollbar takes its height from the scrolling box: none at rest, and none on the way.
  const box = () =>
    scroller.evaluate((element: HTMLElement) => ({ bar: element.offsetHeight - element.clientHeight, side: element.offsetWidth - element.clientWidth, top: element.scrollTop, overflowX: element.style.getPropertyValue('overflow-x') }))
  await scroller.evaluate((element) => void (element.scrollTop = 40))
  const rest = await box()
  expect(rest.side, 'a vertical scrollbar that takes room').toBeGreaterThan(0)
  expect(rest.top).toBe(40)
  await page.evaluate('__hold()')
  await press(page, OPEN)
  await step(page, 900)
  for (const button of [CLOSE, OPEN, CLOSE]) {
    await press(page, button)
    for (let at = 10; at <= 900; at += 10) {
      await step(page, 10)
      const now = await box()
      expect(now.bar, `sideways scrollbar, ${at} ms`).toBe(rest.bar)
      expect(now.top, `reading place, ${at} ms`).toBe(rest.top)
    }
    expect((await box()).overflowX, 'nothing left painted').toBe('')
  }
  await letGo(page)
})
