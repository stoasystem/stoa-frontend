/*
 * The screens the design preview opens (#115, map #114's scope), each as the
 * real route it ships under. `preview.html?surface=<id>` opens one; the
 * comparison page lists them.
 */
import {
  DEMO_BRIDGE_STAR,
  DEMO_FIND_STAR_CONVERSATION_ID,
  DEMO_HELP_CONVERSATION_ID,
  DEMO_KNOWLEDGE_POINT,
  DEMO_SECTIONS_CONVERSATION_ID,
  type FixtureSize,
} from '@/dev/demo/data'

export const STAR_COUNTS = [10, 1000, 2000] as const satisfies readonly FixtureSize[]
export type StarCount = (typeof STAR_COUNTS)[number]
export const DEFAULT_STAR_COUNT: StarCount = 1000

export type Surface = {
  id: string
  label: string
  /** The route to open, for a star map of `points` stars. */
  path: (points: StarCount) => string
  /** False for the screens a signed-out visitor sees. */
  signedIn: boolean
  /** Whether the star map is on screen, so the star count changes what it shows. */
  stars: boolean
  /** Something to do once the page is up, to show a state behind a click. */
  open?: 'account-menu'
  /**
   * An element to give keyboard focus once the page is up (#121): a nebula's
   * link on the panorama, or a star's link in a nebula, to show what focus
   * lights up.
   */
  focus?: string
  /** The demo backend's state to start from, when it is not #116's opening state. */
  demo?: 'demo-point-finished' | 'review-due' | 'review-scheduled' | 'newcomer' | 'first-lit'
  /**
   * A newcomer whose profile already holds this year group, with mathematics ticked: "About you"
   * does not ask, and a secondary year lands on the demo knowledge point, which has a chapter.
   */
  grade?: string
  /**
   * `knowledge-base`: a newcomer's sky on the knowledge base's own constellations (`&newcomer=kb`),
   * where the carousel's cards say "Start", instead of the demo sky laid out by the preview.
   */
  sky?: 'knowledge-base'
  /**
   * The newcomer's first star lit (the demo knowledge point's lessons done), the galaxy already
   * shown to them on the home and its "brighter" line not yet: step 8 of the home's first run.
   */
  firstStarLit?: true
  /**
   * `later`: "About you" (#591) already put off in this tab, for a newcomer's
   * surface that shows what comes after it.
   */
  aboutYou?: 'later'
  /** An account that never stored a language: the language first (#627) asks it before "About you". */
  languageFirst?: true
  /**
   * `fresh`: the constellations' panorama hint (#747), and the zoom
   * hint's two lines (#756), not seen yet by the demo account, so they show. Without it all count
   * as seen, and the other surfaces show the map and the scenes as they are.
   */
  guide?: 'fresh'
  /**
   * Murmi's guide (#787): `auto`, never started, so it starts by itself for a newcomer on the star map; or
   * `<stage>[.<step>]`, started there. Without it the guide counts as started, and stays in the help star.
   */
  guideStage?: string
  /**
   * The demo backend from its opening state on every load, whatever an earlier surface left in
   * this tab (a newcomer's sky and profile with no year group, lessons done): as `fresh=1`.
   */
  fresh?: true
  /**
   * Card 137 follow-up: a star that is not the student's first, lit just now and not celebrated yet,
   * whose lighting unlocks the next star of its constellation (`&unlock=1`, `lighting.tsx`).
   */
  unlock?: true
  /**
   * Seconds an exercise waits unanswered before the practice stage's "stuck?"
   * tip comes (`?stuckAfter=`, the minute shortened for screenshots).
   */
  stuckAfter?: number
  /** What must be on the page before it counts as ready, for the screenshot. */
  readyWhen?: string
  /** Why the surface cannot be shown yet, if it cannot. */
  pending?: string
}

const { subjectId, unitId } = DEMO_KNOWLEDGE_POINT
/**
 * The star cluster the demo knowledge point is in (#747): the demo backend
 * puts it in the knowledge base's Geometry (`withKnowledgeBase`), which
 * `route/clusters.ts` gathers into the region `math-circles-similarity-trig`
 * (card 137; the mathematics re-cut of stoa-backend#753).
 * Spelled out: no application module loads before the preview's interception.
 */
const clusterId = 'math-circles-similarity-trig'
const [firstLesson] = DEMO_KNOWLEDGE_POINT.lessons
/** The lesson the chapter goes on with: the first one not done when the preview opens. */
const nextLesson = DEMO_KNOWLEDGE_POINT.lessons[DEMO_KNOWLEDGE_POINT.lessonsDone] ?? firstLesson
/** The small star with more than one stage, and the extension one (#501). */
const coreStages = DEMO_KNOWLEDGE_POINT.skills.find(
  (skill) => DEMO_KNOWLEDGE_POINT.lessons.filter((lesson) => lesson.skillId === skill.skillId).length > 1,
)!
const extension = DEMO_KNOWLEDGE_POINT.skills.find((skill) => skill.extension)!
/** `skillPath` of the chapter, spelled out: no application module loads before the preview's interception. */
const skillPath = (unit: string, skillId: string) => `/chapter/${unit}?skill=${encodeURIComponent(skillId)}`

/**
 * The physics star cluster of `DEMO_BRIDGE_STAR` (#747): the demo backend puts Refraction in the
 * knowledge base's Sound and light (`withKnowledgeBase`), which `route/clusters.ts` gathers into
 * Oscillations, sound and light (card 137). Spelled out, like `clusterId`.
 */
const DEMO_BRIDGE_CLUSTER = 'physics-waves-sound-light'

const withPoints = (path: string, points: StarCount) => `${path}?points=${points}`

/** Physics, German and English: the knowledge base's other subjects, and the cluster each opens as an example. */
const OTHER_SUBJECTS = [
  { subject: 'physics', name: 'Physics', cluster: 'physics-motion-energy', clusterName: 'Motion and Newton' },
  { subject: 'german', name: 'German', cluster: 'german-sentences', clusterName: 'Sentences and commas' },
  { subject: 'english', name: 'English', cluster: 'english-me-health', clusterName: 'Me, family and health' },
] as const

export const SURFACES: readonly Surface[] = [
  { id: 'login', label: 'Login', path: () => '/login', signedIn: false, stars: false },
  { id: 'map', label: 'Star map · whole view, sixteen constellation regions', path: (points) => withPoints(`/map/${subjectId}`, points), signedIn: true, stars: true },
  {
    id: 'map-nebula',
    label: 'Star map · star cluster Geometry, zoomed in',
    path: (points) => withPoints(`/map/${subjectId}/${clusterId}`, points),
    signedIn: true,
    stars: true,
  },
  {
    id: 'map-star',
    label: 'Star map · demo knowledge point',
    path: (points) => withPoints(`/map/${subjectId}/${clusterId}/${unitId}`, points),
    signedIn: true,
    stars: true,
  },
  // The connection lines (#121): what lights up when a nebula or a star is in
  // focus, and the cross-subject prerequisite (physics optics needs
  // mathematics' demo knowledge point; Refraction waits for it).
  {
    id: 'map-focus-optics',
    label: 'Star map · panorama, the cluster of optics in focus',
    path: (points) => withPoints('/map/physics', points),
    signedIn: true,
    stars: true,
    focus: `[data-nebula-link="${DEMO_BRIDGE_CLUSTER}"]`,
  },
  {
    id: 'map-focus-star',
    label: 'Star map · nebula, a star in focus',
    path: (points) => withPoints(`/map/${subjectId}/${clusterId}`, points),
    signedIn: true,
    stars: true,
    focus: `[data-unit="${unitId}"]`,
  },
  {
    id: 'map-optics',
    label: 'Star map · star cluster Light, sound and modern physics (cross-subject)',
    path: (points) => withPoints(`/map/physics/${DEMO_BRIDGE_CLUSTER}`, points),
    signedIn: true,
    stars: true,
  },
  {
    id: 'map-refraction',
    label: 'Star map · Refraction (waiting on a prerequisite, cross-subject)',
    path: (points) => withPoints(`/map/physics/${DEMO_BRIDGE_CLUSTER}/${DEMO_BRIDGE_STAR}`, points),
    signedIn: true,
    stars: true,
  },
  // #627: on the home, before "About you", a newcomer whose account never stored a language picks one.
  // The planets wait behind the card; the galaxy is shown once the cards are done.
  {
    id: 'language-first',
    label: 'Home · newcomer, language first',
    path: (points) => withPoints('/', points),
    signedIn: true,
    stars: true,
    demo: 'newcomer',
    languageFirst: true,
    guide: 'fresh',
    fresh: true,
    readyWhen: '[data-language-first] [data-shown]',
  },
  // #591: on the home, a newcomer with no year group on the profile is asked it, the subjects
  // school is on and, with two or more ticked, which one to start with. Then the galaxy.
  {
    id: 'about-you',
    label: 'Home · newcomer, About you',
    path: (points) => withPoints('/', points),
    signedIn: true,
    stars: true,
    demo: 'newcomer',
    guide: 'fresh',
    fresh: true,
    readyWhen: '[data-about-you] [data-shown]',
  },
  // The home after the first cards: the planets fade in, Murmi says what the galaxy is, and the
  // planet to start with calls with the start beacon. A planet opens its star map, the first landing there.
  {
    id: 'home-reveal',
    label: 'Home · newcomer, the galaxy shown',
    path: (points) => withPoints('/', points),
    signedIn: true,
    stars: true,
    demo: 'newcomer',
    aboutYou: 'later',
    guide: 'fresh',
    fresh: true,
    readyWhen: '[data-galaxy-reveal] [data-shown]',
  },
  // Back on the home after the first star lit: the sun's count grows once, and one line over
  // "Continue learning" (gone on a click or after 8 s).
  {
    id: 'home-brighter',
    label: 'Home · back after the first star lit',
    path: (points) => withPoints('/', points),
    signedIn: true,
    stars: true,
    demo: 'newcomer',
    firstStarLit: true,
    aboutYou: 'later',
    fresh: true,
    readyWhen: '[data-galaxy-brighter]',
  },
  // The first landing (plan A): a student who has not started anything lands on the whole
  // view, the carousel resting on the constellation that holds the recommended star, Murmi over
  // the card's "Start" (2026-12). "About you" put off, so it lands where the course starts:
  // "Integers", a placeholder with no chapter, whose "Start" opens its constellation instead.
  {
    id: 'map-newcomer',
    label: 'Star map · newcomer, first landing over the carousel card',
    path: (points) => withPoints('/map/math', points),
    signedIn: true,
    stars: true,
    demo: 'newcomer',
    aboutYou: 'later',
    guide: 'fresh',
    readyWhen: '[data-cluster-landing] [data-shown]',
  },
  // The same landing for a newcomer whose year group starts on the demo knowledge point, which has
  // a chapter: the card's "Start" goes straight into it (2026-12, step 4 to step 5).
  {
    id: 'map-newcomer-start',
    label: 'Star map · newcomer, first landing whose "Start" opens the chapter',
    path: (points) => withPoints('/map/math', points),
    signedIn: true,
    stars: true,
    demo: 'newcomer',
    grade: 'grade_9_secondary',
    sky: 'knowledge-base',
    guide: 'fresh',
    readyWhen: '[data-cluster-landing] [data-shown]',
  },
  // Murmi's guide (#787), from the start of each of its four parts. The first starts by itself, as for a
  // newcomer on their first star map; the others as the help star's panel starts them.
  {
    id: 'guide-map',
    label: 'Guide · 1 the star map (newcomer, starts by itself)',
    path: (points) => withPoints('/map/math', points),
    signedIn: true,
    stars: true,
    demo: 'newcomer',
    grade: 'grade_9_secondary',
    sky: 'knowledge-base',
    guideStage: 'auto',
    fresh: true,
    readyWhen: '[data-guide-bubble] [data-shown]',
  },
  {
    id: 'guide-ask',
    label: 'Guide · 2 asking a question',
    path: (points) => withPoints('/map/math', points),
    signedIn: true,
    stars: true,
    guideStage: 'ask',
    fresh: true,
    readyWhen: '[data-guide-bubble] [data-shown]',
  },
  {
    id: 'guide-classroom',
    label: 'Guide · 3 a teacher and the classroom',
    path: (points) => withPoints('/map/math', points),
    signedIn: true,
    stars: true,
    guideStage: 'classroom',
    fresh: true,
    readyWhen: '[data-guide-bubble] [data-shown]',
  },
  {
    id: 'guide-advanced',
    label: 'Guide · 4 whiteboard and reviews',
    path: (points) => withPoints('/map/math', points),
    signedIn: true,
    stars: true,
    guideStage: 'advanced',
    fresh: true,
    readyWhen: '[data-guide-bubble] [data-shown]',
  },
  // A newcomer's first chapter: Murmi on the stop to go on from (2026-12, step 5).
  {
    id: 'chapter-first',
    label: 'Chapter · first visit, Murmi on the current stop',
    path: () => `/chapter/${unitId}`,
    signedIn: true,
    stars: false,
    demo: 'newcomer',
    grade: 'grade_9_secondary',
    sky: 'knowledge-base',
    guide: 'fresh',
    readyWhen: '[data-chapter-intro]',
  },
  // The first star lit: back on the map from its last lesson, the flare, then the pull-back and
  // Murmi beside the next star (2026-12, step 7).
  {
    id: 'first-reveal',
    label: 'Star map · first star lit, Murmi beside the next one',
    path: (points) => withPoints(`/map/${subjectId}/${clusterId}/${unitId}`, points),
    signedIn: true,
    stars: true,
    demo: 'first-lit',
    grade: 'grade_9_secondary',
    sky: 'knowledge-base',
    readyWhen: '[data-first-landing] [data-shown]',
  },
  // The whole first sign-in (docs/research/user-onboarding-design.md): the invitation link,
  // signing in, which subject school is on, and the first landing on "Integers", where the
  // course starts. That star has no chapter in the preview; "Find my own star" (#586) goes on:
  // the example about sine and cosine finds the demo knowledge point, whose path and chapter
  // lead to the practice stage. That question counts as asking, so the practice stage's
  // first-time tip is not shown on this walk; `lesson-first` shows it.
  {
    id: 'onboarding',
    label: 'First sign-in · the whole onboarding',
    path: () => '/activate?token=demo-invitation',
    signedIn: false,
    stars: false,
    demo: 'newcomer',
    guide: 'fresh',
  },
  // #593: the review reminder -- Murmi whistling in the map's corner with reviews due, asleep
  // with reviews scheduled and none due yet.
  {
    id: 'map-review-due',
    label: 'Star map · review reminder, reviews due',
    path: (points) => withPoints(`/map/${subjectId}`, points),
    signedIn: true,
    stars: true,
    demo: 'review-due',
    readyWhen: '[data-review-reminder="calling"]',
  },
  {
    id: 'map-review-scheduled',
    label: 'Star map · review reminder, none due yet',
    path: (points) => withPoints(`/map/${subjectId}`, points),
    signedIn: true,
    stars: true,
    demo: 'review-scheduled',
    readyWhen: '[data-review-reminder="sleeping"]',
  },
  // A constellation region's close-up (card 137): the same map flown to the region, its heading,
  // and where it comes from and leads to; Fractions on a star asked for.
  {
    id: 'map-cluster',
    label: 'Star map · close-up of Geometry',
    path: () => `/map/${subjectId}/cluster/${clusterId}`,
    signedIn: true,
    stars: false,
    readyWhen: '[data-region-heading]',
  },
  // The other subjects of the knowledge base (#747): the whole view of each, and one region's close-up.
  ...OTHER_SUBJECTS.flatMap(({ subject, name, cluster, clusterName }): Surface[] => [
    { id: `map-${subject}`, label: `Star map · whole view, ${name}'s star clusters`, path: (points) => withPoints(`/map/${subject}`, points), signedIn: true, stars: true },
    {
      id: `map-cluster-${subject}`,
      label: `Star map · close-up of ${clusterName} (${name})`,
      path: () => `/map/${subject}/cluster/${cluster}`,
      signedIn: true,
      stars: false,
      readyWhen: '[data-region-heading]',
    },
  ]),
  {
    id: 'map-cluster-star',
    label: 'Star map · close-up of Fractions, decimals and percentages, a star asked for',
    path: () => `/map/${subjectId}/cluster/math-fractions-decimals?star=brueche-brueche-kuerzen-addieren-und-subtrahieren`,
    signedIn: true,
    stars: false,
    readyWhen: '[data-star-card], [data-star-sheet]',
  },
  // Guiding a returning student into the star clusters (#747): on the whole view, Murmi beside
  // the cluster of the recommended star says the map has a new look; once per account.
  {
    id: 'map-cluster-hint',
    label: 'Star map · whole view, the star clusters hint (returning student)',
    path: (points) => withPoints(`/map/${subjectId}`, points),
    signedIn: true,
    stars: true,
    // A returning student, whatever the tab saw before, with "About you" put off: nothing goes before the hint.
    fresh: true,
    aboutYou: 'later',
    guide: 'fresh',
    readyWhen: '[data-cluster-hint] [data-shown]',
  },
  { id: 'chapter', label: 'Chapter', path: () => `/chapter/${unitId}`, signedIn: true, stars: false },
  { id: 'lesson', label: 'Practice stage', path: () => `/chapter/${unitId}/${nextLesson.lessonId}`, signedIn: true, stars: false },
  // #744: the grid drawing samples of stoa-backend#594 (plot points, a rectangle, a rotation), a demo lesson of their own.
  {
    id: 'lesson-grid',
    label: 'Practice stage · drawing on a grid',
    path: () => `/chapter/${unitId}/demo-grid-drawing`,
    signedIn: true,
    stars: false,
    readyWhen: '[data-grid-drawing]',
  },
  // #586: a student new to Ask on the practice stage, seemingly stuck: Murmi points at Ask.
  // Not on arrival; after a wrong answer or a minute without one (here 3 seconds).
  {
    id: 'lesson-first',
    label: 'Practice stage · stuck, new to Ask',
    path: () => `/chapter/${unitId}/${firstLesson.lessonId}`,
    signedIn: true,
    stars: false,
    demo: 'newcomer',
    stuckAfter: 3,
    readyWhen: '[data-stage-ask-tip]',
  },
  // #501: a small star's own page -- a core one in two stages, and the
  // extension one with what it asks to be learned first.
  { id: 'skill', label: 'Small star · stages', path: () => skillPath(unitId, coreStages.skillId), signedIn: true, stars: false },
  { id: 'skill-extension', label: 'Small star · extension', path: () => skillPath(unitId, extension.skillId), signedIn: true, stars: false },
  // #181: the review page with questions due, one of each way of answering.
  { id: 'review', label: 'Review', path: () => `/review/${unitId}`, signedIn: true, stars: false, demo: 'review-due', readyWhen: 'main form, main [role="radiogroup"], main textarea, main input' },
  { id: 'ask', label: 'Ask · new question', path: (points) => withPoints('/ask', points), signedIn: true, stars: true },
  { id: 'ask-conversation', label: 'Ask · conversation', path: (points) => withPoints(`/ask/${DEMO_HELP_CONVERSATION_ID}`, points), signedIn: true, stars: true },
  // #487: an answer that found a star, read back with the conversation; its card flies to it.
  { id: 'ask-find-star', label: 'Ask · find a star', path: (points) => withPoints(`/ask/${DEMO_FIND_STAR_CONVERSATION_ID}`, points), signedIn: true, stars: true },
  { id: 'ask-sections', label: 'Ask · answer in sections', path: (points) => withPoints(`/ask/${DEMO_SECTIONS_CONVERSATION_ID}`, points), signedIn: true, stars: true },
  { id: 'me', label: '/me', path: () => '/me', signedIn: true, stars: false },
  // 卡 138：收藏册拆到自己的页面。
  { id: 'me-album', label: '/me/album', path: () => '/me/album', signedIn: true, stars: false },
  { id: 'account-menu', label: 'Account menu', path: () => '/me', signedIn: true, stars: false, open: 'account-menu' },
  {
    // The chapter's way back to the map, right after its last lesson: the
    // flare plays once on the star; the screenshot is taken once it is over.
    id: 'lighting',
    label: 'Lighting moment',
    path: (points) => withPoints(`/map/${subjectId}/${clusterId}/${unitId}`, points),
    signedIn: true,
    stars: true,
    demo: 'demo-point-finished',
    readyWhen: '[data-lighting="done"]',
  },
  {
    // Card 137 follow-up: the order of a constellation told by motion. Lines, angles, triangles and
    // circles opens with its first star lit just now (not the student's first star): the flare plays on
    // it, then the star it unlocks lights up after it, the gold line drawn from one to the other.
    id: 'lighting-unlock',
    label: 'Lighting moment · a star unlocked',
    path: (points) => withPoints(`/map/${subjectId}/math-circles-similarity-trig`, points),
    signedIn: true,
    stars: true,
    fresh: true,
    unlock: true,
    readyWhen: '[data-lighting="done"]',
  },
]

export function surfaceById(id: string | null): Surface | undefined {
  return SURFACES.find((surface) => surface.id === id)
}

export function starCountFrom(value: string | null): StarCount {
  const asked = Number(value)
  return (STAR_COUNTS as readonly number[]).includes(asked) ? (asked as StarCount) : DEFAULT_STAR_COUNT
}
