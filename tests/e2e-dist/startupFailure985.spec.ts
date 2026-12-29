import { expect, test } from './support/fixtures'

/*
 * The release check's time limit is twenty seconds since #985, for a slow
 * line it shares with the start-up code. A check that fails outright does not
 * wait for it: a descriptor that is missing, or is not one, puts the failure
 * text up at once, in place of the placeholder.
 */
const FAILURE = 'The application cannot start right now'

for (const [name, answer] of [
  ['missing', { status: 404, contentType: 'text/html', body: '<!doctype html><title>Not found</title>' }],
  ['not a release descriptor', { status: 200, contentType: 'application/json', body: '{"release":"nope"}' }],
] as const) {
  test(`a release descriptor that is ${name} fails the start at once, not after the time limit`, async ({ page, backend }) => {
    void backend
    await page.route(/\/served-release\.json(\?.*)?$/, (route) => route.fulfill(answer))
    const asked = Date.now()
    await page.goto('/login')
    const root = page.locator('#root')
    await expect(root).toHaveAttribute('role', 'alert', { timeout: 5_000 })
    expect(Date.now() - asked, 'well inside the time limit').toBeLessThan(5_000)
    await expect(root).toContainText(FAILURE)
    await expect(page.locator('.stoa-boot')).toHaveCount(0)
    await expect(page.locator('main')).toHaveCount(0)
  })
}
