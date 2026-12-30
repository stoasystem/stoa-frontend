/*
 * Where the design preview's demo data comes from (#115): the demo data set
 * of #116 (`src/dev/demo/data`), in the language the preview is read in, and
 * the little state the demo backend keeps: which lessons of the demo
 * knowledge point are done, so finishing one moves the chapter on; when the
 * point was first lit (finishing its last lesson, as #9 point 3 triggers it
 * on the lesson-completion write); and whether the student has acknowledged
 * that lighting (stoa-backend#71's shape, #51); and Ask's conversations
 * started and messages sent on the page, with their answers, so the thread
 * read back from the "server" holds them.
 *
 * That state is the "server's": kept in this module, and mirrored to the
 * tab's own sessionStorage (`demoServerStorage`), so a reload of the same tab
 * finds the point still lit and already acknowledged - no replay - while a
 * new tab, a new browser context (each screenshot) or `?fresh=1` starts from
 * #116's opening state (`DEMO_COMPLETED_LESSONS`). The app itself stores
 * nothing about it.
 */
import {
  DEMO_COMPLETED_LESSONS,
  DEMO_KNOWLEDGE_POINT,
  demoDataFor,
  demoKnowledgePointState,
  demoLessons,
  demoRoadmap,
  type DemoData,
} from '@/dev/demo/data'
import { demoGridReviewChallenge } from '@/dev/demo/data/gridDrawing'
import { demoServerStorage } from '@/dev/preview/storage'
import type { LitEvent } from '@/features/starmap/lighting/lightingEvents'
import type { SupportedLanguage } from '@/i18n/languages'
import type { ChatMessage, Conversation, ConversationListResponse, ConversationSummary } from '@/types/chat'
import type { NotificationPreferenceMatrix } from '@/types/notification'
import type { ReviewCard, ReviewDueResponse, ReviewSummary } from '@/types/practice'
import type { InterfaceMode, StudentProfile } from '@/types/student'
import { SCHOOL_YEAR } from '@/features/starmap/fold/schoolYear'

let language: SupportedLanguage = 'en'
let data: DemoData = demoDataFor(language)
const SERVER_KEY = 'stoa.design-preview.v1.demo-server'

type AskState = {
  /** Conversations started on the page, newest last. */
  created: ConversationSummary[]
  /** Messages sent on the page and their answers, per conversation, in order. */
  sent: Record<string, ChatMessage[]>
}

/**
 * What /me and "About you" saved (#184, #591): the year group, the subjects
 * ticked, and the notification preferences. Null until saved.
 */
type AccountState = {
  grade: string | null
  primarySubjects: string[] | null
  /** Optional: a tab saved before #597 has none. */
  answerStyle?: string | null
  notificationPreferences: NotificationPreferenceMatrix | null
}

/**
 * `newcomer`: a student who has not started anything has not asked anything either (#586).
 * `languageUnset`: the account never stored a language (#627); optional, as a tab saved before has none.
 */
type ServerState = { completed: string[]; litAt: string | null; acknowledged: boolean; ask: AskState; reviewDue: boolean; reviewScheduled: boolean; account: AccountState; newcomer: boolean; languageUnset?: boolean }

function opening(): ServerState {
  return {
    completed: [...DEMO_COMPLETED_LESSONS],
    litAt: null,
    acknowledged: false,
    ask: { created: [], sent: {} },
    reviewDue: false,
    reviewScheduled: false,
    account: { grade: null, primarySubjects: null, notificationPreferences: null },
    newcomer: false,
  }
}

function restore(): ServerState {
  try {
    const saved = JSON.parse(demoServerStorage()?.getItem(SERVER_KEY) ?? 'null') as ServerState | null
    if (saved && Array.isArray(saved.completed)) return { ...opening(), ...saved, account: { ...opening().account, ...saved.account } }
  } catch {
    // A broken record is no record.
  }
  return opening()
}

let server: ServerState = restore()
/** Whether this tab's demo backend already had a record when the page loaded. */
const restored = demoServerStorage()?.getItem(SERVER_KEY) != null
const completed = new Set<string>(server.completed)
const listeners = new Set<() => void>()
let version = 0

function changed() {
  server = { ...server, completed: [...completed] }
  try {
    demoServerStorage()?.setItem(SERVER_KEY, JSON.stringify(server))
  } catch {
    // Without the tab's storage, the state lasts until the reload.
  }
  version += 1
  for (const listener of listeners) listener()
}

/** Back to #116's opening state (`?fresh=1`). */
export function resetDemoServer() {
  server = opening()
  completed.clear()
  for (const id of server.completed) completed.add(id)
  changed()
}

/**
 * A student who has not started anything (`&newcomer=1`): no lesson done,
 * and none of the demo conversations in Ask (#586), so the practice stage's
 * first-time tip shows. Only for a tab whose demo backend has no record yet (or `again`, with
 * `&fresh=1`), so a reload keeps the lessons done since.
 */
export function startAsNewcomer(again = false) {
  if (restored && !again) return
  server = { ...opening(), completed: [], newcomer: true }
  completed.clear()
  changed()
}

let knowledgeBaseNewcomer = false

/**
 * The newcomer on the real knowledge base's constellations (`&newcomer=kb`): the demo backend's
 * own `GET /practice/knowledge-map` answers with the newcomer's sky, so the carousel's cards have
 * their "Start" and the chapter reads the same sky. `&newcomer=1` keeps the demo sky laid out by
 * the preview (`lighting.tsx`). For this page load; the address keeps it.
 */
export function startOnKnowledgeBase() {
  knowledgeBaseNewcomer = true
}

/** Whether the demo backend answers the knowledge map as a newcomer's (`startOnKnowledgeBase`). */
export function newcomerOnKnowledgeBase(): boolean {
  return knowledgeBaseNewcomer && server.newcomer
}

/**
 * An account that never stored a language (`&languageFirst=1`, #627): the language first asks it.
 * As for the newcomer, only into a tab with no record yet (or `again`), so a reload keeps the one stored since.
 */
export function forgetDemoLanguage(again = false) {
  if (restored && !again) return
  server = { ...server, languageUnset: true }
  changed()
}

/** A language stored (`PATCH /auth/me/preferences/locale`): the language first is answered. */
export function storeDemoLanguage(next: SupportedLanguage) {
  setDemoLanguage(next)
  if (!server.languageUnset) return
  server = { ...server, languageUnset: false }
  changed()
}

/** Every lesson of the demo knowledge point done, its lighting not yet acknowledged (the `lighting` surface). */
export function finishDemoKnowledgePoint() {
  for (const lesson of DEMO_KNOWLEDGE_POINT.lessons) completed.add(lesson.lessonId)
  server = { ...server, litAt: server.litAt ?? new Date().toISOString(), acknowledged: false }
  changed()
}

/**
 * Questions of the done lessons come due for review (the `review` surface,
 * #181). The second lesson counts as done too, so its ordering question is
 * among them: the first has none, and the review answers ordering its own way.
 */
export function makeReviewDue() {
  for (const lesson of DEMO_KNOWLEDGE_POINT.lessons.slice(0, 2)) completed.add(lesson.lessonId)
  server = { ...server, reviewDue: true }
  changed()
}

/**
 * The same lessons done, their questions scheduled but none due yet: the review reminder's
 * sleeping Murmi on the map (#593), the next review two days from now.
 */
export function makeReviewScheduled() {
  for (const lesson of DEMO_KNOWLEDGE_POINT.lessons.slice(0, 2)) completed.add(lesson.lessonId)
  server = { ...server, reviewDue: false, reviewScheduled: true }
  changed()
}

/**
 * `GET /practice/review/due`: nothing, as #116 opens; with `makeReviewDue`,
 * one question of each kind the lessons done have -- a picked one, missed
 * twice, a written one, one put in order and a set picked in the figure's
 * hotspots (#743) -- and a drawing on a grid (#744), so the review shows each
 * way of answering.
 */
export function demoReviewDue(): ReviewDueResponse {
  const generatedAt = new Date().toISOString()
  if (!server.reviewDue) return { items: [], dueCount: 0, generatedAt }
  const challenges = demoLessons(language, [...completed])
    .filter((lesson) => completed.has(lesson.id))
    .flatMap((lesson) => lesson.challenges.map((challenge) => ({ lesson, challenge })))
  const picked = new Map<string, (typeof challenges)[number]>()
  for (const entry of challenges) if (!picked.has(entry.challenge.type)) picked.set(entry.challenge.type, entry)
  // And one drawing on a grid (#744), the rotation sample, after them.
  const grid = demoGridReviewChallenge(language)
  const entries = [...picked.values()].map(({ challenge }) => challenge).concat(grid)
  const items: ReviewCard[] = entries.map((challenge, index) => ({
    challengeId: challenge.challengeId,
    lessonId: challenge.lessonId,
    subjectId: challenge.subjectId,
    topicId: challenge.topicId,
    prompt: challenge.prompt,
    options: challenge.options ?? [],
    ...(challenge.figure ? { figure: challenge.figure } : {}),
    ...(challenge.optionFigures ? { optionFigures: challenge.optionFigures } : {}),
    ...(challenge.grid ? { grid: challenge.grid } : {}),
    type: challenge.type,
    dueAt: generatedAt,
    lapses: index === 0 ? 2 : 0,
    reps: index + 1,
    reason: demoReviewReasons[index % demoReviewReasons.length],
  }))
  return { items, dueCount: items.length, generatedAt }
}

/**
 * Why each demo card is due (#684), one of each kind the page draws: a band
 * with days waited, one without, a miss that is still fresh, and a card from
 * before the server sent a reason. `bandLabel` stays null: the page names the
 * band in the reader's language itself.
 */
const demoReviewReasons: ReviewCard['reason'][] = [
  { daysOverdue: 3, retrievability: 0.42, targetRetention: 0.9, latestWrong: false, band: 'forgotten', bandLabel: null },
  { daysOverdue: 0, retrievability: 0.86, targetRetention: 0.9, latestWrong: false, band: 'fading', bandLabel: null },
  { daysOverdue: 1, retrievability: 0.97, targetRetention: 0.9, latestWrong: true, band: 'fresh', bandLabel: null },
  { daysOverdue: 1, retrievability: 0.7, targetRetention: 0.9, latestWrong: false, band: 'forgetting', bandLabel: null },
  undefined,
]

/** Which review state the demo backend is in (#593): questions due, scheduled and none due, or neither. */
export function demoReviewState(): 'due' | 'scheduled' | null {
  return server.reviewDue ? 'due' : server.reviewScheduled ? 'scheduled' : null
}

/**
 * `GET /practice/review/summary`. With `makeReviewDue`, the cards due are the ones the sky shows
 * on its stars (`skyDue`, their `reviewDue` summed), so the map's review reminder and the bubble
 * beside the star it flies to agree (#593); with `makeReviewScheduled`, none is due and three
 * questions are two days off (the sky then shows none due either).
 */
export function demoReviewSummary(skyDue: number): ReviewSummary {
  const generatedAt = new Date().toISOString()
  if (server.reviewDue) return { dueCount: skyDue, scheduledCount: skyDue, nextDueAt: generatedAt }
  if (server.reviewScheduled) {
    const next = new Date()
    next.setDate(next.getDate() + 2)
    next.setHours(9, 0, 0, 0)
    return { dueCount: 0, scheduledCount: 3, nextDueAt: next.toISOString() }
  }
  return { dueCount: 0, scheduledCount: 0, nextDueAt: generatedAt }
}

/** Called when the demo backend's state changes. */
export function onDemoServerChange(listener: () => void) {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

/** Grows by one with every change, for `useSyncExternalStore`. */
export function demoServerVersion(): number {
  return version
}

/** The lessons of the demo knowledge point done so far. */
export function completedLessons(): readonly string[] {
  return [...completed]
}

/**
 * stoa-backend#71's unacknowledged lit points: the demo knowledge point, once lit and until
 * acknowledged. It was math's recommendation until then (the demo sky recommends it in its
 * subject), so it says so (#145 C11: the marker moves on at the flare's brightest moment).
 */
export function unacknowledgedLit(): LitEvent[] {
  return server.litAt && !server.acknowledged
    ? [{ unitId: DEMO_KNOWLEDGE_POINT.unitId, litAt: server.litAt, litAtSource: 'observed', recommended: true }]
    : []
}

export function acknowledgeLit(unitIds: readonly string[]) {
  if (!unitIds.includes(DEMO_KNOWLEDGE_POINT.unitId) || server.acknowledged) return
  server = { ...server, acknowledged: true }
  changed()
}

/** The language the backend would answer in: the page's, and later the student's choice on /me. */
export function setDemoLanguage(next: SupportedLanguage) {
  if (next === language) return
  language = next
  data = demoDataFor(next)
}

export function demoLanguage(): SupportedLanguage {
  return language
}

/** The demo data set in the current language. */
export function demo(): DemoData {
  return data
}

export function completeLesson(lessonId: string) {
  completed.add(lessonId)
  // First lit on the write that makes it so, and only then (#9 point 3).
  if (!server.litAt && demoKnowledgePointState([...completed]) === 'lit') server = { ...server, litAt: new Date().toISOString() }
  changed()
}

/** A conversation started on the page. */
export function createDemoConversation(summary: ConversationSummary) {
  server = { ...server, ask: { ...server.ask, created: [...server.ask.created.filter((known) => known.id !== summary.id), summary] } }
  changed()
}

/** A message and its answer, as the backend stores them once the answer is written. Sent again with the same ids, kept once. */
export function recordDemoExchange(conversationId: string, messages: ChatMessage[]) {
  const known = server.ask.sent[conversationId] ?? []
  const ids = new Set(messages.map((message) => message.id))
  const sent = { ...server.ask.sent, [conversationId]: [...known.filter((message) => !ids.has(message.id)), ...messages] }
  server = { ...server, ask: { ...server.ask, sent } }
  changed()
}

function withSent<T extends ConversationSummary>(conversation: T): T {
  const sent = server.ask.sent[conversation.id] ?? []
  const last = sent[sent.length - 1]
  return last ? { ...conversation, updatedAt: last.createdAt, lastMessagePreview: last.content } : conversation
}

/** One conversation as the backend reads it back: the demo one, or one started here, with what was sent on the page. */
export function demoConversation(conversationId: string): Conversation | null {
  const fixture = data.demoConversations.find((conversation) => conversation.id === conversationId)
  const created = server.ask.created.find((conversation) => conversation.id === conversationId)
  const conversation: Conversation | null = fixture ?? (created ? { ...created, messages: [] } : null)
  if (!conversation) return null
  return withSent({ ...conversation, messages: [...conversation.messages, ...(server.ask.sent[conversationId] ?? [])] })
}

/** Ask's list: the conversations started here first, then the demo ones (a newcomer has none of those). */
export function demoConversationList(): ConversationListResponse {
  const created = [...server.ask.created].reverse().map(withSent)
  const fixtures = server.newcomer ? [] : data.demoConversationList.items.map(withSent)
  return { items: [...created, ...fixtures] }
}

/**
 * `&mapYear=9` (the star map's fold and fog): the demo student in that HarmoS
 * school year, given as the grade code of that year.
 */
function mapYearGrade(): string | null {
  const year = Number(new URLSearchParams(window.location.search).get('mapYear'))
  if (!Number.isInteger(year) || year <= 0) return null
  return Object.entries(SCHOOL_YEAR).find(([, value]) => value === year)?.[0] ?? null
}

/**
 * `&tier=simple` / `&tier=full` (ADR 0009): the demo student chose that
 * interface, given as the profile's own `interfaceMode`, so the app decides as
 * it does for a real student. Without it the profile has no such field.
 */
function chosenInterface(): { interfaceMode?: InterfaceMode } {
  const tier = new URLSearchParams(window.location.search).get('tier')
  return tier === 'simple' || tier === 'full' ? { interfaceMode: tier } : {}
}

/**
 * The student's profile as the backend reads it back: the demo one, with what
 * /me and "About you" saved. A newcomer has said nothing yet (#591): no year
 * group and no subjects, so "About you" asks.
 */
export function demoProfileNow(): StudentProfile {
  const { grade, primarySubjects, answerStyle } = server.account
  return {
    ...data.demoProfile,
    preferredAnswerLanguage: server.languageUnset ? null : data.demoProfile.preferredAnswerLanguage,
    answerStyle: answerStyle ?? data.demoProfile.answerStyle,
    grade: mapYearGrade() ?? grade ?? (server.newcomer ? '' : data.demoProfile.grade),
    primarySubjects: primarySubjects ?? (server.newcomer ? [] : data.demoProfile.primarySubjects),
    ...chosenInterface(),
  }
}

/** The year group the profile holds now, a code or "" (`demoProfileNow`). */
export function demoGradeNow(): string {
  return demoProfileNow().grade
}

/** A profile write (`PATCH /students/me/profile`): only the fields sent change. */
export function saveDemoProfile({
  grade,
  primarySubjects,
  answerStyle,
}: {
  grade?: string
  primarySubjects?: string[]
  answerStyle?: string
}) {
  server = {
    ...server,
    account: {
      ...server.account,
      ...(grade === undefined ? {} : { grade }),
      ...(answerStyle === undefined ? {} : { answerStyle }),
      ...(primarySubjects === undefined ? {} : { primarySubjects }),
    },
  }
  changed()
}

/** The notification preferences saved on /me, or null before any. */
export function demoNotificationPreferences(): NotificationPreferenceMatrix | null {
  return server.account.notificationPreferences
}

export function saveDemoNotificationPreferences(preferences: NotificationPreferenceMatrix) {
  server = { ...server, account: { ...server.account, notificationPreferences: preferences } }
  changed()
}

/** The roadmap and lessons of the demo knowledge point, with this page's completed lessons. */
export function demoChapterNow() {
  const done = [...completed]
  return { roadmap: demoRoadmap(done, language), lessons: demoLessons(language, done) }
}

export {
  checkDemoAnswer,
  demoAnswerInvalid,
  DEMO_KNOWLEDGE_POINT,
  demoHint,
  demoLessonResult,
  demoTeacherAvailability,
  demoTeacherHelpRequests,
} from '@/dev/demo/data'
