/*
 * Records the whole first sign-in on the design preview, as one video and a
 * screenshot per step (docs/research/user-onboarding-design.md):
 *
 *   1. the invitation link: choose a password, date of birth
 *   2. sign in
 *   3. plan B: which subject is school on now
 *   4. plan A: the first landing on the whole view, the carousel on the
 *      constellation that holds "Integers", where the course starts, Murmi
 *      over the card's "Start" (2026-12)
 *   5. "Look around first": Murmi goes, the card stays
 *
 * "Integers" has no chapter in the preview, so its "Start" opens the
 * constellation. `--start` records the rest on a newcomer whose year group
 * starts on the demo knowledge point, which has one (the `map-newcomer-start`,
 * `chapter-first` and `first-reveal` surfaces):
 *
 *   6. the same landing, "Start" on the demo knowledge point's constellation
 *   7. "Start": straight into the chapter, Murmi on the stop to go on from
 *   8. the first star lit: the whole view, Murmi beside the next star
 *
 *   node scripts/record-onboarding.mjs --base http://127.0.0.1:5173 [--lang en] [--phone] [--reduced] [--start]
 *
 * `--reduced` records it as a student who asked for less motion
 * (prefers-reduced-motion): crossfades instead of flights.
 *
 * Needs the dev server running. Output: .codex-screenshots/onboarding/<lang>-<viewport>/
 * (Git-ignored): onboarding.webm and NN-<step>.png.
 */
import { mkdir, rename, readdir } from 'node:fs/promises'
import path from 'node:path'
import { setTimeout as delay } from 'node:timers/promises'
import { chromium } from '@playwright/test'

/* global document -- used inside page.evaluate, in the browser */

const args = process.argv.slice(2)
const arg = (name, fallback) => {
  const at = args.indexOf(`--${name}`)
  return at >= 0 ? args[at + 1] : fallback
}
const base = arg('base', 'http://127.0.0.1:5173')
const lang = arg('lang', 'en')
const phone = args.includes('--phone')
const reduced = args.includes('--reduced')
const start = args.includes('--start')
const viewport = phone ? { width: 390, height: 844 } : { width: 1280, height: 800 }
const out = path.resolve('.codex-screenshots', 'onboarding', `${lang}-${phone ? 'phone' : 'desktop'}${reduced ? '-reduced' : ''}`)
await mkdir(out, { recursive: true })

const browser = await chromium.launch()
const context = await browser.newContext({
  viewport,
  deviceScaleFactor: 1,
  isMobile: phone,
  hasTouch: phone,
  recordVideo: { dir: out, size: viewport },
  reducedMotion: reduced ? 'reduce' : 'no-preference',
})
const page = await context.newPage()
let shot = 0

/** A caption along the top of the video: which step this is. Not part of the app. */
async function caption(text) {
  await page.evaluate((words) => {
    let box = document.getElementById('onboarding-recording-caption')
    if (!box) {
      box = document.createElement('div')
      box.id = 'onboarding-recording-caption'
      Object.assign(box.style, {
        position: 'fixed', left: '50%', top: '12px', transform: 'translateX(-50%)', zIndex: 2147483647,
        padding: '6px 14px', borderRadius: '999px', background: 'rgba(0,0,0,0.72)', color: '#fff',
        font: '600 13px system-ui, sans-serif', pointerEvents: 'none', whiteSpace: 'nowrap',
      })
      document.body.append(box)
    }
    box.textContent = words
  }, text)
}

async function step(name, text, hold = 1800) {
  await caption(text)
  await delay(hold)
  shot += 1
  await page.screenshot({ path: path.join(out, `${String(shot).padStart(2, '0')}-${name}.png`) })
}

await page.goto(`${base}/src/dev/preview.html?surface=onboarding&lang=${lang}&fresh=1`)

// 1. The invitation link.
await page.locator('#activation-password').waitFor()
await step('invitation', '1 · The invitation link: choose a password')
await page.locator('#activation-password').pressSequentially('Sternkarte2026', { delay: 25 })
await page.locator('#activation-password-confirm').pressSequentially('Sternkarte2026', { delay: 25 })
await page.locator('#activation-date-of-birth').fill('2011-05-14')
await page.locator('form button[type="submit"]').click()
// The form goes once the claim succeeds; its sign-in link is the page's last one to /login.
await page.locator('#activation-password').waitFor({ state: 'detached' })
await step('activated', '1 · Account activated')
await page.locator('a[href="/login"]').last().click()

// 2. Sign in.
await page.locator('#email').waitFor()
await page.locator('#email').pressSequentially('lea.muster@example.com', { delay: 20 })
await page.locator('#password').pressSequentially('Sternkarte2026', { delay: 20 })
await step('sign-in', '2 · First sign-in', 600)
await page.locator('form button[type="submit"]').click()

// 3. About you (#591): the year group and the subjects. Put off here, so the walk goes on to
// plan B and "Integers", where the course starts; a year group lands elsewhere (`about-you`).
await page.locator('[data-about-you] [data-shown]').waitFor({ timeout: 15000 })
await step('about-you', '3 · About you: year group and subjects', 2600)
await page.keyboard.press('Escape')

// 3. Plan B.
await page.locator('[data-first-question]').waitFor({ timeout: 15000 })
await step('question', '3 · Which subject is school on? (plan B)', 2600)
await page.locator('[data-first-question] [data-subject="math"]').click()

// 4. Plan A: the first landing on the whole view, Murmi over the carousel card's "Start" (2026-12).
await page.locator('[data-cluster-landing] [data-shown]').waitFor({ timeout: 15000 })
await step('landing', '4 · First landing: the carousel on the constellation to start in, Murmi over "Start"', 3200)
// 5. "Look around first": Murmi goes, the card stays. "Integers" is a placeholder in the preview,
// with no chapter to start.
await page.locator('[data-cluster-landing] button').last().click()
await page.locator('[data-cluster-landing]').waitFor({ state: 'detached' })
await step('look-around', '5 · Look around first: Murmi goes, the card stays', 1800)

if (start) {
  // 6. The same landing for a year group that starts on the demo knowledge point, which has a chapter.
  await page.goto(`${base}/src/dev/preview.html?surface=map-newcomer-start&lang=${lang}&fresh=1`)
  await page.locator('[data-cluster-landing] [data-shown]').waitFor({ timeout: 15000 })
  await step('landing-start', '6 · First landing: Murmi over the card\'s "Start"', 3200)
  // 7. "Start": straight into the chapter. The preview's sky is the knowledge base's, whose stars have
  // no demo chapter, so the chapter's first visit is shown on the demo knowledge point's.
  await page.goto(`${base}/src/dev/preview.html?surface=chapter-first&lang=${lang}&fresh=1`)
  await page.locator('[data-chapter-intro]').waitFor({ timeout: 15000 })
  await step('chapter', '7 · The chapter: Murmi on the stop to go on from', 3200)
  // 8. The first star lit: the flare, then the whole view, Murmi beside the next star.
  await page.goto(`${base}/src/dev/preview.html?surface=first-reveal&lang=${lang}&fresh=1`)
  await page.locator('[data-first-landing] [data-shown]').waitFor({ timeout: 20000 })
  await step('first-lit', '8 · The first star lit: Murmi beside the next one', 3600)
}

const video = page.video()
await context.close()
await browser.close()
const recorded = await video.path()
await rename(recorded, path.join(out, 'onboarding.webm'))
console.log(out)
console.log((await readdir(out)).join('\n'))
