import { expect, test } from './support/fixtures'

/*
 * #985: a signed-out visitor goes from the placeholder to the sign-in page on
 * the night sky throughout. While the sign-in page's code is on the wire, the
 * router's wait is on the sky too, not the light skeleton between them.
 */
const SKY = 'rgb(11, 14, 23)'

for (const address of ['/login', '/']) {
  test(`the wait for the sign-in page at ${address} is on the night sky`, async ({ page, backend }) => {
    void backend
    let release = () => {}
    const released = new Promise<void>((resolve) => (release = resolve))
    await page.route(/\/assets\/EntryPage-[\w-]+\.js$/, async (route) => {
      await released
      return route.fallback()
    })
    await page.goto(address)
    const wait = page.getByRole('status', { name: 'Loading page' })
    await expect(wait).toBeVisible()
    await expect(page.locator('.stoa-boot')).toHaveCount(0)
    await expect(page.locator('[data-page-skeleton]')).toHaveCount(0)
    const ground = await wait.evaluate((element) => getComputedStyle(element.closest('[data-surface="sky"]')!).backgroundColor)
    expect(ground).toBe(SKY)

    release()
    await expect(page.locator('input[type=password]')).toBeVisible()
  })
}
