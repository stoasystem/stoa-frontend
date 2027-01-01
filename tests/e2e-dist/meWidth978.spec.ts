import type { Page } from '@playwright/test'
import { ANSWER_STYLES_BY_LOCALE } from '../fakes/profileChoices'
import { expect, test } from './support/fixtures'
import { signInAsStudent } from './support/signIn'
import { StudentWorld } from './support/student'

/*
 * `/me` on a phone scrolls nowhere sideways (#978). The answer style's form
 * was a grid with no column given, so its one auto track grew to the longest
 * style's name in the closed dropdown: French pushed the page to 418 px at
 * 412 and below, English to 367 at 360, German to 353 at 320, and Italian's
 * dropdown ran past its card at 320. jsdom lays nothing out, so it is measured
 * in the built app, with the styles named in each language as the backend
 * names them.
 */

// Three phones, and a wide screen to be sure the fix narrows nothing there.
const WIDTHS = [320, 360, 390, 1280]
const LANGUAGES = ['en', 'de', 'fr', 'it'] as const
const SHOTS = process.env.STOA_E2E_SHOTS

async function overflow(page: Page) {
  return (await page.evaluate(`(() => {
    const doc = document.documentElement
    const select = document.getElementById('me-answer-style-field')
    const card = select.closest('section').querySelector(':scope > div')
    return {
      page: doc.scrollWidth,
      view: doc.clientWidth,
      select: select.getBoundingClientRect().right,
      card: card.getBoundingClientRect().right,
    }
  })()`)) as { page: number; view: number; select: number; card: number }
}

for (const locale of LANGUAGES) {
  test(`/me scrolls nowhere sideways at 320, 360, 390 and 1280 px, in ${locale}`, async ({ page, backend }) => {
    const world = new StudentWorld(backend)
    world.locale = locale
    world.answerStyleChoices = ANSWER_STYLES_BY_LOCALE[locale]
    // The longest name chosen, so the closed field shows it too.
    world.answerStyle = 'vivid'
    world.install()
    // The account page asks for them too.
    backend.on('GET', '/notifications/preferences', () => ({
      status: 200,
      body: { userId: 'student', preferences: {}, dispatchEmail: true, weeklyReportEmail: true, supportedCategories: [], supportedChannels: [], updatedAt: null },
    }))
    await signInAsStudent(page)
    for (const width of WIDTHS) {
      await page.setViewportSize({ width, height: 800 })
      await page.goto('/me')
      const field = page.locator('#me-answer-style-field')
      await expect(field).toHaveValue('vivid')
      await expect(page.locator('html')).toHaveAttribute('lang', new RegExp(`^${locale}`))
      if (SHOTS) await page.screenshot({ path: `${SHOTS}/me-${locale}-${width}.png`, fullPage: true })
      const at = await overflow(page)
      expect(at.page, `${locale} ${width}: page width`).toBeLessThanOrEqual(at.view)
      expect(at.select, `${locale} ${width}: dropdown inside its card`).toBeLessThanOrEqual(at.card + 0.5)
    }
  })
}
