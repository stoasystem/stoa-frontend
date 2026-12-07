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
 * the language; `longNames=1` gives the star map's nebulae long names, to
 * check labels; `newcomer=1` gives the sky of a student who has not started
 * anything, to see the first landing; `languageFirst=1` an account that never
 * stored a language, to see the language first (#627); `guide=fresh` the
 * star clusters' hint and the route scene's tour not seen yet (#747), nor the
 * zoom hint's lines (#756), nor a newcomer's map tour (#787; without it all count as seen); `hoverCluster=<id>`
 * holds one cluster's route ring on as if hovered (#787); `fresh=1` forgets what the demo backend kept in this tab
 * (completed lessons, the lighting and its acknowledgement, #51, and Ask's
 * messages); `role=teacher`, `classroom=` and `mic=` set up the virtual
 * classroom (#696, see `classroom.ts`); `voice=on`, `voiceFails=`, `mic=` and
 * `role=parent` voice questions and the parent's switch for them (#697, see `voice.ts`). Moving around inside the page writes the route back to `path` (with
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
const newcomer = params.get('newcomer') === '1' || surface?.demo === 'newcomer'
const aboutYouLater = params.get('aboutYou') === 'later' || surface?.aboutYou === 'later'
const languageFirst = params.get('languageFirst') === '1' || surface?.languageFirst === true
// `fresh`: every guide unseen; `toured`: the same, but the map tour already walked (#787).
const guideAsked = params.get('guide') ?? surface?.guide
const guide = guideAsked === 'fresh' || guideAsked === 'toured' ? guideAsked : null
const guideFresh = guide !== null
// The demo backend from its opening state: `fresh=1`, or a surface that needs it (#747).
const fresh = params.get('fresh') === '1' || surface?.fresh === true
// Kept in the address: once the page moves, `path` replaces the surface, and a reload stays a newcomer's.
if ((newcomer && !params.has('newcomer')) || (aboutYouLater && !params.has('aboutYou')) || (languageFirst && !params.has('languageFirst')) || (guideFresh && !params.has('guide'))) {
  const url = new URL(window.location.href)
  if (newcomer) url.searchParams.set('newcomer', '1')
  if (guide) url.searchParams.set('guide', guide)
  if (aboutYouLater) url.searchParams.set('aboutYou', 'later')
  if (languageFirst) url.searchParams.set('languageFirst', '1')
  window.history.replaceState(null, '', url)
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
  const [, { default: i18n, i18nReady }, { demo, setDemoLanguage, resetDemoServer, startAsNewcomer, forgetDemoLanguage, finishDemoKnowledgePoint, makeReviewDue, makeReviewScheduled }] = await Promise.all([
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
  if (newcomer) startAsNewcomer(fresh)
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
    // The star clusters' hint and the route scene's tour (#747), the zoom hint's two lines (#756) and
    // the map tour (#787): seen, unless the surface asks for them (`toured`: all but the map tour).
    const [{ onceKey }, { DEMO_STUDENT_ID }] = await Promise.all([import('@/features/starmap/onboarding/shownOnce'), import('@/dev/demo/data/student')])
    for (const hint of ['clusterHint', 'routeTour', 'zoomHintFar', 'zoomHintNear', 'mapTour'] as const) {
      if (guideFresh && !(guide === 'toured' && hint === 'mapTour')) localStorage.removeItem(onceKey(hint, DEMO_STUDENT_ID))
      else localStorage.setItem(onceKey(hint, DEMO_STUDENT_ID), '1')
    }
  }
  {
    // The star map's route rings (#787): `hoverCluster=<cluster id>` holds one cluster's ring on, as if
    // the mouse were over it, for a screenshot.
    const { setPreviewHeldCluster } = await import('@/features/starmap/routeRings/routeRule')
    setPreviewHeldCluster(params.get('hoverCluster'))
  }
  if (surface?.demo === 'demo-point-finished') finishDemoKnowledgePoint()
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
        <PreviewLighting longNames={longNames} newcomer={newcomer}>
          <MemoryRouter initialEntries={[path]}>
            <AuthBootstrap />
            <PreviewChrome initialPath={path} open={surface?.open} focus={surface?.focus} pending={surface?.pending} readyWhen={surface?.readyWhen} />
            {/* The star map reads the demo backend through the production source, as AppRouter mounts it (#747);
              * it yields to PreviewLighting's own sky under `newcomer` / `longNames`. */}
            <KnowledgeMapSourceProvider>
              <RouteArrival>
                <Suspense fallback={<PageSkeleton rows={4} />}>
                  {/* The classroom's voice is a stand-in here: nothing joins a real room (#696). */}
                  <ClassroomVoiceProvider value={previewVoiceConnector}>
                    <AppRoutes />
                  </ClassroomVoiceProvider>
                </Suspense>
              </RouteArrival>
            </KnowledgeMapSourceProvider>
          </MemoryRouter>
        </PreviewLighting>
      </AppProviders>
    </StrictMode>,
  )
}

void start()
