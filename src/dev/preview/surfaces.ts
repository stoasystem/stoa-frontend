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
  demo?: 'demo-point-finished' | 'review-due' | 'review-scheduled' | 'newcomer'
  /**
   * `later`: "About you" (#591) already put off in this tab, for a newcomer's
   * surface that shows what comes after it.
   */
  aboutYou?: 'later'
  /** An account that never stored a language: the language first (#627) asks it before "About you". */
  languageFirst?: true
  /**
   * `fresh`: the star clusters' panorama hint (#747) and the zoom hint's two lines (#756) not
   * seen yet by the demo account, and Murmi's guide (#787) never started, so its first stage
   * starts by itself. `toured`: the same, but the guide started, so the plain clusters' hint
   * shows. Without it all count as seen, and the other surfaces show the map as it is.
   */
  guide?: 'fresh' | 'toured'
  /** A stage of Murmi's guide (#787) started once the map is up: `<stage>` or `<stage>.<step>`. */
  guideStage?: string
  /** Murmi between the guide's stages (#787): the question, where to come back, or the guide complete. */
  guideTalk?: 'ask' | 'later' | 'done'
  /**
   * The demo backend from its opening state on every load, whatever an earlier surface left in
   * this tab (a newcomer's sky and profile with no year group, lessons done): as `fresh=1`.
   */
  fresh?: true
  /** What must be on the page before it counts as ready, for the screenshot. */
  readyWhen?: string
  /** Why the surface cannot be shown yet, if it cannot. */
  pending?: string
}

const { subjectId, unitId } = DEMO_KNOWLEDGE_POINT
/**
 * The star cluster the demo knowledge point is in (#747): the demo backend
 * puts it in the knowledge base's Geometry (`withKnowledgeBase`), which
 * `route/clusters.ts` gathers into `geometry`. Spelled out: no application
 * module loads before the preview's interception.
 */
const clusterId = 'geometry'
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
 * Light, sound and modern physics. Spelled out, like `clusterId`.
 */
const DEMO_BRIDGE_CLUSTER = 'physics-waves'

const withPoints = (path: string, points: StarCount) => `${path}?points=${points}`

/** Physics, German and English: the knowledge base's other subjects, and the cluster each opens as an example. */
const OTHER_SUBJECTS = [
  { subject: 'physics', name: 'Physics', cluster: 'physics-mechanics', clusterName: 'Mechanics and heat' },
  { subject: 'german', name: 'German', cluster: 'german-sentences', clusterName: 'Sentences and spelling' },
  { subject: 'english', name: 'English', cluster: 'english-me', clusterName: 'Me and my day' },
] as const

export const SURFACES: readonly Surface[] = [
  { id: 'login', label: 'Login', path: () => '/login', signedIn: false, stars: false },
  { id: 'map', label: 'Star map · whole view, four star clusters', path: (points) => withPoints(`/map/${subjectId}`, points), signedIn: true, stars: true },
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
  // #627: before "About you", a newcomer whose account never stored a language picks one.
  {
    id: 'language-first',
    label: 'Star map · newcomer, language first',
    path: (points) => withPoints('/', points),
    signedIn: true,
    stars: true,
    demo: 'newcomer',
    languageFirst: true,
    readyWhen: '[data-language-first] [data-shown]',
  },
  // #591: before the first landing, a newcomer with no year group on the profile is asked it
  // and the subjects school is on. A secondary year (lower or upper) lands on the demo knowledge point.
  {
    id: 'about-you',
    label: 'Star map · newcomer, About you',
    path: (points) => withPoints('/', points),
    signedIn: true,
    stars: true,
    demo: 'newcomer',
    readyWhen: '[data-about-you] [data-shown]',
  },
  // The first landing (plan A): a student who has not started anything lands on the whole
  // view of the sky of clusters. Murmi's guide comes first (#787): a ghost pointer taps the
  // cluster to start in, then zoom in, explore, zoom back out, into the route -- or Skip; then Murmi beside
  // the cluster that holds the recommended star (#769). A tap on that cluster opens its route
  // scene on the star, its card open and Murmi there. "About you" put off, so it lands where
  // the course starts.
  {
    id: 'map-newcomer',
    label: 'Star map · newcomer, the guide, then the first landing beside the cluster to start in',
    path: (points) => withPoints('/', points),
    signedIn: true,
    stars: true,
    demo: 'newcomer',
    aboutYou: 'later',
    guide: 'fresh',
    readyWhen: '[data-guide-bubble] [data-shown]',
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
  // A star cluster's learning route (#747), laid over the map: Geometry opens on the demo knowledge
  // point, whose "Start practising" opens its chapter; Numbers and operations on a star asked for.
  {
    id: 'map-cluster',
    label: 'Star map · route scene of Geometry',
    path: () => `/map/${subjectId}/cluster/${clusterId}`,
    signedIn: true,
    stars: false,
    readyWhen: '[data-cluster-route]',
  },
  // The other subjects of the knowledge base (#747): the whole view of each, and one cluster's
  // route scene -- a cluster laid out by its prerequisites, and one of themes, topic by topic.
  ...OTHER_SUBJECTS.flatMap(({ subject, name, cluster, clusterName }): Surface[] => [
    { id: `map-${subject}`, label: `Star map · whole view, ${name}'s star clusters`, path: (points) => withPoints(`/map/${subject}`, points), signedIn: true, stars: true },
    {
      id: `map-cluster-${subject}`,
      label: `Star map · route scene of ${clusterName} (${name})`,
      path: () => `/map/${subject}/cluster/${cluster}`,
      signedIn: true,
      stars: false,
      readyWhen: '[data-cluster-route]',
    },
  ]),
  {
    id: 'map-cluster-star',
    label: 'Star map · route scene of Numbers and operations, a star asked for',
    path: () => `/map/${subjectId}/cluster/numbers?star=brueche-brueche-kuerzen-addieren-und-subtrahieren`,
    signedIn: true,
    stars: false,
    readyWhen: '[data-route-card]',
  },
  // Murmi's guide (#787), stage 1 as a returning student meets it: every student is new to the sky
  // of clusters, so on its whole view the guide's first stage starts by itself, by the cluster of the
  // recommended star and in the clusters' hint's place; however it ends, the hint is over with it.
  {
    id: 'guide-map',
    label: 'Guide · stage 1, star map and learning route (starts by itself, returning student)',
    path: (points) => withPoints(`/map/${subjectId}`, points),
    signedIn: true,
    stars: true,
    // A returning student, whatever the tab saw before, with "About you" put off: nothing goes before the guide.
    fresh: true,
    aboutYou: 'later',
    guide: 'fresh',
    readyWhen: '[data-guide-bubble] [data-shown]',
  },
  // The plain hint, the fallback for an account whose guide has started but that has not seen the
  // hint: Murmi beside the cluster of the recommended star says what a cluster is; once per account.
  {
    id: 'map-cluster-hint',
    label: 'Star map · whole view, the star clusters hint (returning student, guide already started)',
    path: (points) => withPoints(`/map/${subjectId}`, points),
    signedIn: true,
    stars: true,
    // A returning student, whatever the tab saw before, with "About you" put off: nothing goes before the hint.
    fresh: true,
    aboutYou: 'later',
    guide: 'toured',
    readyWhen: '[data-cluster-hint] [data-shown]',
  },
  // Stage 1 of the guide on a cluster's route (#787): the main line, a side path, a chapter, an
  // entrance from another cluster, the way back -- each step on the route itself.
  {
    id: 'guide-route',
    label: 'Guide · stage 1 on the route scene of Geometry',
    path: () => `/map/${subjectId}/cluster/${clusterId}`,
    signedIn: true,
    stars: false,
    fresh: true,
    aboutYou: 'later',
    guideStage: 'map.main',
    readyWhen: '[data-guide-bubble] [data-shown]',
  },
  // The same on "Numbers and operations" (#787), the route the report came from.
  {
    id: 'guide-route-numbers',
    label: 'Guide · stage 1 on the route scene of Numbers and operations',
    path: () => `/map/${subjectId}/cluster/numbers`,
    signedIn: true,
    stars: false,
    fresh: true,
    aboutYou: 'later',
    guideStage: 'map.main',
    readyWhen: '[data-guide-bubble] [data-shown]',
  },
  // Stage 2 of the guide, practising in a route (#787), from its start on the star map.
  {
    id: 'guide-practise',
    label: 'Guide · stage 2, practising in a route (from the star map)',
    path: (points) => withPoints(`/map/${subjectId}`, points),
    signedIn: true,
    stars: true,
    fresh: true,
    aboutYou: 'later',
    guideStage: 'practise',
    readyWhen: '[data-guide-bubble] [data-shown]',
  },
  // Stage 2 on the route: pick a star, its card, "Practise", the lit stars, the way back.
  {
    id: 'guide-practise-route',
    label: 'Guide · stage 2 on the route scene of Geometry',
    path: () => `/map/${subjectId}/cluster/${clusterId}`,
    signedIn: true,
    stars: false,
    fresh: true,
    aboutYou: 'later',
    guideStage: 'practise.star',
    readyWhen: '[data-guide-bubble] [data-shown]',
  },
  // Between stages (#787): Murmi by the star in the bottom-left corner asks to go on ...
  {
    id: 'guide-ask',
    label: 'Guide · between stages, "Continue with the next part?"',
    path: (points) => withPoints(`/map/${subjectId}`, points),
    signedIn: true,
    stars: true,
    fresh: true,
    aboutYou: 'later',
    guideTalk: 'ask',
    readyWhen: '[data-guide-talk-bubble] [data-shown]',
  },
  // ... and, after "Not now" or a Skip, says once where to come back.
  {
    id: 'guide-later',
    label: 'Guide · "You can continue any time from the star"',
    path: (points) => withPoints(`/map/${subjectId}`, points),
    signedIn: true,
    stars: true,
    fresh: true,
    aboutYou: 'later',
    guideTalk: 'later',
    readyWhen: '[data-guide-talk-bubble] [data-shown]',
  },
  // Stage 3 of the guide, asking (#787): Ask's field on the docked bar, then its microphone, its "+" and the
  // menu it opens. Murmi points only: nothing is sent, recorded or picked.
  {
    id: 'guide-ask-stage',
    label: 'Guide · stage 3, asking (Ask’s field on the star map)',
    path: (points) => withPoints(`/map/${subjectId}`, points),
    signedIn: true,
    stars: true,
    fresh: true,
    aboutYou: 'later',
    guideStage: 'ask',
    readyWhen: '[data-guide-bubble] [data-shown]',
  },
  {
    id: 'guide-ask-add',
    label: 'Guide · stage 3, the “+” of Ask’s bar',
    path: (points) => withPoints(`/map/${subjectId}`, points),
    signedIn: true,
    stars: true,
    fresh: true,
    aboutYou: 'later',
    guideStage: 'ask.add',
    readyWhen: '[data-guide-bubble] [data-shown]',
  },
  // Stage 4 (#787): "Ask a teacher" -- a still picture of the button in Murmi's bubble, with no answer on
  // screen -- the two ways a teacher helps, then into the demo classroom.
  {
    id: 'guide-teacher',
    label: 'Guide · stage 4, “Ask a teacher” (its picture, no answer on screen)',
    path: (points) => withPoints(`/map/${subjectId}`, points),
    signedIn: true,
    stars: true,
    fresh: true,
    aboutYou: 'later',
    guideStage: 'classroom',
    readyWhen: '[data-guide-bubble] [data-shown]',
  },
  // ... and with an answer on screen: Murmi points at the real button under it.
  {
    id: 'guide-teacher-answer',
    label: 'Guide · stage 4, “Ask a teacher” under a real answer',
    path: (points) => withPoints(`/ask/${DEMO_HELP_CONVERSATION_ID}`, points),
    signedIn: true,
    stars: true,
    fresh: true,
    aboutYou: 'later',
    guideStage: 'classroom.teacher',
    readyWhen: '[data-guide-bubble] [data-shown]',
  },
  // Stage 4 in the demo classroom: write to the demo teacher (a phone points at the chat's tab first).
  {
    id: 'guide-classroom-chat',
    label: 'Guide · stage 4 in the demo classroom, the chat',
    path: () => '/classroom/demo',
    signedIn: true,
    stars: false,
    guideStage: 'classroom.chat',
    readyWhen: '[data-guide-bubble] [data-shown]',
  },
  {
    id: 'guide-classroom-board',
    label: 'Guide · stage 4 in the demo classroom, the whiteboard',
    path: () => '/classroom/demo',
    signedIn: true,
    stars: false,
    guideStage: 'classroom.board',
    readyWhen: '[data-guide-bubble] [data-shown]',
  },
  // Stage 5 (#787): reviews and mistakes on the map page, then the whiteboard's tools in the demo classroom.
  {
    id: 'guide-advanced',
    label: 'Guide · stage 5, reviews (with reviews due, the reminder in its corner)',
    path: (points) => withPoints(`/map/${subjectId}`, points),
    signedIn: true,
    stars: true,
    fresh: true,
    aboutYou: 'later',
    demo: 'review-due',
    guideStage: 'advanced',
    readyWhen: '[data-guide-bubble] [data-shown]',
  },
  {
    id: 'guide-advanced-mistakes',
    label: 'Guide · stage 5, where mistakes come back',
    path: (points) => withPoints(`/map/${subjectId}`, points),
    signedIn: true,
    stars: true,
    fresh: true,
    aboutYou: 'later',
    guideStage: 'advanced.mistakes',
    readyWhen: '[data-guide-bubble] [data-shown]',
  },
  {
    id: 'guide-advanced-pen',
    label: 'Guide · stage 5 in the demo classroom, pen and colour',
    path: () => '/classroom/demo',
    signedIn: true,
    stars: false,
    guideStage: 'advanced.pen',
    readyWhen: '[data-guide-bubble] [data-shown]',
  },
  {
    id: 'guide-advanced-photo',
    label: 'Guide · stage 5 in the demo classroom, a photo of a task',
    path: () => '/classroom/demo',
    signedIn: true,
    stars: false,
    guideStage: 'advanced.photo',
    readyWhen: '[data-guide-bubble] [data-shown]',
  },
  // The guide's end, where stage 5 ends: in the demo classroom, Murmi says it is complete.
  {
    id: 'guide-done',
    label: 'Guide · complete (in the demo classroom)',
    path: () => '/classroom/demo',
    signedIn: true,
    stars: false,
    guideTalk: 'done',
    readyWhen: '[data-guide-talk-bubble] [data-shown]',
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
  // #586: a student new to Ask on the practice stage for the first time: Murmi points at Ask.
  {
    id: 'lesson-first',
    label: 'Practice stage · first time, new to Ask',
    path: () => `/chapter/${unitId}/${firstLesson.lessonId}`,
    signedIn: true,
    stars: false,
    demo: 'newcomer',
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
  // #787: the demo classroom the guided tour opens, no teacher and no backend.
  { id: 'classroom-demo', label: 'Demo classroom', path: () => '/classroom/demo', signedIn: true, stars: false, readyWhen: '[data-demo-board]' },
  { id: 'me', label: '/me', path: () => '/me', signedIn: true, stars: false },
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
]

export function surfaceById(id: string | null): Surface | undefined {
  return SURFACES.find((surface) => surface.id === id)
}

export function starCountFrom(value: string | null): StarCount {
  const asked = Number(value)
  return (STAR_COUNTS as readonly number[]).includes(asked) ? (asked as StarCount) : DEFAULT_STAR_COUNT
}
