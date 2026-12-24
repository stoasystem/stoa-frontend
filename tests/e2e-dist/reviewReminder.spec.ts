import { expect, test } from './support/fixtures'
import { guideAlreadySeen } from './support/guide'
import { signInAsStudent, signInOnTheMap } from './support/signIn'
import { StudentWorld } from './support/student'

// The review reminder (#593): with cards due, Murmi whistles in the map's corner beside the count;
// a tap flies to the star with the most cards due, and Murmi's bubble there leads into its review.
test('with reviews due, the corner Murmi says how many and leads to the star’s review', async ({ page, backend }) => {
  const world = new StudentWorld(backend)
  world.reviewSummary = { dueCount: 3, scheduledCount: 5, nextDueAt: '2026-09-29T08:00:00Z' }
  world.install()
  // The star clusters' hint (#747), which goes first, already seen.
  await guideAlreadySeen(page)
  await signInOnTheMap(page)

  const reminder = page.getByRole('button', { name: '3 cards due for review' })
  await expect(reminder).toBeVisible()
  await reminder.click()

  const bubble = page.getByRole('complementary', { name: 'Reducing fractions' })
  await expect(bubble).toBeVisible()
  await expect(bubble.getByRole('link', { name: 'Review 3 exercises' })).toHaveAttribute('href', '/review/reducing')
})

// The star clusters' hint (#747) the first time, then the reminder: one Murmi on the map at a time.
test('the star clusters hint comes first, and the review Murmi once it is waved away', async ({ page, backend }) => {
  const world = new StudentWorld(backend)
  world.reviewSummary = { dueCount: 3, scheduledCount: 5, nextDueAt: '2026-09-29T08:00:00Z' }
  world.install()
  await signInOnTheMap(page)

  // Murmi's lighthouse panel opens by itself for a student without a lighthouse: the hint waits until it is put aside.
  const hint = page.getByRole('complementary', { name: 'The star map now shows real constellations' })
  await expect(page.locator('[data-lighthouse-guide]')).toBeVisible()
  await expect(hint).toBeHidden()
  await page.locator('[data-lighthouse-later]').click()
  await expect(hint).toBeVisible()
  await expect(page.getByRole('button', { name: '3 cards due for review' })).toHaveCount(0)

  await hint.getByRole('button', { name: 'Got it' }).click()
  await expect(hint).toBeHidden()
  await expect(page.getByRole('button', { name: '3 cards due for review' })).toBeVisible()
  // Remembered for the account: not again after a reload.
  await page.reload()
  await expect(page.getByRole('button', { name: '3 cards due for review' })).toBeVisible()
  await expect(page.locator('[data-cluster-hint]')).toHaveCount(0)
})

// Nothing scheduled (the default): no Murmi in the corner at all.
test('with nothing scheduled, there is no review reminder', async ({ page, backend }) => {
  const world = new StudentWorld(backend)
  world.install()
  const summary = page.waitForResponse((response) => response.url().endsWith('/practice/review/summary'))
  await signInOnTheMap(page)

  await summary
  await expect(page.locator('[data-starmap-stage]')).toBeVisible()
  await expect(page.getByRole('button', { name: /due for review/ })).toHaveCount(0)
  await expect(page.locator('[data-review-reminder]')).toHaveCount(0)
})

// 卡 136 三轮：手机上 20 个题号横排只在自己的行里滚动，整页不横向溢出；
// 一轮只取 20 题，星上的 26 在页上写成「20 of 26」。
for (const viewport of [
  { name: 'phone', width: 390, height: 844 },
  { name: 'small phone', width: 375, height: 667 },
]) {
  test(`the review queue scrolls in its own row and the page does not, ${viewport.name}`, async ({ page, backend }) => {
    await page.setViewportSize({ width: viewport.width, height: viewport.height })
    new StudentWorld(backend).install()
    backend.on('GET', '/practice/review/due', () => ({
      status: 200,
      body: {
        items: Array.from({ length: 20 }, (_, index) => ({
          challengeId: `reducing-1-e${index + 1}`,
          lessonId: 'reducing-1',
          subjectId: 'math',
          topicId: 'fractions',
          prompt: `Reduce ${index + 2}/${2 * (index + 2)}.`,
          options: ['1/2', '1/3', '2/3'],
          type: 'multiple_choice',
          dueAt: '2026-09-28T08:00:00Z',
          lapses: 0,
          reps: 1,
        })),
        dueCount: 26,
        generatedAt: '2026-09-29T08:00:00Z',
      },
    }))
    await signInAsStudent(page)
    await page.goto('/review/reducing')

    const queue = page.locator('[data-review-queue]')
    await expect(queue.getByRole('button')).toHaveCount(20)
    // 句中数字拆开着色给眼睛看，读屏另有一份整句（card 137 Numerals）
    await expect(page.locator('[data-review-due] [aria-hidden="true"]')).toHaveText('This round: 20 of 26 due questions')
    await expect(page.locator('[data-review-due] .sr-only')).toHaveText('This round: 20 of 26 due questions')
    expect(await page.locator('html').evaluate((root) => root.scrollWidth), 'the page does not scroll sideways').toBeLessThanOrEqual(viewport.width)
    expect(await queue.evaluate((row) => row.scrollWidth > row.clientWidth), 'the row itself scrolls').toBe(true)
    await expect(queue).toHaveAttribute('data-review-queue-edges', 'after')

    // 点到后面的题号，它滚进行里可见处
    const item = queue.getByRole('button').nth(14)
    await item.click()
    await expect(item).toHaveAttribute('aria-current', 'step')
    await expect(async () => {
      const [row, box] = await Promise.all([queue.boundingBox(), item.boundingBox()])
      expect(box!.x).toBeGreaterThanOrEqual(row!.x)
      expect(box!.x + box!.width).toBeLessThanOrEqual(row!.x + row!.width)
    }).toPass()
    await expect(queue).toHaveAttribute('data-review-queue-edges', 'before after')
    expect(await page.locator('html').evaluate((root) => root.scrollWidth)).toBeLessThanOrEqual(viewport.width)
  })
}
