/*
 * The design preview's backend: every API path the in-scope screens call,
 * answered from #116's demo data through `demoSource.ts` (#115).
 *
 * A path missing from this table is answered 404 by `interception.ts` and
 * recorded, never sent anywhere. Writes are acknowledged; those the demo
 * backend keeps (`demoSource.ts`, for the tab's session) are a completed
 * lesson, so the chapter moves on, and Ask's conversations and messages with
 * their answers, so the thread read back holds them.
 */
import { DEMO_SECTIONS_CONVERSATION_ID, demoConversationsFor } from '@/dev/demo/data/conversations'
import { checkDemoGridAnswer, DEMO_GRID_LESSON_ID, demoGridLesson, demoGridLessonResult } from '@/dev/demo/data/gridDrawing'
import {
  checkDemoAnswer,
  demoAnswerInvalid,
  completeLesson,
  createDemoConversation,
  demo,
  demoConversation,
  demoConversationList,
  demoChapterNow,
  demoHint,
  demoLanguage,
  demoLessonResult,
  demoNotificationPreferences,
  demoProfileNow,
  demoReviewDue,
  demoReviewSummary,
  demoTeacherAvailability,
  demoTeacherHelpRequests,
  recordDemoExchange,
  saveDemoProfile,
  saveDemoNotificationPreferences,
  storeDemoLanguage,
} from '@/dev/preview/demoSource'
import { starCountFrom } from '@/dev/preview/surfaces'
import {
  classroomUnavailable,
  demoAvailabilityForPlan,
  demoClassroomPass,
  demoOwnAvailability,
  demoTeacher,
  demoTeacherChangeStatus,
  demoTeacherReply,
  demoTeacherRequestDetail,
  previewAsTeacher,
  saveDemoOwnAvailability,
  TEACHER_JOINS_AFTER_MS,
} from '@/dev/preview/classroom'
import { demoTeacherProfile, demoTeacherRequest, demoTeacherRequests, demoTeacherStats } from '@/dev/preview/teacher'
import {
  demoChildVoiceQuestions,
  demoParentNow,
  demoStudentVoiceQuestions,
  demoTranscription,
  previewAsParent,
  setDemoChildVoiceQuestions,
  setDemoStudentVoiceQuestions,
} from '@/dev/preview/voice'
import {
  demoChildHistory,
  demoChildProgress,
  demoChildReport,
  demoChildReportForWeek,
  demoChildLearningProfile,
  demoChildLearningProgress,
  demoChildSummary,
  demoParentAccountOperations,
  demoParentChildren,
  demoParentReadFails,
} from '@/dev/preview/parent'
import { checkIslandAnswer, completeIslandLesson, islandLesson, islandRoadmap, withIslandLessons, withIslandsAround } from '@/dev/demo/islandLessons'
import { DEMO_TEACHER_NAME } from '@/dev/demo/data'
import { DEMO_BRIDGE_STAR, DEMO_KNOWLEDGE_POINT } from '@/dev/demo/data'
import { DEMO_ANSWER_STYLE_CODES, DEMO_GRADE_CODES } from '@/dev/demo/data/student'
import { isSupportedLanguage } from '@/i18n/languages'
import { commandMessageIds } from '@/services/chat/commandMessageIds'
import type { ChatMessage, ConversationSummary, MessageQuote } from '@/types/chat'
import type { NotificationPreferenceMatrix } from '@/types/notification'
import type { KnowledgeMapResponse, PracticeAnswer } from '@/types/practice'
import type { StudentEntitlement } from '@/types/student'
import type { TeacherHelpRequestNote } from '@/types/teacher'

export type PreviewRequest = {
  method: string
  path: string
  query: URLSearchParams
  body: unknown
  params: Record<string, string>
  /** The bearer token the request carried, if any. */
  token?: string
}

export type PreviewReply = { status: number; data: unknown }

type Handler = (request: PreviewRequest) => unknown

/** A handler's answer that is not a 200: the status and the body, as the backend sends a refusal. */
const REFUSAL = Symbol('refusal')
type Refusal = { [REFUSAL]: number; data: unknown }
const refuse = (status: number, code: string, message: string): Refusal => ({ [REFUSAL]: status, data: { detail: { code, message } } })
const unavailable = () => refuse(503, 'service_unavailable', 'The demo backend failed this read once (parentFails).')
const isRefusal = (data: unknown): data is Refusal => typeof data === 'object' && data !== null && REFUSAL in data

/*
 * The sky as `?sky=` asks (#903): `one`, mathematics alone; `done`, every star
 * lit, so nothing comes next; `fails`, not read until something is pressed (the
 * page's "Try again").
 */
let pressedOnce = false
if (new URLSearchParams(window.location.search).get('sky') === 'fails') window.addEventListener('pointerdown', () => { pressedOnce = true }, { once: true, capture: true })
/** `primary`: the subjects of production, a primary student's three ticked (with `mapYear=6`; the stars carry their years). */
function primarySky(sky: KnowledgeMapResponse): KnowledgeMapResponse {
  const ticked = ['math', 'german', 'english']
  const galaxies = sky.galaxies.filter((galaxy) => [...ticked, 'physics'].includes(galaxy.subjectId))
  return { ...sky, galaxies: galaxies.map((galaxy) => ({ ...galaxy, enrolled: ticked.includes(galaxy.subjectId) })) }
}
function skyAsked(sky: KnowledgeMapResponse, asked: 'one' | 'done'): KnowledgeMapResponse {
  if (asked === 'done') {
    return {
      ...sky,
      galaxies: sky.galaxies.map((galaxy) => ({ ...galaxy, lit: galaxy.total })),
      stars: sky.stars.map((star) => ({ ...star, state: 'lit' as const, recommendation: null, reviewDue: 0, unlitPrerequisiteIds: [] })),
    }
  }
  const nebulae = sky.nebulae.filter((nebula) => nebula.subjectId === 'math')
  const ids = new Set(nebulae.map((nebula) => nebula.topicId))
  return { ...sky, galaxies: sky.galaxies.filter((galaxy) => galaxy.subjectId === 'math'), nebulae, stars: sky.stars.filter((star) => ids.has(star.nebulaId)) }
}

const now = () => new Date().toISOString()
/** The page's star count (`?points=`), which sizes the sky the demo backend answers with. */
const pageStarCount = () => starCountFrom(new URLSearchParams(window.location.search).get('points'))

/*
 * The usage period (#616, stoa-backend#343), set by `?period=`: `soon` (three
 * days left, a parent's), `today` (the last day), `expired` (over, the
 * student's own); anything else is a parent's period months away, which
 * shows no reminder. Days are Zurich days, as the backend counts.
 */
type DemoPeriod = { endsAt: string; state: 'active' | 'expired'; daysLeft: number }
function demoPeriodSetting() {
  return new URLSearchParams(window.location.search).get('period')
}
function zurichDayFromToday(offset: number) {
  const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Zurich', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date())
  return new Date(Date.parse(`${today}T00:00:00Z`) + offset * 86_400_000).toISOString().slice(0, 10)
}
function demoPeriod(): DemoPeriod & { paidBy: 'self' | 'parent' } {
  switch (demoPeriodSetting()) {
    case 'soon': return { endsAt: zurichDayFromToday(3), state: 'active', daysLeft: 3, paidBy: 'parent' }
    case 'today': return { endsAt: zurichDayFromToday(0), state: 'active', daysLeft: 0, paidBy: 'parent' }
    case 'expired': return { endsAt: zurichDayFromToday(-2), state: 'expired', daysLeft: 0, paidBy: 'self' }
    case 'own': return { endsAt: zurichDayFromToday(120), state: 'active', daysLeft: 120, paidBy: 'self' }
    default: return { endsAt: zurichDayFromToday(120), state: 'active', daysLeft: 120, paidBy: 'parent' }
  }
}
const RENEWAL_CONTACT_EMAIL = 'info@stoaedu.ch'

/*
 * The notification preferences as the backend keeps them
 * (`notifications/_preferences.py`): every category, every channel; in the
 * bell and live on, push off; what was saved laid over that. The digest email
 * channel and the three categories no event fell into are retired
 * (stoa-backend#684): taken and ignored, never read back.
 */
const PREFERENCE_CATEGORIES = ['admin_operations', 'teacher_responses']
const PREFERENCE_CHANNELS = ['in_app', 'push', 'realtime']

/** The defaults with `over` laid on them, channel by channel, known channels only (`_merged_preferences`). */
function withDefaults(over: NotificationPreferenceMatrix | null): NotificationPreferenceMatrix {
  return Object.fromEntries(PREFERENCE_CATEGORIES.map((category) => [
    category,
    {
      in_app: true,
      realtime: true,
      push: false,
      ...Object.fromEntries(Object.entries(over?.[category] ?? {}).filter(
        ([channel, enabled]) => PREFERENCE_CHANNELS.includes(channel) && typeof enabled === 'boolean',
      )),
    },
  ]))
}

/** `GET /notifications/preferences`: the demo student's, with what /me saved. */
function notificationPreferences() {
  return {
    userId: demo().demoStudent.id,
    preferences: withDefaults(demoNotificationPreferences()),
    // A teacher's switch; the demo student has no help requests offered to them.
    dispatchEmail: true,
    // A parent's switch (#621).
    weeklyReportEmail: true,
    supportedCategories: PREFERENCE_CATEGORIES,
    supportedChannels: PREFERENCE_CHANNELS,
    updatedAt: null as string | null,
  }
}

/** The address the code goes to, as the backend shows it: the first letter, then stars (`mask_recipient`). */
function maskedAddress(email: string): string {
  const [local, domain] = email.split('@')
  return local && domain ? `${local[0]}${'*'.repeat(Math.max(local.length - 1, 1))}@${domain}` : '***'
}

const field = <T>(body: unknown, name: string): T | undefined =>
  typeof body === 'object' && body !== null ? (body as Record<string, T>)[name] : undefined

/** Exercises answered right on this page, for the lesson's result. */
const answeredRight = new Set<string>()
/** Exercises whose first check was refused under `?answerFails=once` (#733). */
const answerFailedOnce = new Set<string>()

/** Teachers asked for on this page, by conversation. */
const askedForTeacher = new Map<string, { requestId: string; conversationId: string; status: string; createdAt: string; mode: string; teacherName?: string }>()

/** The demo sky as this page's address asks for it. */
async function skyOf(view: 'skeleton' | 'full'): Promise<KnowledgeMapResponse> {
  const sky = (await import('@/dev/preview/lighting')).demoKnowledgeMap(pageStarCount(), view)
  const page = new URLSearchParams(window.location.search)
  const asked = page.get('sky')
  if (asked === 'one' || asked === 'done') return skyAsked(sky, asked)
  if (page.get('mapYears') !== '1' && asked !== 'primary') return sky
  const [{ withDemoYears }, { schoolYearOf }] = await Promise.all([import('@/dev/demo/mapYears'), import('@/features/starmap/fold/schoolYear')])
  return withDemoYears(asked === 'primary' ? primarySky(sky) : sky, schoolYearOf(demoProfileNow().grade), {
    gaps: page.get('mapGaps') === '1',
    lit: (page.get('mapLit') ?? '').split(',').filter(Boolean),
    fresh: page.get('mapFresh') === '1',
    next: page.get('mapNext') ?? '',
  })
}

const routes: Array<[method: string, pattern: string, handler: Handler]> = [
  // Account
  ['GET', '/auth/me', () => (previewAsTeacher() ? demoTeacher : previewAsParent() ? demoParentNow() : demo().demoStudent)],
  // Login review: #fail refuses credentials; the unverified demo address opens
  // the existing verification panel. These replies never contact an identity provider.
  ['POST', '/auth/login', ({ body }) =>
    field<string>(body, 'password')?.includes(DEMO_FAIL_ONCE)
      ? refuse(401, 'invalid_credentials', 'Check your email and password, then try signing in again.')
      : field<string>(body, 'email') === 'unverified@example.com'
        ? refuse(403, 'email_verification_required', 'Verify your email, then sign in again.')
        : { accessToken: 'design-preview', user: demo().demoStudent, onboardingStatus: 'completed' }],
  ['POST', '/auth/email-verification/resend', () => ({
    status: 'sent', emailVerificationStatus: 'pending_verification', emailVerificationRequired: true,
    accountActivationStatus: 'pending_email_verification', resendAllowed: true,
  })],
  ['POST', '/auth/email-verification/confirm', ({ body }) =>
    field<string>(body, 'confirmationCode')?.includes(DEMO_FAIL_ONCE)
      ? refuse(400, 'verification_code_invalid', 'Check the verification code and try again.')
      : { status: 'confirmed', emailVerificationStatus: 'verified', emailVerificationRequired: false,
          accountActivationStatus: 'active', resendAllowed: false }],
  // The invitation link's page (/activate?token=...): any token is the demo student's invitation.
  ['POST', '/auth/invitations/claim', () => ({ status: 'claimed', userId: demo().demoStudent.id, role: 'student', accountNumber: 'S-DEMO-0001' })],
  ['POST', '/auth/logout', () => ({ ok: true })],
  // Deleting the demo account (#651): accepted, nothing is deleted.
  ['DELETE', '/auth/me', () => ({ commandId: 'design-preview-deletion', status: 'deletion_pending', acceptedAt: now() })],
  ['PATCH', '/auth/me/preferences/locale', ({ body }) => {
    const asked = field<string>(body, 'preferredLocale')
    // Stored: an account that had none is no longer asked it (#627).
    if (isSupportedLanguage(asked)) storeDemoLanguage(asked)
    const { preferredLocale, effectiveLocale, supportedLocales } = demo().demoStudent
    return { preferredLocale, effectiveLocale, supportedLocales, updatedAt: now() }
  }],
  // With the lighthouses kept in `demo/lighthouseChat.ts` (stoa-backend#757 not merged).
  ['GET', '/students/me/profile', async () => ({ ...demoProfileNow(), lighthouses: (await import('@/dev/demo/lighthouseChat')).demoLighthouses() })],
  // Kept, so the year group saved on /me or in "About you" is the one read back (#184, #591). As the
  // backend (stoa-backend#310): a year group is one of `choices.grade`, or "" for not said. The answer
  // style (stoa-backend#314, #597) is one of `choices.answerStyle`, "" saves `standard`. Any unknown
  // code refuses the whole request.
  ['PATCH', '/students/me/profile', async ({ body }) => {
    const grade = field<string>(body, 'grade')
    if (typeof grade === 'string' && grade.trim() !== '' && !DEMO_GRADE_CODES.includes(grade.trim())) {
      return refuse(422, 'profile_choice_unknown', 'Choose a year group from the list.')
    }
    const answerStyle = field<string>(body, 'answerStyle')
    if (typeof answerStyle === 'string' && answerStyle !== '' && !DEMO_ANSWER_STYLE_CODES.includes(answerStyle)) {
      return refuse(422, 'profile_choice_unknown', 'Choose an answer style from the list.')
    }
    const primarySubjects = field<string[]>(body, 'primarySubjects')
    // As stoa-backend#757: the whole list, at most two.
    const lighthouses = field<string[]>(body, 'lighthouses')
    if (Array.isArray(lighthouses) && lighthouses.length > 2) return refuse(422, 'lighthouse_limit_exceeded', 'At most two lighthouses.')
    if (Array.isArray(lighthouses)) {
      const { saveDemoLighthouses } = await import('@/dev/demo/lighthouseChat')
      saveDemoLighthouses(lighthouses.filter((id) => typeof id === 'string'))
    }
    saveDemoProfile({
      answerStyle: typeof answerStyle === 'string' ? answerStyle || 'standard' : undefined,
      grade: typeof grade === 'string' ? grade.trim() : undefined,
      primarySubjects: Array.isArray(primarySubjects) ? primarySubjects.filter((id) => typeof id === 'string') : undefined,
    })
    return { ...demoProfileNow(), lighthouses: (await import('@/dev/demo/lighthouseChat')).demoLighthouses() }
  }],
  // The plan and the usage period (stoa-backend#343): every page reads it for the reminder (#616),
  // and Ask takes questions only while it runs (#615). `?period=expired` shows both.
  ['GET', '/students/me/entitlement', (): StudentEntitlement => ({
    effectivePlan: 'standard',
    newUsageAllowed: demoPeriod().state === 'active',
    teacherSupportIncluded: true,
    dailyAiQuestionLimit: null,
    dailyChatMessageLimit: null,
    usagePeriod: demoPeriod(),
    renewalContactEmail: RENEWAL_CONTACT_EMAIL,
  })],
  // A parent's periods, the same `?period=` on the demo student as their child (no parent signs in here).
  ['GET', '/parents/me/usage-period', () => {
    const { endsAt, state, daysLeft } = demoPeriod()
    const student = demo().demoStudent
    return {
      own: { endsAt: zurichDayFromToday(120), state: 'active', daysLeft: 120 },
      children: [{ studentId: student.id, name: student.name, endsAt, state, paidBy: demoPeriodSetting() === 'own' ? 'self' : daysLeft >= 120 ? 'you' : 'other_parent' }],
      renewalContactEmail: RENEWAL_CONTACT_EMAIL,
    }
  }],
  // The password change on /me (#184): the current password with the marker in
  // it is refused, a code with it is refused; anything else goes through.
  // Voice questions (#697, see `voice.ts`): the student's switch and transcription, the parent's switch.
  ['GET', '/students/me/voice-questions', () => demoStudentVoiceQuestions()],
  ['PUT', '/students/me/voice-questions', ({ body }) => {
    const saved = setDemoStudentVoiceQuestions(body)
    return saved === 'invalid' ? refuse(422, 'validation_error', 'allowed must be true or false') : saved
  }],
  ['POST', '/students/me/voice-questions/transcriptions', async ({ body }) => {
    const said = await demoTranscription(body)
    return Array.isArray(said) ? refuse(said[0], said[1], 'Refused by the demo backend.') : said
  }],
  ['GET', '/parents/me/children', () => (demoParentReadFails('children') ? unavailable() : demoParentChildren())],
  ['GET', '/parents/me/children/:id/summary', ({ params }) => (demoParentReadFails('summary') ? unavailable() : demoChildSummary(params.id))],
  // The parent's other pages (#790, see `parent.ts`); `?parentFails=<page>` fails one read.
  ['GET', '/parents/me/account-operations', () => (demoParentReadFails('account') ? unavailable() : demoParentAccountOperations())],
  ['GET', '/parents/me/children/:id/report', ({ params }) => (demoParentReadFails('report') ? unavailable() : demoChildReport(params.id))],
  ['GET', '/parents/me/children/:id/reports/:week', ({ params }) => (demoParentReadFails('report') ? unavailable() : demoChildReportForWeek(params.id, params.week))],
  ['GET', '/parents/me/children/:id/history', ({ params }) => (demoParentReadFails('history') ? unavailable() : demoChildHistory(params.id))],
  ['GET', '/adaptive/parents/me/children/:id/progress', ({ params }) => (demoParentReadFails('progress') ? unavailable() : demoChildProgress(params.id))],
  ['GET', '/parents/me/children/:id/learning-profile', ({ params }) => (demoParentReadFails('profile') ? unavailable() : demoChildLearningProfile(params.id))],
  ['GET', '/parents/me/children/:id/learning-progress', ({ params }) => (demoParentReadFails('learning') ? unavailable() : demoChildLearningProgress(params.id))],
  ['GET', '/parents/me/children/:id/voice-questions', ({ params }) => (demoParentReadFails('voice') ? unavailable() : demoChildVoiceQuestions(params.id))],
  ['PUT', '/parents/me/children/:id/voice-questions', ({ params, body }) => {
    const saved = setDemoChildVoiceQuestions(params.id, body)
    return saved === 'invalid' ? refuse(422, 'validation_error', 'allowed must be true or false') : saved
  }],
  ['POST', '/auth/password-change/request', ({ body }) =>
    field<string>(body, 'currentPassword')?.includes(DEMO_FAIL_ONCE)
      ? refuse(400, 'password_change_credentials_invalid', 'Check the current password and try again.')
      : { status: 'sent', maskedRecipient: maskedAddress(demo().demoStudent.email), expiresAt: Math.floor(Date.now() / 1000) + 600 }],
  ['POST', '/auth/password-change/confirm', ({ body }) =>
    field<string>(body, 'code')?.includes(DEMO_FAIL_ONCE)
      ? refuse(400, 'password_change_verification_failed', 'This code cannot be used. Request a new code and try again.')
      : { status: 'changed' }],

  // Notifications
  ['GET', '/notifications', () => demo().demoNotifications],
  ['POST', '/notifications/:id/read', ({ params }) => {
    const event = demo().demoNotifications.items.find((item) => item.eventId === params.id)
    return event ? { ...event, status: 'read', readAt: now() } : null
  }],
  ['POST', '/notifications/:id/archive', ({ params }) => {
    const event = demo().demoNotifications.items.find((item) => item.eventId === params.id)
    return event ? { ...event, status: 'archived', archivedAt: now() } : null
  }],
  ['POST', '/notifications/read-all', () => ({ ok: true })],
  ['GET', '/notifications/preferences', () => notificationPreferences()],
  // Kept, and answered whole: the app puts the answer straight into its cache,
  // so an answer without the categories took the switch off /me (#184).
  ['PATCH', '/notifications/preferences', ({ body }) => {
    const asked = field<NotificationPreferenceMatrix>(body, 'preferences')
    // Rebuilt from the defaults, as the backend does: what is left out goes back to its default.
    if (asked) saveDemoNotificationPreferences(withDefaults(asked))
    return { ...notificationPreferences(), updatedAt: now() }
  }],

  // Ask
  ['GET', '/conversations', () => demoConversationList()],
  ['POST', '/conversations', async ({ body }) => {
    const initialMessage = field<string>(body, 'initialMessage')?.trim()
    const summary: ConversationSummary = {
      id: `demo-conversation-${Date.now()}`,
      title: initialMessage ? titleOf(initialMessage) : '…',
      // No subject sent: a conversation for any subject, as the backend keeps it (stoa-backend#729).
      subject: field<string>(body, 'subject') ?? null,
      grade: field<string>(body, 'grade') ?? demoProfileNow().grade,
      updatedAt: now(),
    }
    createDemoConversation(summary)
    // The first question goes out with the conversation; its answer comes on the command `initial-<id>`.
    if (initialMessage) recordDemoExchange(summary.id, await exchange(summary.id, `initial-${summary.id}`, initialMessage))
    return { ...summary, messages: [] }
  }],
  ['GET', '/conversations/:id', ({ params }) => demoConversation(params.id) ?? {
    id: params.id, title: '…', subject: 'math', grade: demoProfileNow().grade, updatedAt: now(), messages: [],
  }],
  // A command failed on purpose (#183) says so, as the backend does, and may be sent again with its key.
  // Like the backend (stoa-backend#389), it still carries the broken steps it got
  // so far, which the app must not show (#637).
  ['GET', '/conversations/:id/generation', ({ params, query }) => {
    const key = query.get('idempotencyKey')
    const failed = key !== null && failedOnce.has(key) && !answeredAfterFailing.has(key)
    return failed
      ? { conversationId: params.id, steps: DEMO_BROKEN_STEPS, updatedAt: now(), status: 'failed', retryable: true, failureCategory: 'provider_unavailable' }
      : { conversationId: params.id, steps: [], updatedAt: now(), status: 'completed' }
  }],
  ['GET', '/teacher-help/availability', () => demoAvailabilityForPlan(demoTeacherAvailability)],
  // Kept, as the backend keeps it: the card is drawn from the request read back, not from this answer (#183).
  ['POST', '/teacher-help/request', ({ body }) => {
    const request = {
      requestId: `demo-help-${Date.now()}`,
      conversationId: field<string>(body, 'conversationId') ?? '',
      status: 'pending',
      createdAt: now(),
      // As the backend: left out, a text answer (stoa-backend#480).
      mode: field<string>(body, 'mode') === 'classroom' ? 'classroom' : 'text',
    }
    askedForTeacher.set(request.conversationId, request)
    return request
  }],
  // Taken back while it waits (#543); one the demo data holds, or none, answers 404.
  ['POST', '/teacher-help/conversations/:id/request/withdraw', ({ params }) => {
    const asked = askedForTeacher.get(params.id)
    if (!asked) return null
    const withdrawn = { ...asked, status: 'withdrawn' }
    askedForTeacher.set(params.id, withdrawn)
    return withdrawn
  }],
  // A conversation never handed to a teacher answers 404, as the backend does.
  // A request asked for here is taken by the demo teacher a few seconds later (#696).
  ['GET', '/teacher-help/conversations/:id/request', ({ params }) => {
    const asked = askedForTeacher.get(params.id)
    if (asked?.status === 'pending' && Date.now() - Date.parse(asked.createdAt) > TEACHER_JOINS_AFTER_MS) {
      askedForTeacher.set(params.id, { ...asked, status: 'in_progress', teacherName: DEMO_TEACHER_NAME })
    }
    return demoTeacherHelpRequests.find((request) => request.conversationId === params.id) ?? askedForTeacher.get(params.id) ?? null
  }],

  // The virtual classroom (#696, stoa-backend#467): a seat for the student and for the teacher.
  ['POST', '/conversations/:id/classroom', ({ params }) =>
    classroomUnavailable()
      ? refuse(503, 'classroom_unavailable', 'The classroom is not configured.')
      : demoClassroomPass(`help-${params.id}`)],
  ['POST', '/teachers/me/help-requests/:id/classroom', ({ params }) =>
    classroomUnavailable()
      ? refuse(503, 'classroom_unavailable', 'The classroom is not configured.')
      : demoTeacherRequestDetail(params.id) && demoClassroomPass(`help-${params.id}`)],
  // The teacher's own subjects, hours and status (#768, `?teacherDispatch=`).
  ['GET', '/teachers/me/availability', () => demoOwnAvailability()],
  ['PATCH', '/teachers/me/availability', ({ body }) => saveDemoOwnAvailability(body)],
  // Their list, numbers and profile (`teacher.ts`).
  ['GET', '/teachers/me/help-requests', () => demoTeacherRequests()],
  ['GET', '/teachers/me/stats', () => demoTeacherStats()],
  ['GET', '/teachers/me/profile', () => demoTeacherProfile()],
  ['GET', '/teachers/me/help-requests/:id', ({ params }) => demoTeacherRequest(params.id)],
  // Accepting it, then replying (#705, stoa-backend#479): a reply to a request
  // only offered is refused as the backend refuses it.
  ['PATCH', '/teachers/me/help-requests/:id', ({ params, body }) => {
    const changed = demoTeacherChangeStatus(params.id, field<string>(body, 'status'))
    if (changed === 'ended') return refuse(409, 'help_request_changed', 'This help request changed.')
    const detail = changed && demoTeacherRequestDetail(params.id)
    return detail && {
      requestId: detail.requestId, conversationId: detail.conversationId, studentName: detail.student.name,
      subject: detail.subject, grade: detail.student.grade, status: detail.status, createdAt: now(),
    }
  }],
  ['POST', '/teachers/me/help-requests/:id/notes', ({ params, body }) => {
    const written = demoTeacherReply(params.id, {
      content: field<string>(body, 'content') ?? '',
      richContent: field<TeacherHelpRequestNote['richContent']>(body, 'richContent'),
    })
    if (written === 'not_accepted') {
      return refuse(409, 'help_request_not_accepted', 'Accept the help request before replying.')
    }
    if (written === 'ended') return refuse(409, 'help_request_not_held', 'This help request is not yours.')
    return written
  }],

  // Chapter and practice stage
  ['GET', '/practice/curriculum/catalog', () => demo().demoChapter.catalog],
  // The sky beside the chapter (#501): what the map says of the demo knowledge point and its
  // small stars, at the page's star count. Loaded when asked: nothing of the app before interception.
  // `mapYears=1`: with each star's school year (stoa-backend#760), for the map's fold, fog and lighthouses
  // (`demo/mapYears.ts`); `mapYear=9` the demo student's year, `mapGaps=1` gaps in the roots, `mapLit=<id>,...` lit constellations,
  // `mapNext=<id>` the constellation of the next step, `mapFresh=1` nothing begun (#904).
  ['GET', '/practice/knowledge-map', async ({ query }) => {
    if (new URLSearchParams(window.location.search).get('sky') === 'fails' && !pressedOnce) return unavailable()
    return withIslandLessons(await skyOf(query.get('view') === 'skeleton' ? 'skeleton' : 'full'))
  }],
  // Murmi's lighthouse chat (#834; stoa-backend#756 not merged): the keyword stand-in in `demo/lighthouseChat.ts`,
  // from the candidates the server would build. `lighthouseChat=quota` or `=fail` answers as the server would.
  ['POST', '/students/me/lighthouse-chat', async ({ body }) => {
    const mode = new URLSearchParams(window.location.search).get('lighthouseChat')
    if (mode === 'quota') return refuse(429, 'lighthouse_chat_daily_limit', 'Murmi has chatted enough for today.')
    if (mode === 'fail') return refuse(503, 'lighthouse_chat_unavailable', 'The model did not answer.')
    const [chat, lighting, years, { schoolYearOf }] = await Promise.all([
      import('@/dev/demo/lighthouseChat'),
      import('@/dev/preview/lighting'),
      import('@/dev/demo/mapYears'),
      import('@/features/starmap/fold/schoolYear'),
    ])
    const studentYear = schoolYearOf(demoProfileNow().grade)
    const sky = years.withDemoYears(lighting.demoKnowledgeMap(pageStarCount(), 'full'), studentYear)
    const candidates = await years.demoLighthouseCandidates(sky, studentYear, chat.demoLighthouses())
    return chat.murmiReply(body as Parameters<typeof chat.murmiReply>[0], candidates)
  }],
  // The stars around one in full (#503).
  ['GET', '/practice/knowledge-map/stars', async ({ query }) =>
    withIslandsAround((await import('@/dev/preview/lighting')).demoKnowledgeStars(pageStarCount(), query.get('around')), withIslandLessons(await skyOf('full')))],
  // The demo knowledge point's own, also under the topic the demo sky has gathered it into; the other islands' (`islandLessons.ts`).
  ['GET', '/practice/:subjectId/:topicId/roadmap', async ({ params: { subjectId, topicId } }) => {
    const { roadmap } = demoChapterNow()
    if (subjectId === roadmap.subjectId && topicId === roadmap.topicId) return roadmap
    return islandRoadmap(await skyOf('full'), subjectId, topicId, roadmap)
  }],
  ['GET', '/practice/lessons/:lessonId', ({ params }) =>
    // The grid drawing samples (#744) are a lesson of their own, outside the chapter.
    params.lessonId === DEMO_GRID_LESSON_ID
      ? demoGridLesson(demoLanguage())
      : (islandLesson(params.lessonId) ?? demoChapterNow().lessons.find((lesson) => lesson.id === params.lessonId) ?? null)],
  ['POST', '/practice/challenges/:challengeId/answer', async ({ params, body }) => {
    const onIsland = checkIslandAnswer(params.challengeId, field<PracticeAnswer>(body, 'answer'))
    if (onIsland) return onIsland
    // `?answerFails=once` (#733): each exercise's first check is the backend's
    // 503, the next one is judged; both take a second, so a press made while
    // one is on its way can be tried.
    if (new URLSearchParams(window.location.search).get('answerFails') === 'once') {
      await new Promise((resolve) => window.setTimeout(resolve, 1_000))
      if (!answerFailedOnce.has(params.challengeId)) {
        answerFailedOnce.add(params.challengeId)
        return refuse(503, 'service_unavailable', 'Your answer could not be checked right now.')
      }
    }
    // A drawing on a grid (#744): what is not one is refused as the backend refuses it.
    const drawn = checkDemoGridAnswer(params.challengeId, field<unknown>(body, 'answer'), demoLanguage())
    if (drawn === 'invalid') return refuse(422, 'practice_answer_invalid', 'This is not an answer to this exercise.')
    const answer = field<PracticeAnswer>(body, 'answer')
    // A set of options that cannot be one is refused before it is judged (stoa-backend#593).
    if (!drawn && demoAnswerInvalid(params.challengeId, answer)) return refuse(422, 'practice_answer_invalid', 'This answer cannot be checked.')
    const result = drawn ?? checkDemoAnswer(params.challengeId, answer ?? '', demoLanguage())
    if (result?.correct) answeredRight.add(params.challengeId)
    return result
  }],
  ['POST', '/practice/lessons/:lessonId/complete', ({ params }) => {
    if (params.lessonId === DEMO_GRID_LESSON_ID) {
      const lesson = demoGridLesson(demoLanguage())
      return demoGridLessonResult(lesson.challenges.filter((challenge) => answeredRight.has(challenge.challengeId)).length)
    }
    const onIsland = completeIslandLesson(params.lessonId)
    if (onIsland) return onIsland
    const lesson = demoChapterNow().lessons.find((candidate) => candidate.id === params.lessonId)
    const right = lesson?.challenges.filter((challenge) => answeredRight.has(challenge.challengeId)).length
    const result = demoLessonResult(params.lessonId, right)
    if (result) completeLesson(params.lessonId)
    return result
  }],
  ['POST', '/practice/hints', ({ body }) => demoHint(field<string>(body, 'challengeId') ?? '', demoLanguage())],
  ['GET', '/practice/review/due', () => demoReviewDue()],
  ['GET', '/practice/review/summary', async () => demoReviewSummary((await import('@/dev/preview/lighting')).demoSkyReviewDue(pageStarCount()))],
  ['GET', '/practice/mistakes', () => ({ items: [] })],
]

function compile(pattern: string) {
  const names: string[] = []
  const source = pattern.replace(/:([A-Za-z]+)/g, (_match, name: string) => {
    names.push(name)
    return '([^/]+)'
  })
  return { regex: new RegExp(`^${source}$`), names }
}

const compiled = routes.map(([method, pattern, handler]) => ({ method, pattern, handler, ...compile(pattern) }))

/** The demo answer to one request, or `null` when the preview has none. A handler's `null` is the backend's 404. */
export async function answer(request: Omit<PreviewRequest, 'params'>): Promise<PreviewReply | null> {
  for (const route of compiled) {
    if (route.method !== request.method) continue
    const match = route.regex.exec(request.path)
    if (!match) continue
    const params = Object.fromEntries(route.names.map((name, index) => [name, decodeURIComponent(match[index + 1])]))
    const data = await route.handler({ ...request, params })
    if (isRefusal(data)) return { status: data[REFUSAL], data: data.data }
    return data === null ? { status: 404, data: { detail: 'Not in the demo data' } } : { status: 200, data }
  }
  return null
}

/** A conversation's title, as the backend makes it from the first question: its last line, cut short. */
function titleOf(question: string): string {
  const lines = question.split('\n')
  const line = lines[lines.length - 1].trim() || question
  return line.length > 60 ? `${line.slice(0, 59)}…` : line
}

/** The stand-in answer, in the language the preview is read in, so a German review reads German (#183). */
const REPLY: Record<string, (content: string) => string> = {
  en: (content) => `This is the design preview, so no assistant is answering. You asked: “${content}”.`,
  de: (content) => `Das ist die Designvorschau, deshalb antwortet hier kein Assistent. Deine Frage war: «${content}».`,
  fr: (content) => `Ceci est l’aperçu du design : aucun assistant ne répond ici. Ta question était : « ${content} ».`,
  it: (content) => `Questa è l’anteprima del design: qui non risponde nessun assistente. La tua domanda era: «${content}».`,
}
const replyTo = (content: string) => (REPLY[demoLanguage()] ?? REPLY.en)(content)

/**
 * A question with this in it is answered as one that names a star to go to
 * (#487): the answer carries the physics star Refraction, another galaxy than
 * the maths one the map opens on, so the card and the flight to it can be
 * seen. No assistant reads the question; the marker stands in for the backend
 * recognising the star (stoa-backend#124).
 */
export const DEMO_FIND_STAR = '#star'

/**
 * A question about sine and cosine, in any of the four languages, is
 * answered as one that names the demo knowledge point (#586): the first
 * landing's "Find my own star" offers one in mathematics ("We're doing sine
 * and cosine at school"), and with nothing lit the map draws the path to it,
 * so the walk-through goes on into its chapter and the practice stage.
 */
const DEMO_FINDS_KNOWLEDGE_POINT = /\b(sine|sinus|seno)\b/i

/** The star a question's answer names in the demo backend, if any. */
export function demoTargetFor(content: string): { unitId: string } | null {
  if (content.includes(DEMO_FIND_STAR)) return { unitId: DEMO_BRIDGE_STAR }
  if (DEMO_FINDS_KNOWLEDGE_POINT.test(content)) return { unitId: DEMO_KNOWLEDGE_POINT.unitId }
  return null
}

/**
 * What an answer offers to say next (#682, stoa-backend#443), in the preview's
 * language. A question typed is answered with the first pair; one of those
 * pressed, with the second's one reply; that pressed, with none -- so a
 * follow-up's own replies replacing the earlier ones, and an answer with none,
 * can both be seen.
 */
const DEMO_QUICK_REPLIES: Record<string, [string[], string[]]> = {
  en: [['Can you say that more simply?', 'Give me an example'], ['One more example, please']],
  de: [['Kannst du das einfacher sagen?', 'Gib mir ein Beispiel'], ['Bitte noch ein Beispiel']],
  fr: [['Tu peux le dire plus simplement ?', 'Donne-moi un exemple'], ['Encore un exemple, s’il te plaît']],
  it: [['Puoi dirlo in modo più semplice?', 'Fammi un esempio'], ['Ancora un esempio, per favore']],
}

/** The quick replies the demo answer to `content` carries. */
export function demoQuickRepliesFor(content: string): string[] {
  const [first, second] = DEMO_QUICK_REPLIES[demoLanguage()] ?? DEMO_QUICK_REPLIES.en
  const sets = Object.values(DEMO_QUICK_REPLIES)
  if (sets.some(([, last]) => last.includes(content))) return []
  if (sets.some(([one]) => one.includes(content))) return second
  return first
}

/**
 * "1/3 + 1/4" asked anew is answered in its sections, as the demo's fraction
 * conversation has it: the simple tier goes through such an answer one step at
 * a time only when it has just come (#905).
 */
function demoStepsFor(content: string) {
  if (!content.includes('1/3')) return null
  const conversation = demoConversationsFor(demoLanguage()).find((item) => item.id === DEMO_SECTIONS_CONVERSATION_ID)
  return conversation?.messages.find((message) => message.role === 'assistant') ?? null
}

/** A question and its answer as the backend stores them, with the ids it derives from the command. */
async function exchange(
  conversationId: string,
  idempotencyKey: string,
  content: string,
  quote?: MessageQuote,
): Promise<ChatMessage[]> {
  const { studentMessageId, assistantMessageId } = await commandMessageIds(conversationId, idempotencyKey)
  const askedAt = now()
  const targetUnit = demoTargetFor(content)
  return [
    // Its quote kept, as the backend keeps it, so a step quoted from an answer (#506) reads back.
    { id: studentMessageId, conversationId, role: 'student', content, createdAt: askedAt, status: 'completed', quote: quote ?? null, targetUnit: null },
    {
      id: assistantMessageId,
      conversationId,
      role: 'assistant',
      content: demoStepsFor(content)?.content ?? replyTo(content),
      createdAt: now(),
      status: 'completed',
      targetUnit,
      // A follow-up in plain words, with what to say next (#682).
      structured: demoStepsFor(content)?.structured ?? { kind: 'followUp', quickReplies: demoQuickRepliesFor(content) },
    },
  ]
}

/** A question with this in it fails its first send, so the failed state and its retry can be seen (#183). */
export const DEMO_FAIL_ONCE = '#fail'
/** What a failed command still carried in production (#637): half a sentence, raw Markdown and LaTeX. */
const DEMO_BROKEN_STEPS = [
  'eine Multiplikation. Also: $\\frac{3}{5} \\cdot 20$',
  '**Schritt 2 – Rechnen:** $$\\frac{3 \\cdot 20}{5} = 12$$',
]
const failedOnce = new Set<string>()
const answeredAfterFailing = new Set<string>()

/** Whether this send is the one that fails: the first for its command, with the marker in it. */
export function failsThisTime(content: string, idempotencyKey: string): boolean {
  if (!content.includes(DEMO_FAIL_ONCE)) return false
  if (failedOnce.has(idempotencyKey)) {
    answeredAfterFailing.add(idempotencyKey)
    return false
  }
  failedOnce.add(idempotencyKey)
  return true
}

/**
 * The assistant's answer to a message sent in Ask, as the stream endpoint's
 * events, one per frame: the start, the answer a word at a time, the end, so
 * the sending and streaming states are on screen long enough to be seen
 * (#183). The exchange is stored first, as the backend does, so reading the
 * conversation back afterwards (and after a reload) finds it.
 */
export async function streamedAnswer(
  conversationId: string,
  content: string,
  idempotencyKey: string,
  quote?: MessageQuote,
): Promise<string[]> {
  const messages = await exchange(conversationId, idempotencyKey, content, quote)
  recordDemoExchange(conversationId, messages)
  const reply = messages[1]
  // Each word with the space after it; no lookbehind, which Safari before 16.4 cannot parse (#398).
  const words = reply.content.match(/[^ ]* |[^ ]+$/g) ?? ['']
  const events: (readonly [string, object])[] = [
    ['message_start', { messageId: reply.id, conversationId, role: 'assistant', createdAt: reply.createdAt }],
    ...words.map((delta) => ['message_delta', { messageId: reply.id, delta }] as const),
    ['message_done', { messageId: reply.id, status: 'completed', targetUnit: reply.targetUnit ?? null, structured: reply.structured ?? null }],
  ]
  return events.map(([type, data]) => `event: ${type}\ndata: ${JSON.stringify(data)}\n\n`)
}
