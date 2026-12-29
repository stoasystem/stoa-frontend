import '@testing-library/jest-dom/vitest'
import { cleanup, configure } from '@testing-library/react'
import { afterEach, vi } from 'vitest'
import { forgetCachedSkies } from '@/lib/skyCache'
import { forgetTiers } from '@/lib/tierMemory'

// src/lib/env.ts reads runtime config at import time, so anything importing
// the API layer needs a config registered before the first module evaluates.
vi.mock('@/lib/env', () => ({
  appEnv: 'staging',
  apiMode: 'staging',
  apiBaseUrl: 'https://api.test',
  enableMSW: false,
  isDevelopment: false,
  isStaging: true,
  isProduction: false,
  isProductionFacing: false,
  enableDemoShortcuts: false,
  enableAnalytics: false,
  enableFeedback: true,
  enablePayment: false,
  enableMockCheckout: false,
  enablePublicRegister: true,
  enableTeacherHelp: true,
  enableParentReport: true,
  enableReferral: false,
  enableSupportTickets: true,
  enableDemoApi: false,
  enableRealtimeNotifications: false,
  websocketBaseUrl: '',
  allowDemoFallback: false,
  showDemoAccounts: false,
  showDemoBadges: false,
  showInternalDebug: false,
  showDemoSurfaces: false,
  showCheckoutPreview: false,
}))

// Analytics says nothing in a test (#571): `trackEvent` is a silent `vi.fn`,
// the rest of the module is its own. A test that looks at what is tracked reads
// the mock (`vi.mocked(trackEvent)`); one that sends real events, to see their
// session or ids, takes the mock away with `vi.unmock`.
vi.mock('@/services/analytics/analyticsClient', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/services/analytics/analyticsClient')>()),
  trackEvent: vi.fn(),
}))

// Every language in full, as when all four shipped inside the app: a test
// switches with a bare changeLanguage and reads the next line in the new
// language. The app itself ships English and loads the rest when a tab is
// read in it (#414); i18nLoading414.test.tsx takes this away to test that.
vi.mock('@/i18n/resources', async (importOriginal) => {
  const files = import.meta.glob<Record<string, unknown>>('../src/i18n/locales/*/*.json', { import: 'default' })
  const bundledResources: Record<string, Record<string, Record<string, unknown>>> = {}
  for (const [file, load] of Object.entries(files)) {
    const [, language, namespace] = /\/locales\/([^/]+)\/([^/]+)\.json$/.exec(file) ?? []
    ;(bundledResources[language] ??= {})[namespace] = await load()
  }
  return { ...(await importOriginal<typeof import('@/i18n/resources')>()), bundledResources }
})

afterEach(() => {
  cleanup()
  // The star map keeps the last sky it read in localStorage (#757), which lasts for the whole
  // test file: a sky one test read must not be drawn, and decided on, in the next. Nor the interface tier (#903).
  if (typeof localStorage !== 'undefined') {
    forgetCachedSkies()
    forgetTiers()
  }
})

// findBy* and waitFor give up after 3 s, not Testing Library's 1 s (#440). A
// mocked request answers at once; the first paint of a whole page on a busy CI
// worker does not. teacherMisc333's T5 finds its link in about 0.1 s here, and
// in a gate run was still on the page's skeleton after 1 s. With the timeout
// cut to 0.3 s, a full run here misses only the account pickers, which wait out
// a 300 ms typing pause, and one review page: every other wait takes under a
// tenth of this. Three times the default, as testTimeout is (#133), so a wait
// that never ends still fails as "Unable to find …", inside a test's 15 s.
configure({ asyncUtilTimeout: 3000 })

// Node 25+ has its own global localStorage and sessionStorage, which Vitest
// leaves in place of jsdom's. Without --localstorage-file they are undefined;
// with it they are Node's Storage, which jsdom's StorageEvent refuses as a
// storageArea, Storage.prototype spies never see, and every test file shares
// through the one file. Point both at the jsdom window's own, as on Node 22:
// a fresh pair for each test file, of the Storage class the page sees. Read
// only, like the browser's: no setter of Node's is left to swallow an
// assignment. A test file in another environment has no jsdom and keeps its own.
const dom = (globalThis as unknown as { jsdom?: { window: Window } }).jsdom?.window
if (dom) {
  for (const name of ['localStorage', 'sessionStorage'] as const) {
    const storage = dom[name]
    Object.defineProperty(globalThis, name, { configurable: true, enumerable: true, get: () => storage, set: undefined })
  }
}

// jsdom counts animation frame timestamps from the moment its window was made;
// the global performance.now() is Node's, which started earlier: 1.5 s earlier
// in a file run alone, more on a busy machine. A browser has one clock, and
// starMapEngine counts on it: it starts a transition at performance.now() and
// moves it on with frame timestamps, so here each one lasted the gap longer.
// Add the gap back. The frames are still jsdom's: one timestamp for all the
// callbacks of a frame, and handles cancelAnimationFrame knows. Fake timers and
// stubs replace this function like any other.
if (dom) {
  const requestFrame = dom.requestAnimationFrame.bind(dom)
  const gap = dom.performance.timeOrigin - performance.timeOrigin
  const onPerformanceClock: typeof requestAnimationFrame = (callback) =>
    requestFrame((timestamp) => callback(timestamp + gap))
  dom.requestAnimationFrame = onPerformanceClock
  globalThis.requestAnimationFrame = onPerformanceClock
}

// jsdom implements neither, and Radix/scroll-area primitives touch both.
globalThis.ResizeObserver ??= class {
  observe() {}
  unobserve() {}
  disconnect() {}
}

// jsdom lays nothing out and scrolls nothing: its window.scrollTo only
// reports "Not implemented" to the console. RouteArrival puts a new page at
// its top (#448); routeArrival406.test.tsx spies on this to see it.
window.scrollTo = (() => {}) as typeof window.scrollTo

if (!window.matchMedia) {
  window.matchMedia = vi.fn().mockImplementation((query: string) => ({
    matches: false,
    media: query,
    onchange: null,
    // Not `vi.fn`: it would remember every listener, and with it every component
    // there ever was. A long scan of the star map ran out of memory on that.
    addEventListener: () => {},
    removeEventListener: () => {},
    dispatchEvent: () => false,
  }))
}
