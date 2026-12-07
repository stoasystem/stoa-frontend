import type { Page } from '@playwright/test'
import { STUDENT } from './student'

/**
 * The star clusters' guide (#747, #787) as already seen by the e2e student:
 * Murmi's guide started and the panorama hint seen, under the per-account
 * keys the app keeps them in (`src/features/guide/guideProgress.ts`,
 * `src/features/starmap/onboarding/shownOnce.ts`). For specs about something
 * else on the map, which the guide would otherwise stand in front of the first
 * time (it comes before the review reminder, by design).
 */
export async function guideAlreadySeen(page: Page) {
  await page.addInitScript((id) => {
    try {
      localStorage.setItem(`stoa.guide.${id}`, JSON.stringify({ done: [], started: true, resume: null }))
      localStorage.setItem(`stoa.starmap.clusterHint.${id}`, '1')
    } catch {
      // A page with no storage shows the guide; the spec then says so.
    }
  }, STUDENT.id)
}
