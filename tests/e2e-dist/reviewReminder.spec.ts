import { expect, test } from './support/fixtures'
import { guideAlreadySeen } from './support/guide'
import { signInAsStudent } from './support/signIn'
import { StudentWorld } from './support/student'

// The review reminder (#593): with cards due, Murmi whistles in the map's corner beside the count;
// a tap flies to the star with the most cards due, and Murmi's bubble there leads into its review.
test('with reviews due, the corner Murmi says how many and leads to the star’s review', async ({ page, backend }) => {
  const world = new StudentWorld(backend)
  world.reviewSummary = { dueCount: 3, scheduledCount: 5, nextDueAt: '2026-09-29T08:00:00Z' }
  world.install()
  // The map tour (#787) and the star clusters' hint (#747), which go first, already seen.
  await guideAlreadySeen(page)
  await signInAsStudent(page)

  const reminder = page.getByRole('button', { name: '3 cards due for review' })
  await expect(reminder).toBeVisible()
  await reminder.click()

  const bubble = page.getByRole('complementary', { name: 'Reducing fractions' })
  await expect(bubble).toBeVisible()
  await expect(bubble.getByRole('link', { name: 'Review 3 exercises' })).toHaveAttribute('href', '/review/reducing')
})

// Murmi's guide (#787) the first time, in the star clusters' hint's place, then the reminder: one Murmi on
// the map at a time, and no hint between them.
test('the guide comes first, and the review Murmi once it is skipped, with no clusters hint after it', async ({ page, backend }) => {
  const world = new StudentWorld(backend)
  world.reviewSummary = { dueCount: 3, scheduledCount: 5, nextDueAt: '2026-09-29T08:00:00Z' }
  world.install()
  await signInAsStudent(page)

  await expect(page.locator('[data-guide-bubble]')).toBeAttached()
  await expect(page.locator('[data-cluster-hint]')).toHaveCount(0)
  await expect(page.getByRole('button', { name: '3 cards due for review' })).toHaveCount(0)

  await page.locator('[data-guide-bubble]').getByRole('button', { name: 'Skip' }).click()
  // Murmi says once where to come back; the reminder waits for that too.
  await expect(page.locator('[data-guide-talk]')).toBeAttached()
  await expect(page.getByRole('button', { name: '3 cards due for review' })).toHaveCount(0)
  await page.getByRole('button', { name: 'OK' }).click()
  await expect(page.locator('[data-guide-bubble], [data-guide-talk]')).toHaveCount(0)
  await expect(page.getByRole('button', { name: '3 cards due for review' })).toBeVisible()
  await expect(page.locator('[data-cluster-hint]')).toHaveCount(0)
  // Remembered for the account, the hint with it: neither again after a reload.
  await page.reload()
  await expect(page.getByRole('button', { name: '3 cards due for review' })).toBeVisible()
  await expect(page.locator('[data-guide-bubble]')).toHaveCount(0)
  await expect(page.locator('[data-cluster-hint]')).toHaveCount(0)
})

// Nothing scheduled (the default): no Murmi in the corner at all.
test('with nothing scheduled, there is no review reminder', async ({ page, backend }) => {
  const world = new StudentWorld(backend)
  world.install()
  const summary = page.waitForResponse((response) => response.url().endsWith('/practice/review/summary'))
  await signInAsStudent(page)

  await summary
  await expect(page.locator('[data-starmap-stage]')).toBeVisible()
  await expect(page.getByRole('button', { name: /due for review/ })).toHaveCount(0)
  await expect(page.locator('[data-review-reminder]')).toHaveCount(0)
})
