import { expect, test } from '@playwright/test'
import { contentSecurityPolicy, PRODUCTION_SOURCES } from '../../scripts/content-security-policy.mjs'
import { SmokeApi, servedRelease } from './api'
import { readStateFile, record } from './run'

/*
 * The smoke against the real deployment (card 077, stoasystem/stoa-backend#44).
 * The scope, the budget and how an answer is judged are decided in #27:
 * https://github.com/stoasystem/stoa-backend/issues/27#issuecomment-5846611751
 * - when it has to be run is that comment's 「频率」 section.
 *
 * It hits production, so it only finds a bad deployment after the fact; it
 * cannot stop one. It is not in CI. A person runs it after a deploy:
 *
 *   1. Confirm what is live. `curl -s https://app.stoaedu.ch/served-release.json`
 *      gives the releaseId; check against the deploy run that it is the release
 *      you mean. Item 8 needs the frontend at 5899088 or later (#49).
 *   2. Record the five functions (read-only AWS, by hand):
 *        tests/smoke/record-lambda-versions.sh <deploy-run> <backend-commit> <artifact>
 *   3. Run, from the repository root:
 *        STOA_SMOKE_PASSWORD=... STOA_SMOKE_EXPECT_RELEASE_ID=<releaseId or a prefix> \
 *          npm run test:smoke
 *      Only the items a change touches: `-- --grep @item3` (tags below). The
 *      grep is a regular expression, so `@item1` also picks items 11-14: write
 *      `-- --grep "@item1\b"` for item 1 alone. The
 *      `offline` project always runs first; `-- --project=offline` runs only it.
 *      Item 7 means something only after Monday's 06:00 Zurich report run.
 *   4. Read .smoke/runs/<runId>.json. Every entry with `needsHumanConfirmation`
 *      is an AI answer, and #27 has a person confirm each one: is it in the
 *      right language, does it actually explain rather than refuse, and does
 *      the out-of-curriculum answer give an example or an analogy. That goes
 *      on #44 with the run's versions, linked to #27's log baseline.
 *      "The right language" for item 3 is the question's, German, although
 *      student@'s account language (and so the browser's header) is English:
 *      decided 2026-11-12, at odds with #27's "the header decides", and
 *      waiting on the backend to confirm. Item 2 is still judged by its header.
 *
 * Files run in name order on one worker, never retried:
 *   01 preflight  release, function versions, the two student profiles    read-only
 *   02 read-only  roles sign in, admin console, item 1, 9 (404 control), 6, 7,
 *                 16 (a subject's map: the learning network, network=0 the old map)
 *   02 teacher    items 11-14, the teacher side of 2026-11-20, read only
 *   03 figures    item 15: student@ answers one choose-several figure and one
 *                 grid drawing on the practice stage (#780); no model
 *                 only with STOA_SMOKE_FIGURE_ANSWERS=1: it leaves answers
 *   03 teacher    items 11-13 (help, assign, draft; no model), 14 (one question)
 *                 only with STOA_SMOKE_TEACHER_WRITES=1, until confirmed    1 generation
 *   03 writes     item 5 (no model), 4 (PDF), 2 (E03), 3 (E01 x2)         3 generations
 *   04 logout     item 8, last, because it revokes every parent@ session
 * Item 10 is the removal of the old `3x + 5 = 20` question; item 3 replaces it.
 * So the items added after #27 start at 11: 11 the two ways of asking a teacher,
 * 12 assigning practice, 13 exercise drafts, 14 common mistakes under an answer,
 * 15 the figure exercises of 2026-11-30 on the student's screen (`@item15`),
 * 16 the learning network as a subject's map since #835 (`@item16`): the old
 * map stands in while the backend sends no zones; run it after every deploy
 * that touches the map until the trial is over and the switch is gone.
 * Item 5's hint needs #154 live (frontend 5778408 or later).
 *
 * Generation budget: three requests in a normal run (items 2 and 3), four with
 * item 14 switched on, at most five per run counting any repeat; run.ts
 * refuses the sixth.
 */

const FUNCTIONS = [
  'stoa-api',
  'stoa-weekly-report',
  'stoa-dispatch-reconciler',
  'stoa-account-deletion',
  'stoa-conversation-generation',
]

test.describe('preflight', { tag: ['@preflight', '@readonly'] }, () => {
  test('the served release is the one that was confirmed', async ({ request, baseURL }, testInfo) => {
    const served = await servedRelease(request, baseURL!)
    const expected = process.env.STOA_SMOKE_EXPECT_RELEASE_ID
    await record(testInfo, 'preflight-release', {
      baseURL,
      environment: served.environment,
      release: served.release,
      confirmedAgainst: expected ?? null,
    })
    expect(served.release.releaseId, 'served-release.json names a release').toMatch(/^[0-9a-f]{16,}$/)
    if (expected) {
      expect(served.release.releaseId, 'the release confirmed against the deploy run').toMatch(
        new RegExp(`^${expected.toLowerCase()}`),
      )
    } else {
      testInfo.annotations.push({
        type: 'unconfirmed',
        description: 'STOA_SMOKE_EXPECT_RELEASE_ID is not set: the served release was recorded, not checked',
      })
    }
  })

  // CloudFront sends the policy (stoa-infra); this repository holds it (#533).
  // Report-only until the reports are read and it is switched to enforced;
  // either way it is the one in scripts/content-security-policy.mjs.
  test('the page is sent with the content security policy', async ({ request, baseURL }, testInfo) => {
    const response = await request.get(`${baseURL}/`)
    const headers = response.headers()
    const enforced = headers['content-security-policy'] ?? null
    const reportOnly = headers['content-security-policy-report-only'] ?? null
    await record(testInfo, 'preflight-content-security-policy', { baseURL, enforced, reportOnly })
    expect(enforced ?? reportOnly, 'a Content-Security-Policy(-Report-Only) header').toBe(
      contentSecurityPolicy(PRODUCTION_SOURCES),
    )
  })

  test('the five functions were recorded for this run', async ({ baseURL }, testInfo) => {
    type Versions = {
      recordedAt?: string
      deployRun?: string
      backendCommit?: string
      artifact?: string
      functions?: Record<string, { version?: string; codeSha256?: string }>
    }
    const versions = readStateFile<Versions>('lambda-versions.json')
    expect(
      versions,
      'no .smoke/lambda-versions.json: run tests/smoke/record-lambda-versions.sh first (#27, 频率)',
    ).not.toBeNull()
    await record(testInfo, 'preflight-functions', { baseURL, ...versions })
    const age = Date.now() - Date.parse(versions?.recordedAt ?? '')
    expect(age, 'lambda-versions.json is from before this run; record it again').toBeLessThan(12 * 3600_000)
    for (const field of ['deployRun', 'backendCommit', 'artifact'] as const) {
      expect(versions?.[field], `lambda-versions.json names the ${field}`).toBeTruthy()
    }
    for (const name of FUNCTIONS) {
      const entry = versions?.functions?.[name]
      expect(entry?.version, `${name}: alias target version`).toMatch(/^\d+$/)
      expect(entry?.codeSha256, `${name}: CodeSha256`).toMatch(/^[A-Za-z0-9+/]{43}=$/)
    }
  })

  test('student@ is Grade 6 with math and physics (#50)', async ({ request, baseURL }, testInfo) => {
    const api = await SmokeApi.signIn(request, baseURL!, 'student')
    const { body } = await api.call<{ grade: string; primarySubjects: string[] }>('GET', '/students/me/profile', {
      expect: 200,
    })
    await record(testInfo, 'preflight-student-profile', { grade: body.grade, primarySubjects: body.primarySubjects })
    expect(body.grade, 'student@ grade').toMatch(/(^|\D)6(\D|$)/)
    expect(body.primarySubjects, 'student@ subjects').toEqual(expect.arrayContaining(['math', 'physics']))
  })

  test('agent@\'s grade, which item 5 keeps blank (#50, #154)', async ({ request, baseURL }, testInfo) => {
    const api = await SmokeApi.signIn(request, baseURL!, 'agent')
    const { body } = await api.call<{ grade: string | null }>('GET', '/students/me/profile', { expect: 200 })
    await record(testInfo, 'preflight-agent-profile', { grade: body.grade })
  })
})
