import { expect, test } from '@playwright/test'
import {
  checkAnswer,
  exerciseOnStage,
  expectVerdictOnScreen,
  hotspot,
  openLesson,
  optionCheckbox,
  pickInFigure,
  placePoint,
  tryAgain,
  type DrawnPoint,
} from './figures'
import { expectApiClean, signIn, watchApiFailures, watchPageErrors, type ExpectedApiFailure } from './helpers'
import { record } from './run'

// Item 15 (#780): the figure exercises published on 2026-11-30
// (stoasystem/stoa-backend#596, 19 "choose several" exercises with hotspots;
// #597, 12 grid drawings), walked on the student's own screen: student@ opens
// one of each on the practice stage, answers in the figure, presses Check and
// reads the verdict the page shows. No model is asked.
//
// Writes, on student@ only, and nothing is cleaned up (#27, 原则): every run
// leaves three practice answers (one wrong, two right). The backend judges
// each answer afresh and keeps no count of them, and the lesson always hands
// over every exercise in its own order, so the tenth run reads as the first.
// Neither lesson is finished (Next and Finish are never pressed), so no lesson
// is marked done by this. What the answers do change for the account is in
// the pull request that added this file.
//
// Only with `STOA_SMOKE_FIGURE_ANSWERS=1` (the owner's decision of 2026-11-30):
// each run adds an entry to student@'s wrong answers, two cards to their
// review queue, an activity to the linked parent's dashboard and weekly
// report, and a wrong answer to the exercise's statistics, and nothing can
// take one student's answers back. So a full smoke run skips this item; it is
// run by name after figure exercises are published or their controls change:
//
//   STOA_SMOKE_FIGURE_ANSWERS=1 npm run test:smoke -- --grep "@item15"
//
// The answers are the manifests' in stoasystem/stoa-backend, copied here
// because the smoke cannot read that repository when it runs:
//   tests/fixtures/zap_figure_batch3_596.json   first lesson, first exercise:
//     options $P$ $Q$ $R$ $S$ $T$ $U$, correctOptions [3, 4] (S and T)
//   tests/fixtures/zap_grid_drawing_597.json    first lesson, first exercise:
//     solutions[0].points K(3|7), L(8|2), M(6|9); the grid names them K, L, M
// A lesson's id is the manifest's publicLessonId and an exercise's its
// exerciseId, as published. If an exercise is revised, change it here too.

const ENABLED = process.env.STOA_SMOKE_FIGURE_ANSWERS === '1'

const CHOOSE_SEVERAL = {
  unitId: 'geometrie-strecken-geraden-senkrechte-und-parallelen',
  lessonId: 'geometrie-strecken-geraden-senkrechte-und-parallelen--darstellen--zap-1',
  challengeId: 'kb-zap-stoa-zap1-2023-5a-v1',
  optionCount: 6,
  /** R alone: inside the circle round K, but nearer the harbour. */
  wrong: [2],
  correct: [3, 4],
}

const GRID_DRAWING = {
  unitId: 'geometrie-lage-richtung-und-koordinaten',
  lessonId: 'geometrie-lage-richtung-und-koordinaten--darstellen--zap-2',
  challengeId: 'kb-zap-stoa-zap1-2024-2a-v1',
  points: [
    { label: 'K', x: 3, y: 7 },
    { label: 'L', x: 8, y: 2 },
    { label: 'M', x: 6, y: 9 },
  ] satisfies DrawnPoint[],
}

// With an Ask conversation open beside the stage, Ask reads its teacher-help
// request once; nobody escalated it, and the backend documents that 404.
const ASK_BESIDE_THE_STAGE: ExpectedApiFailure[] = [
  {
    method: 'GET',
    path: /\/teacher-help\/conversations\/[^/]+\/request$/,
    status: 404,
    why: 'no teacher help was asked for',
    optional: true,
  },
]

test.describe('item 15: figure exercises on the practice stage (#780)', { tag: ['@item15'] }, () => {
  test.skip(!ENABLED, 'STOA_SMOKE_FIGURE_ANSWERS is not 1: item 15 leaves answers on student@ and runs only when asked for')

  test('item 15: a choose-several figure is judged wrong, then right, from its hotspots (#743)', {
    tag: ['@item15', '@browser'],
  }, async ({ page }, testInfo) => {
    const failures = watchApiFailures(page)
    const errors = watchPageErrors(page)
    const { unitId, lessonId, challengeId, optionCount, wrong, correct } = CHOOSE_SEVERAL

    await signIn(page, 'student')
    const lesson = await openLesson(page, unitId, lessonId)
    const first = lesson.challenges[0]
    const opened = {
      lessonId: lesson.id,
      unitId: lesson.unitId,
      lessonStatus: lesson.status ?? null,
      exercises: lesson.challenges.length,
      first: first ? { challengeId: first.challengeId, type: first.type, options: first.options ?? null } : null,
    }
    if (first?.challengeId !== challengeId || first?.type !== 'multi_select' || first?.options?.length !== optionCount) {
      await record(testInfo, 'item15-choose-several', { opened })
    }
    expect(first?.challengeId, 'the lesson opens on the exercise this item answers').toBe(challengeId)
    expect(first?.type, 'it is a choose-several exercise').toBe('multi_select')
    expect(first?.options, 'its options').toHaveLength(optionCount)

    const stage = exerciseOnStage(page, challengeId)
    await expect(stage, 'the exercise is on the stage').toBeVisible()
    await expect(
      stage.locator('[data-exercise-figure="question"][data-hotspots] [data-choice][role="checkbox"]'),
      'one hotspot in the figure for each option',
    ).toHaveCount(optionCount)

    // A wrong set first.
    for (const option of wrong) await pickInFigure(stage, option)
    const judgedWrong = await checkAnswer(page, challengeId)
    const wrongAttempt = {
      sent: judgedWrong.sent,
      status: judgedWrong.status,
      correct: judgedWrong.verdict?.correct ?? null,
      attemptId: judgedWrong.verdict?.attemptId ?? null,
      correctOptions: judgedWrong.verdict?.correctOptions ?? null,
    }
    // Written before the checks, so a failure still leaves what was seen.
    await record(testInfo, 'item15-choose-several-wrong', { opened, attempt: wrongAttempt })
    expect(judgedWrong.status, 'POST answer (the wrong set)').toBe(200)
    expect(judgedWrong.sent, 'the set the page sent').toEqual(wrong)
    expect(judgedWrong.verdict?.correct, 'the backend judges the wrong set wrong').toBe(false)
    // The receipt names the right options once the answer is on record: the
    // key in production is the manifest's, or this item is out of date.
    expect(judgedWrong.verdict?.correctOptions, 'production\'s key is the manifest\'s').toEqual(correct)
    await expectVerdictOnScreen(page, false)
    for (const option of wrong) {
      await expect(hotspot(stage, option), `hotspot ${option} is drawn wrong`).toHaveAttribute('data-hotspot', 'wrong')
    }

    // The same exercise again, emptied.
    await tryAgain(page)
    for (let option = 0; option < optionCount; option += 1) {
      await expect(optionCheckbox(stage, option), `option ${option} is no longer picked`).not.toBeChecked()
    }

    // The right set.
    for (const option of correct) await pickInFigure(stage, option)
    const judgedRight = await checkAnswer(page, challengeId)
    await record(testInfo, 'item15-choose-several-right', {
      attempt: {
        sent: judgedRight.sent,
        status: judgedRight.status,
        correct: judgedRight.verdict?.correct ?? null,
        attemptId: judgedRight.verdict?.attemptId ?? null,
        correctOptions: judgedRight.verdict?.correctOptions ?? null,
      },
    })
    expect(judgedRight.status, 'POST answer (the right set)').toBe(200)
    expect(judgedRight.sent, 'the set the page sent').toEqual(correct)
    expect(judgedRight.verdict?.correct, 'the backend judges the right set right').toBe(true)
    expect(judgedRight.verdict?.attemptId, 'a second answer is a second receipt').not.toBe(judgedWrong.verdict?.attemptId)
    await expectVerdictOnScreen(page, true)
    for (const option of correct) {
      await expect(hotspot(stage, option), `hotspot ${option} is drawn right`).toHaveAttribute('data-hotspot', 'right')
    }

    expect(errors, 'uncaught page errors').toEqual([])
    await expectApiClean(failures, ASK_BESIDE_THE_STAGE)
  })

  test('item 15: a drawing on the grid is judged right (#744)', {
    tag: ['@item15', '@browser'],
  }, async ({ page }, testInfo) => {
    const failures = watchApiFailures(page)
    const errors = watchPageErrors(page)
    const { unitId, lessonId, challengeId, points } = GRID_DRAWING

    await signIn(page, 'student')
    const lesson = await openLesson(page, unitId, lessonId)
    const first = lesson.challenges[0]
    const opened = {
      lessonId: lesson.id,
      unitId: lesson.unitId,
      lessonStatus: lesson.status ?? null,
      exercises: lesson.challenges.length,
      first: first ? { challengeId: first.challengeId, type: first.type, grid: first.grid ?? null } : null,
    }
    const grid = first?.grid ?? null
    if (first?.challengeId !== challengeId || first?.type !== 'grid_drawing' || !grid) {
      await record(testInfo, 'item15-grid-drawing', { opened })
    }
    expect(first?.challengeId, 'the lesson opens on the exercise this item answers').toBe(challengeId)
    expect(first?.type, 'it is a grid drawing').toBe('grid_drawing')
    expect(grid, 'the exercise brings its grid').not.toBeNull()
    // A point is named by the next name the exercise asks for: placed in this order, they are K, L, M.
    expect(grid!.labels, 'the names the grid gives its points').toEqual(points.map((point) => point.label))

    const stage = exerciseOnStage(page, challengeId)
    await expect(stage.locator('[data-grid-drawing]'), 'the grid is on the stage').toBeVisible()
    for (const point of points) await placePoint(stage, grid!, point)
    await expect(stage.locator('[data-grid-surface] [data-grid-point-own]'), 'nothing else was drawn').toHaveCount(points.length)

    const judged = await checkAnswer(page, challengeId)
    await record(testInfo, 'item15-grid-drawing', {
      opened,
      attempt: {
        sent: judged.sent,
        status: judged.status,
        correct: judged.verdict?.correct ?? null,
        attemptId: judged.verdict?.attemptId ?? null,
        standardDrawing: judged.verdict?.standardDrawing ?? null,
      },
    })
    expect(judged.status, 'POST answer (the drawing)').toBe(200)
    expect(judged.sent, 'the drawing the page sent').toEqual({ points, segments: [], polygons: [] })
    expect(judged.verdict?.correct, 'the backend judges the drawing right').toBe(true)
    await expectVerdictOnScreen(page, true)
    await expect(stage.locator('[data-grid-surface]'), 'the grid is ringed right').toHaveAttribute('data-grid-verdict', 'right')

    expect(errors, 'uncaught page errors').toEqual([])
    await expectApiClean(failures, ASK_BESIDE_THE_STAGE)
  })
})
