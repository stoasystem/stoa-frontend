import { mkdirSync } from 'node:fs'
import type { Page } from '@playwright/test'
import { SIZES, letGo, step } from './support/bubbles'
import { expect, test } from './support/fixtures'
import { installFlow, openFlow } from './support/lessonFlow'

/**
 * #969: what a turn of the review card costs is kept out of the click. The card Next shows is laid
 * out ahead, out of sight and out of reach, and taking no room; the one after next is put on the page
 * only once the turn is over.
 */

const SETTLED = 1200
const hold = (page: Page) => page.evaluate('__hold()')
/** The cards on the page now, in order: their question and whether they are only laid out. */
const cards = (page: Page) =>
  page.evaluate(() =>
    Array.from(document.querySelectorAll<HTMLElement>('[data-review-card]:not([data-motion-copy] *, [data-motion-copy])'), (card) => ({
      asks: card.querySelector('p')?.textContent?.slice(0, 12) ?? '',
      laidOut: card.hasAttribute('data-review-laid-out'),
      shown: !card.hidden,
    })),
  )

async function answerFirst(page: Page) {
  const card = page.locator('[data-review-card]:not([hidden]):not([data-motion-copy] *)').first()
  await card.getByText('1/2', { exact: true }).click()
  await card.getByRole('button', { name: 'Check answer' }).click()
  await expect(page.locator('[data-review-next]')).toHaveCount(1)
}

for (const size of ['wide', 'phone'] as const) {
  test(`review: the card Next shows is laid out ahead, unseen, and takes no room, ${size}`, async ({ page, backend }) => {
    // The second is the long one: laid out, it must not make the page any longer.
    installFlow(backend, [1, 3, 5])
    await openFlow(page, SIZES[size])
    await page.goto('/review/reducing')
    const ahead = page.locator('[data-review-laid-out]')
    await expect(ahead).toHaveCount(1)
    await expect(ahead).not.toContainText('Which fraction')
    const seen = await ahead.evaluate((card) => {
      const box = card.getBoundingClientRect()
      const style = getComputedStyle(card)
      const page = document.scrollingElement!
      const long = page.scrollHeight
      card.style.setProperty('display', 'none', 'important')
      const without = page.scrollHeight
      card.style.setProperty('display', 'flex', 'important')
      return { height: box.height, visibility: style.visibility, display: style.display, long, without, focusable: card.matches(':is([inert], [inert] *)') }
    })
    expect(seen.height, 'laid out').toBeGreaterThan(100)
    expect(seen.display).toBe('flex')
    expect(seen.visibility, 'not seen, nor read out').toBe('hidden')
    expect(seen.focusable, 'not reached').toBe(true)
    expect(seen.long, 'the page is no longer for it').toBe(seen.without)
    await expect(page.getByRole('radio', { name: 'One', exact: true })).toHaveCount(0)
  })

  test(`review: the one after next is put on the page once the turn is over, not in the click, ${size}`, async ({ page, backend }) => {
    installFlow(backend, [1, 3, 5])
    await openFlow(page, SIZES[size])
    await page.goto('/review/reducing')
    await expect(page.locator('[data-review-laid-out]')).toHaveCount(1)
    await answerFirst(page)
    await page.waitForTimeout(400)
    await hold(page)
    await page.locator('[data-review-next]').click({ noWaitAfter: true })
    await expect(page.locator('[data-motion-copy]:has(label)')).toHaveCount(1)
    const turning = await cards(page)
    const shown = turning.filter((card) => !card.laidOut && card.shown)
    expect(shown, 'one card is shown').toHaveLength(1)
    expect(shown[0].asks).not.toContain('Which')
    expect(turning.filter((card) => card.laidOut), 'nothing else is laid out while it turns').toEqual([])
    await step(page, SETTLED)
    await letGo(page)
    await expect(page.locator('[data-motion-copy]')).toHaveCount(0)
    await expect(async () => {
      const over = await cards(page)
      expect(over.filter((card) => card.laidOut).map((card) => card.asks)).toEqual(['Which is lar'])
    }).toPass()
  })
}

test('review: Next pressed while a card still turns gives the question it shows the keyboard all the same', async ({ page, backend }) => {
  installFlow(backend, [1, 3, 5])
  await openFlow(page, SIZES.wide)
  await page.goto('/review/reducing')
  await answerFirst(page)
  await page.locator('[data-review-next]').click()
  await page.waitForTimeout(1500)
  // Back up the queue to the one answered; its Next goes on to the second, not on the page while this turns.
  await page.getByRole('navigation', { name: 'Questions due' }).getByRole('button').first().click()
  await hold(page)
  await expect(page.locator('[data-review-next]')).toHaveCount(1)
  // Part of the way in, still moving: the clock is held there.
  await step(page, 200)
  await page.locator('[data-review-next]').click({ noWaitAfter: true, force: true })
  await expect
    .poll(() =>
      page.evaluate(() => {
        const active = document.activeElement
        return active?.matches('[data-review-card]:not([hidden]):not([data-motion-copy] *) p[tabindex="-1"]') ? active.textContent?.slice(0, 12) : (active?.tagName ?? null)
      }),
    )
    .toBe('1. A train l')
  await letGo(page)
})

/**
 * Not a check: the frames of a turn on the held clock, to hold those of two builds side by side (#969).
 *   STOA_FRAMES_969=<dir> npx playwright test --config=playwright.dist.config.ts reviewLaidOut969 -g frames --workers=1
 */
for (const size of ['wide', 'phone'] as const) {
  test(`review: frames of a turn, ${size}`, async ({ page, backend }) => {
    const dir = process.env.STOA_FRAMES_969
    test.skip(!dir, 'set STOA_FRAMES_969 to save them')
    mkdirSync(dir!, { recursive: true })
    installFlow(backend, [1, 3, 5])
    await openFlow(page, SIZES[size])
    await page.goto('/review/reducing')
    await answerFirst(page)
    await page.locator('[data-review-next]').hover()
    await page.waitForTimeout(1500)
    await hold(page)
    await page.locator('[data-review-next]').click({ noWaitAfter: true })
    for (let ms = 0; ms <= 480; ms += 40) {
      await page.screenshot({ path: `${dir}/${size}-${String(ms).padStart(3, '0')}.png`, animations: 'allow', caret: 'hide' })
      await step(page, 40)
    }
    await letGo(page)
  })
}
