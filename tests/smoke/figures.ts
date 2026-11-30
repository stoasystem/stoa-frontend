import { expect, type Locator, type Page, type Response } from '@playwright/test'
import { isApiUrl, pathOf } from './helpers'
import { anyLanguage } from './locales'

/**
 * Driving the practice stage's two figure controls the way a student does:
 * the hotspots of a "choose several" figure (#743, `ExerciseFigure`) and the
 * grid a drawing is made on (#744, `GridDrawingInput`). Everything is found by
 * the stage's own data attributes, never by its words, which are in whichever
 * language the account reads; the words are only checked, against the app's
 * own locale files.
 *
 * Nothing here knows an answer or an address: item 15 (03-figure-exercises)
 * hands those in, and the design preview's demo lessons can be driven with
 * the same functions.
 */

/** A point of a grid drawing, as the answer carries it. */
export type DrawnPoint = { label: string; x: number; y: number }

/** As much of `GridSpec` (src/types/practice.ts) as placing a point needs. */
export type SmokeGrid = { xMin: number; xMax: number; yMin: number; yMax: number; step: number; labels?: string[] }

/** As much of `GET /practice/lessons/:id` as the checks read. */
export type SmokeLesson = {
  id: string
  unitId: string
  status?: string
  sections?: unknown[]
  challenges: Array<{ challengeId: string; type: string; options?: string[] | null; grid?: SmokeGrid | null }>
}

/** `POST /practice/challenges/:id/answer`: the verdict, and what it shows once the answer is on record. */
export type SmokeVerdict = {
  attemptId?: string
  challengeId?: string
  correct?: boolean
  standardAnswer?: string
  correctOptions?: number[] | null
  standardDrawing?: { points?: DrawnPoint[] } | null
}

/** The viewbox `GridDrawingInput` draws in: `CELL` units per grid step, `PAD` round the grid. */
const CELL = 40
const PAD = 30

const lessonPath = (lessonId: string) => `/practice/lessons/${lessonId}`
const answerPath = (challengeId: string) => `/practice/challenges/${challengeId}/answer`

/** The exercise on screen, by its id (`data-quote-id` on the stage's exercise column). */
export function exerciseOnStage(page: Page, challengeId: string): Locator {
  return page.locator(`[data-stage-exercise][data-quote-id="${challengeId}"]`)
}

/** The stage's one lit button: Check, then Try again or Next. */
export function primaryButton(page: Page): Locator {
  return page.locator('[data-stage-primary]')
}

/**
 * Open a lesson on the practice stage by its address, `/chapter/:unitId/:lessonId`,
 * and step past its explanation cards if it has any (#692). Returns the lesson
 * as the page read it.
 */
export async function openLesson(page: Page, unitId: string, lessonId: string): Promise<SmokeLesson> {
  const read = page.waitForResponse(
    (response) =>
      response.request().method() === 'GET' && isApiUrl(response.url()) && pathOf(response.url()) === lessonPath(lessonId),
    { timeout: 30_000 },
  )
  await page.goto(`/chapter/${unitId}/${lessonId}`)
  const response = await read
  expect(response.status(), `GET ${lessonPath(lessonId)}`).toBe(200)
  const lesson = (await response.json()) as SmokeLesson

  const cards = page.locator('[data-stage-cards]')
  const exercise = page.locator('[data-stage-exercise]')
  await expect(cards.or(exercise).first(), 'the stage shows the lesson').toBeVisible({ timeout: 30_000 })
  if (await cards.isVisible()) {
    await primaryButton(page).click()
    await expect(exercise).toBeVisible()
  }
  return lesson
}

/** One hotspot of the question's figure: `data-choice="A"` is the first option. */
export function hotspot(stage: Locator, option: number): Locator {
  const letter = String.fromCharCode(65 + option)
  return stage.locator(`[data-exercise-figure="question"][data-hotspots] [data-choice="${letter}"]`)
}

/** The same option in the list under the figure. */
export function optionCheckbox(stage: Locator, option: number): Locator {
  return stage.locator('form input[type="checkbox"]').nth(option)
}

/**
 * Pick an option by clicking its hotspot in the figure, on the hotspot's own
 * drawing (its first shape), and see it picked there and in the list: both
 * read the one answer.
 */
export async function pickInFigure(stage: Locator, option: number): Promise<void> {
  const spot = hotspot(stage, option)
  await expect(spot, `hotspot ${option} is a checkbox`).toHaveAttribute('role', 'checkbox')
  await spot.locator(':scope > *').first().click()
  await expect(spot, `hotspot ${option} is picked`).toHaveAttribute('aria-checked', 'true')
  await expect(optionCheckbox(stage, option), `option ${option} is picked in the list too`).toBeChecked()
}

/** Where a grid point is on the grid's drawing, in the drawing's own units. */
function gridUnits(grid: SmokeGrid, x: number, y: number) {
  const columns = Math.round((grid.xMax - grid.xMin) / grid.step) + 1
  const rows = Math.round((grid.yMax - grid.yMin) / grid.step) + 1
  return {
    width: (columns - 1) * CELL + PAD * 2,
    height: (rows - 1) * CELL + PAD * 2,
    cx: PAD + ((x - grid.xMin) / grid.step) * CELL,
    cy: PAD + ((grid.yMax - y) / grid.step) * CELL,
  }
}

/**
 * Put one point on the grid with a click on its grid point, in Point mode,
 * and see it drawn there under the name the exercise asks for next.
 */
export async function placePoint(stage: Locator, grid: SmokeGrid, point: DrawnPoint): Promise<void> {
  await expect(stage.locator('[data-grid-mode="point"]'), 'the grid is in Point mode').toHaveAttribute('aria-pressed', 'true')
  const drawing = stage.locator('[data-grid-surface] svg')
  const box = await drawing.boundingBox()
  if (!box) throw new Error('the grid is not on screen')
  const { width, height, cx, cy } = gridUnits(grid, point.x, point.y)
  await drawing.click({ position: { x: (cx / width) * box.width, y: (cy / height) * box.height } })
  const placed = stage.locator(`[data-grid-surface] [data-grid-point="${point.label}"][data-grid-point-own]`)
  await expect(placed, `point ${point.label} is drawn`).toHaveCount(1)
  const dot = placed.locator('circle').last()
  await expect(dot, `point ${point.label} is at x=${point.x}`).toHaveAttribute('cx', String(cx))
  await expect(dot, `point ${point.label} is at y=${point.y}`).toHaveAttribute('cy', String(cy))
}

/**
 * Press Check and wait for the backend's verdict on this exercise. Returns
 * the answer as the page sent it, the status and the verdict.
 */
export async function checkAnswer(
  page: Page,
  challengeId: string,
): Promise<{ sent: unknown; status: number; verdict: SmokeVerdict | null }> {
  const button = primaryButton(page)
  await expect(button, 'the lit button is Check').toHaveText(anyLanguage('chapter', 'stage.check'))
  await expect(button).toBeEnabled()
  const answered = page.waitForResponse(
    (response: Response) =>
      response.request().method() === 'POST' && isApiUrl(response.url()) && pathOf(response.url()) === answerPath(challengeId),
    { timeout: 30_000 },
  )
  await button.click()
  const response = await answered
  const sent = (response.request().postDataJSON() as { answer?: unknown } | null)?.answer
  const verdict = (await response.json().catch(() => null)) as SmokeVerdict | null
  return { sent, status: response.status(), verdict }
}

/** The verdict the stage shows under the answer: the feedback card, and its heading in the app's words. */
export async function expectVerdictOnScreen(page: Page, correct: boolean): Promise<void> {
  const feedback = page.locator(`[data-stage-feedback="${correct ? 'correct' : 'wrong'}"]`)
  await expect(feedback, `the stage says the answer was ${correct ? 'right' : 'wrong'}`).toBeVisible()
  await expect(feedback.locator('p').first()).toHaveText(anyLanguage('chapter', correct ? 'stage.correct' : 'stage.notQuite'))
  // Right leads on (Next question, or Finish lesson on the last); wrong offers the same exercise again.
  await expect(primaryButton(page)).toHaveText(
    correct
      ? new RegExp(`${anyLanguage('chapter', 'stage.next').source}|${anyLanguage('chapter', 'stage.finish').source}`)
      : anyLanguage('chapter', 'stage.tryAgain'),
  )
}

/** After a wrong answer: Try again, which empties the answer and opens it again. */
export async function tryAgain(page: Page): Promise<void> {
  await expect(primaryButton(page)).toHaveText(anyLanguage('chapter', 'stage.tryAgain'))
  await primaryButton(page).click()
  await expect(page.locator('[data-stage-feedback]'), 'the verdict is gone').toHaveCount(0)
}
