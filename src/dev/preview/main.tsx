/*
 * The design preview (#115): the real app's routes, providers and shell with
 * a demo student signed in and no backend. Dev server only; see
 * docs/agents/design-preview.md.
 *
 *   /src/dev/preview.html?surface=map&points=1000
 *   /src/dev/preview.html?path=/chapter/demo-sine-cosine&lang=de
 *
 * `surface` is one of `surfaces.ts`; `path` opens any route instead;
 * `points` (10 / 1000 / 2000) sizes the star map; `lang` (de / en / fr / it)
 * the language; `tier` (simple / full) the interface tier the demo student
 * chose (ADR 0009); `longNames=1` gives the star map's nebulae long names, to
 * check labels; `newcomer=1` gives the sky of a student who has not started
 * anything, to see the first landing; `languageFirst=1` an account that never
 * stored a language, to see the language first (#627); `guide=fresh` the
 * home's galaxy lines not seen yet (without it they count as seen), nor the contextual
 * tips (`tips=fresh` for those alone); `guideStage=auto` Murmi's guide never started, so it starts by itself
 * for a newcomer (without it it counts as started), `guideStage=<stage>[.<step>]` that stage of it, at that step (#787);
 * `stuckAfter=<seconds>` shortens the
 * minute before the practice stage's "stuck?" tip; `fresh=1` forgets what the demo backend kept in this tab
 * (completed lessons, the lighting and its acknowledgement, #51, and Ask's
 * messages); `role=teacher`, `classroom=` and `mic=` set up the virtual
 * classroom (#696, see `classroom.ts`); `voice=on`, `voiceFails=`, `mic=` and
 * `role=parent` voice questions and the parent's switch for them (#697, see `voice.ts`); `unlock=1` a star
 * of Lines, angles, triangles and circles lit just now, to see the stars it unlocks light up (card 137,
 * the `lighting-unlock` surface); `motion=full` or
 * `motion=reduced` answer `prefers-reduced-motion` that way whatever the system says, to see the star
 * map's motion (the unlock moment, the breathing star, card 137) on a machine set to reduce it, or
 * its still look on one that is not. Moving around inside the page writes the route back to `path` (with
 * `signedIn=0` once signed out, and `lang` once the language changes), so a
 * reload stays where it was -- also back on the surface's own route.
 *
 * Order matters: storage is isolated, the runtime config registered and the
 * network intercepted before anything of the app is imported, because the
 * app reads its configuration and storage while its modules load.
 *
 * Not a product screen, so its own words are not translated.
 */
import { API_ORIGIN, installInterception } from '@/dev/preview/interception'
import { isolateStorage } from '@/dev/preview/storage'
import { starCountFrom, surfaceById, SURFACES } from '@/dev/preview/surfaces'
import { registerDevelopmentRuntimeConfig } from '@/lib/runtimeConfig'

const params = new URLSearchParams(window.location.search)
const surface = surfaceById(params.get('surface')) ?? (params.get('path') ? undefined : SURFACES[1])
const points = starCountFrom(params.get('points'))
const path = params.get('path') ?? surface?.path(points) ?? '/'
const signedIn = params.has('signedIn') ? params.get('signedIn') !== '0' : (surface?.signedIn ?? true)
const language = params.get('lang')
const longNames = params.get('longNames') === '1'
// `newcomer=kb`: the newcomer on the knowledge base's own constellations, where the carousel's cards have "Start".
const knowledgeBaseNewcomer = params.get('newcomer') === 'kb' || (params.get('newcomer') === null && surface?.sky === 'knowledge-base')
const newcomer = params.get('newcomer') === '1' || knowledgeBaseNewcomer || surface?.demo === 'newcomer' || surface?.demo === 'first-lit'
const aboutYouLater = params.get('aboutYou') === 'later' || surface?.aboutYou === 'later'
const languageFirst = params.get('languageFirst') === '1' || surface?.languageFirst === true
const guideFresh = params.get('guide') === 'fresh' || surface?.guide === 'fresh'
// The star map's contextual tips not seen yet, and nothing else of the guide (`ContextTips.tsx`).
const tipsFresh = guideFresh || params.get('tips') === 'fresh'
// Murmi's guide (#787): never started, or a stage started once a screen that shows it is up.
const guideStage = params.get('guideStage') ?? surface?.guideStage ?? null
// The demo backend from its opening state: `fresh=1`, or a surface that needs it (#747).
const fresh = params.get('fresh') === '1' || surface?.fresh === true
// The practice stage's "stuck?" minute, shortened (read by `StageAskTip` from the address).
const stuckAfter = !params.has('stuckAfter') && surface?.stuckAfter ? surface.stuckAfter : null
const unlock = params.get('unlock') === '1' || surface?.unlock === true
// Kept in the address: once the page moves, `path` replaces the surface, and a reload stays a newcomer's.
if ((newcomer && !params.has('newcomer')) || (aboutYouLater && !params.has('aboutYou')) || (languageFirst && !params.has('languageFirst')) || (guideFresh && !params.has('guide')) || (guideStage && !params.has('guideStage')) || stuckAfter !== null || (unlock && !params.has('unlock'))) {
  const url = new URL(window.location.href)
  if (newcomer) url.searchParams.set('newcomer', knowledgeBaseNewcomer ? 'kb' : '1')
  if (guideFresh) url.searchParams.set('guide', 'fresh')
  if (guideStage) url.searchParams.set('guideStage', guideStage)
  if (aboutYouLater) url.searchParams.set('aboutYou', 'later')
  if (languageFirst) url.searchParams.set('languageFirst', '1')
  if (stuckAfter !== null) url.searchParams.set('stuckAfter', String(stuckAfter))
  if (unlock) url.searchParams.set('unlock', '1')
  window.history.replaceState(null, '', url)
}

// `motion=full` / `motion=reduced`: prefers-reduced-motion answered as asked, before the app reads it.
const motion = params.get('motion')
if (motion === 'full' || motion === 'reduced') {
  const systemMatch = window.matchMedia.bind(window)
  window.matchMedia = (query: string) => {
    const list = systemMatch(query)
    if (!query.includes('prefers-reduced-motion')) return list
    const matches = (motion === 'reduced') === /:\s*reduce\s*\)/.test(query)
    return new Proxy(list, {
      get: (target, key) => {
        if (key === 'matches') return matches
        const value: unknown = Reflect.get(target, key)
        return typeof value === 'function' ? value.bind(target) : value
      },
    })
  }
}

// For the screenshot script and the comparison page: what there is to open.
;(window as Window & { __stoaPreviewSurfaces?: unknown }).__stoaPreviewSurfaces = SURFACES.map(
  ({ id, label, stars, pending }) => ({ id, label, stars, pending: pending ?? null }),
)

isolateStorage()
registerDevelopmentRuntimeConfig(API_ORIGIN, window.location.origin)

async function start() {
  await installInterception()
  const { LANGUAGE_STORAGE_KEY, isSupportedLanguage } = await import('@/i18n/languages')
  if (language && isSupportedLanguage(language)) localStorage.setItem(LANGUAGE_STORAGE_KEY, language)
  const [, { default: i18n, i18nReady }, { demo, setDemoLanguage, resetDemoServer, startAsNewcomer, forgetDemoLanguage, finishDemoKnowledgePoint, makeReviewDue, makeReviewScheduled, saveDemoProfile, startOnKnowledgeBase }] = await Promise.all([
    import('../../index.css'),
    import('@/i18n'),
    import('@/dev/preview/demoSource'),
  ])
  // The page's language loads before it is read (#414).
  await i18nReady
  // The demo account reads in the page's language, so `/auth/me` does not switch it back.
  const reading = i18n.resolvedLanguage ?? i18n.language
  setDemoLanguage(isSupportedLanguage(reading) ? reading : 'en')
  if (fresh) resetDemoServer()
  {
    // The demo student's tier as on a return visit, so the preview does not open in the other one until the profile is read (#903).
    const [{ rememberTier }, { demoProfileNow }, { DEMO_STUDENT_ID }] = await Promise.all([
      import('@/features/interfaceTier/interfaceTier'),
      import('@/dev/preview/demoSource'),
      import('@/dev/demo/data/student'),
    ])
    rememberTier(DEMO_STUDENT_ID, demoProfileNow())
  }
  if (newcomer) startAsNewcomer(fresh)
  if (knowledgeBaseNewcomer) startOnKnowledgeBase()
  // A newcomer whose profile already says the year group (and mathematics): "About you" does not ask.
  if (surface?.grade) saveDemoProfile({ grade: surface.grade, primarySubjects: ['math'] })
  if (languageFirst) forgetDemoLanguage(fresh)
  if (aboutYouLater) {
    // "About you" put off in this tab (#591), as its "Later" leaves it: the page's storage is the preview's own.
    const [{ putAboutYouOff }, { DEMO_STUDENT_ID }] = await Promise.all([
      import('@/features/starmap/onboarding/useAboutYou'),
      import('@/dev/demo/data/student'),
    ])
    putAboutYouOff(DEMO_STUDENT_ID)
  }
  // For a scripted walk-through (scripts/record-onboarding.mjs): the demo knowledge point's lessons
  // done at once, as finishing them on the page would leave the demo backend.
  ;(window as Window & { __stoaPreviewDemo?: unknown }).__stoaPreviewDemo = { finishDemoKnowledgePoint }
  {
    // The home's galaxy shown to a newcomer and its line after the first star lit: seen, unless the surface asks for them.
    const [{ onceKey }, { DEMO_STUDENT_ID }] = await Promise.all([import('@/features/starmap/onboarding/shownOnce'), import('@/dev/demo/data/student')])
    for (const hint of ['galaxyReveal', 'galaxyBrighter'] as const) {
      if (guideFresh) localStorage.removeItem(onceKey(hint, DEMO_STUDENT_ID))
      else localStorage.setItem(onceKey(hint, DEMO_STUDENT_ID), '1')
    }
    // The contextual tips: with `guide=fresh`, or `tips=fresh` on their own.
    for (const hint of ['prerequisitesTip', 'reviewTip'] as const) {
      if (tipsFresh) localStorage.removeItem(onceKey(hint, DEMO_STUDENT_ID))
      else localStorage.setItem(onceKey(hint, DEMO_STUDENT_ID), '1')
    }
    // Back after the first star lit (the home's step 8): the galaxy was shown, its line not yet.
    if (surface?.firstStarLit) {
      localStorage.setItem(onceKey('galaxyReveal', DEMO_STUDENT_ID), '1')
      localStorage.removeItem(onceKey('galaxyBrighter', DEMO_STUDENT_ID))
    }
  }
  {
    // Murmi's guide (#787): started already, unless `guideStage` asks for it.
    const [{ guideKey }, { GUIDE_STAGE_IDS, stageOf }, { useGuideStore }, { DEMO_STUDENT_ID }] = await Promise.all([
      import('@/features/guide/guideProgress'),
      import('@/features/guide/guideModel'),
      import('@/store/guideStore'),
      import('@/dev/demo/data/student'),
    ])
    if (guideStage === 'auto') localStorage.removeItem(guideKey(DEMO_STUDENT_ID))
    else localStorage.setItem(guideKey(DEMO_STUDENT_ID), JSON.stringify({ done: [], started: true, resume: null }))
    const [stageName, stepName] = (guideStage ?? '').split('.')
    const stage = GUIDE_STAGE_IDS.find((id) => id === stageName)
    if (stage) {
      const index = Math.max(0, stageOf(stage).steps.findIndex((step) => step.id === stepName))
      const stop = useGuideStore.subscribe((state) => {
        if (state.ownerId === null) return
        stop()
        queueMicrotask(() => useGuideStore.getState().dispatch({ type: 'start', stage, index }))
      })
    }
  }
  {
    // Murmi's lighthouse panel on the star map opens by itself once: seen, unless `guide=fresh` or `lighthouseGuide=fresh`.
    const { GUIDE_SEEN_KEY } = await import('@/features/starmap/lighthouse/LighthousePanel')
    if (guideFresh || new URLSearchParams(window.location.search).get('lighthouseGuide') === 'fresh') localStorage.removeItem(GUIDE_SEEN_KEY)
    else localStorage.setItem(GUIDE_SEEN_KEY, '1')
  }
  // `first-lit`: a newcomer's sky with the demo knowledge point's lessons all done -- the first star lit.
  if (surface?.demo === 'demo-point-finished' || surface?.demo === 'first-lit' || surface?.firstStarLit) finishDemoKnowledgePoint()
  if (surface?.demo === 'review-due') makeReviewDue()
  if (surface?.demo === 'review-scheduled') makeReviewScheduled()

  const [{ StrictMode, Suspense }, { createRoot }, { MemoryRouter }] = await Promise.all([
    import('react'),
    import('react-dom/client'),
    import('react-router-dom'),
  ])
  const [
    { AppProviders },
    { AppRoutes },
    { AuthBootstrap },
    { RouteArrival },
    { PassageHost },
    { PageSkeleton },
    { useAuthStore },
    { PreviewChrome },
    { PreviewLighting },
    { KnowledgeMapSourceProvider },
    { ClassroomVoiceProvider },
    { demoTeacher, previewAsTeacher, previewVoiceConnector },
    { demoParentNow, installPreviewMicrophone, previewAsParent },
  ] =
    await Promise.all([
      import('@/app/providers/AppProviders'),
      import('@/app/router/AppRoutes'),
      import('@/app/router/AuthBootstrap'),
      import('@/app/router/RouteArrival'),
      import('@/motion'),
      import('@/components/common/PageSkeleton'),
      import('@/store/authStore'),
      import('@/dev/preview/PreviewChrome'),
      import('@/dev/preview/lighting'),
      import('@/features/starmap/readModelSource'),
      import('@/features/classroom/classroomVoice'),
      import('@/dev/preview/classroom'),
      import('@/dev/preview/voice'),
    ])
  // Voice questions (#697): a stand-in microphone, unless `mic=real`.
  installPreviewMicrophone()

  // Signed in the way the login form leaves it: a token in the store, the
  // account read back from `/auth/me` by the real AuthBootstrap.
  useAuthStore.setState(
    signedIn
      ? { user: previewAsTeacher() ? demoTeacher : previewAsParent() ? demoParentNow() : demo().demoStudent, accessToken: 'design-preview', isAuthenticated: true }
      : { user: null, accessToken: null, isAuthenticated: false },
  )

  const root = document.getElementById('root')
  if (!root) return
  createRoot(root).render(
    <StrictMode>
      <AppProviders>
        <PreviewLighting longNames={longNames} newcomer={newcomer && !knowledgeBaseNewcomer}>
          <MemoryRouter initialEntries={[path]}>
            <AuthBootstrap />
            <PreviewChrome initialPath={path} open={surface?.open} focus={surface?.focus} pending={surface?.pending} readyWhen={surface?.readyWhen} />
            {/* The star map reads the demo backend through the production source, as AppRouter mounts it (#747);
              * it yields to PreviewLighting's own sky under `newcomer` / `longNames`. */}
            <KnowledgeMapSourceProvider>
              <PassageHost>
                <RouteArrival>
                  <Suspense fallback={<PageSkeleton rows={4} />}>
                    {/* The classroom's voice is a stand-in here: nothing joins a real room (#696). */}
                    <ClassroomVoiceProvider value={previewVoiceConnector}>
                      <AppRoutes />
                    </ClassroomVoiceProvider>
                  </Suspense>
                </RouteArrival>
              </PassageHost>
            </KnowledgeMapSourceProvider>
          </MemoryRouter>
        </PreviewLighting>
      </AppProviders>
    </StrictMode>,
  )
}

void start()
