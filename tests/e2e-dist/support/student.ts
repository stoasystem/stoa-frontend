import { createHash } from 'node:crypto'
import type { MockBackend } from './backend'
import { ANSWER_STYLES, GRADES, INTERFACE_MODES } from '../../fakes/profileChoices'

export const STUDENT = {
  id: 'e2e-student-1',
  name: 'Mia Keller',
  email: 'mia.keller@example.test',
  password: 'e2e-password-1',
}
export const ACCESS_TOKEN = 'e2e-access-token'

type Message = {
  id: string
  conversationId: string
  role: string
  content: string
  createdAt: string
  structured?: Record<string, unknown>
  /** `AttachmentSummary`s, as the backend lists a message's files. */
  attachments?: unknown[]
}
type Command = {
  key: string
  conversationId: string
  question: string
  answer: string
  structured?: Record<string, unknown>
  finished: boolean
  failed: boolean
  attempt: number
  reads: number
}
export type Conversation = { id: string; subject: string | null; grade: string; createdAt: string; messages: Message[] }

/**
 * One student and the parts of the backend a student's session touches:
 * sign-in, the first screen, Ask, sign-out. Answers are held back until the
 * test lets them finish (`finish`), so a test can reload the page while one
 * is still being written.
 */
export class StudentWorld {
  /** The map has a second star, "Adding fractions", beside the one it always has. */
  secondStar = false
  /**
   * The subject the map's star is of: each lands on a planet of its own (#859).
   */
  subject: 'math' | 'physics' = 'math'
  /** What the chapter of the map's star is called. */
  chapterName = 'Reducing fractions'
  /** The map has two constellations of the app's own table as well, side by side. */
  neighbours = false
  /** Physics (one route) and English (two) are on the map after mathematics; "Sine" is needed for "Oscillations" in physics. */
  otherSubjects = false
  /** With `otherSubjects`: German as well, so that there is a planet of each kind. */
  german = false
  /** More constellations of mathematics are on the map: enough of them for the carousel to have some far off. */
  farOnes = false
  /** Every constellation of mathematics the app's table has is on the map, a star in each. */
  wholeSubject = false
  /** One of the stars of `neighbours` is lit, by its unit id, and has not lit up on the map yet. */
  neighbourLit = ''
  readonly conversations = new Map<string, Conversation>()
  readonly commands = new Map<string, Command>()
  /** Answers finish on their own after this many reads of their progress, unless held. */
  autoFinishAfterReads: number | null = 2
  /** The next message accepted fails on its first attempt, as one the backend may answer if sent again. */
  failNextRetryably = false
  /**
   * A student who has not started anything (nothing lit, nothing in progress)
   * gets the first landing (#467, #769): the whole view, Murmi beside the
   * recommended star's cluster. Off by default: the other specs are about a
   * student's session, not the onboarding, and open on the galaxy.
   */
  newcomer = false
  /**
   * The profile's year group (stoa-backend#310): a code from `choices.grade`, or "" for none, which
   * has "About you" ask before the first landing (#591). A newcomer with a year group is recommended
   * the star where it starts (reason `grade`), as the read model does.
   */
  grade = 'grade_6_primary'
  primarySubjects: string[] = ['math']
  /** The account's language (`preferredLocale` / `effectiveLocale`), which the app shows once signed in. */
  locale: 'en' | 'de' | 'fr' | 'it' = 'en'
  /** The answer style preset (stoa-backend#314): a code from `choices.answerStyle`, "standard" when never chosen. */
  answerStyle = 'standard'
  /** `choices.answerStyle`: the backend names them in the reader's language; English unless a test says otherwise. */
  answerStyleChoices: { code: string; label: string }[] = ANSWER_STYLES
  /** What `PATCH /students/me/profile` was sent, in order. */
  readonly profileWrites: Record<string, unknown>[] = []
  /**
   * `GET /practice/review/summary` (#593): by default nothing scheduled, so the map's review
   * reminder shows no Murmi. With cards due, the student's star carries them too (`reviewDue`),
   * as the read model would, so the reminder has a star to fly to.
   */
  reviewSummary = { dueCount: 0, scheduledCount: 0, nextDueAt: '2026-09-29T08:00:00Z' }
  /**
   * The star "Reducing fractions" (its chapter is `installChapter`): lit, and not yet seen lit on the
   * map until the map says so (`acknowledged-lit`, #342).
   */
  starLit = false
  private starSeenLit = false
  /**
   * `usagePeriod` of `GET /students/me/entitlement` (stoa-backend#343): running, paid by a parent,
   * unless a test ends it. Ended (`expired`, or `none` for no period), Ask takes no new question (#615).
   */
  usagePeriod: { endsAt: string | null; state: 'active' | 'expired' | 'none'; daysLeft: number | null; paidBy: 'self' | 'parent' | null } = {
    endsAt: '2027-06-30',
    state: 'active',
    daysLeft: 200,
    paidBy: 'parent',
  }
  /**
   * `GET /students/me/voice-questions` (#697): off, as for a child no linked parent has
   * allowed to ask by voice, so Ask's microphone only says how to dictate (#515).
   */
  voiceQuestions = { allowed: false }
  /** The sections an answer to this question comes in (stoa-backend#132); others are text only. */
  readonly sections = new Map<string, Record<string, unknown>>()
  /**
   * The quick replies an answer to this question offers (stoa-backend#443), in its
   * `structured` beside any sections; a follow-up in plain words where it has none.
   */
  readonly quickReplies = new Map<string, string[]>()
  private clock = Date.parse('2026-09-29T08:00:00Z')
  private nextConversation = 1

  constructor(private readonly backend: MockBackend) {}

  now() {
    this.clock += 1000
    return new Date(this.clock).toISOString()
  }

  answerFor(question: string) {
    return `Here is how to think about it: ${question}`
  }

  finish(key: string) {
    const command = this.commands.get(key)
    if (!command) throw new Error(`no command ${key}`)
    this.complete(command)
  }

  /** `GET /students/me/profile`, with the year groups (stoa-backend#310) and answer styles (stoa-backend#314) to choose from. */
  profile() {
    // The interface mode (#901), only where the contract has it, so either side may merge first.
    // Once stoa-backend#803 is on its main, drop this check and always send both.
    const hasInterfaceMode = this.backend.contract.declares('StudentProfileResponse', 'interfaceMode')
    return {
      id: 'e2e-profile-1',
      userId: STUDENT.id,
      name: STUDENT.name,
      email: STUDENT.email,
      grade: this.grade,
      primarySubjects: this.primarySubjects,
      answerStyle: this.answerStyle,
      ...(hasInterfaceMode ? { interfaceMode: 'auto' } : {}),
      guardianStatus: 'linked',
      // stoa-backend#757：灯塔目标，必填；这名学生还没设
      lighthouses: [],
      createdAt: '2026-09-01T08:00:00Z',
      updatedAt: '2026-09-01T08:00:00Z',
      choices: { grade: GRADES, answerStyle: this.answerStyleChoices, ...(hasInterfaceMode ? { interfaceMode: INTERFACE_MODES } : {}) },
    }
  }

  install() {
    const b = this.backend
    const signedIn = (headers: Record<string, string>) => headers.authorization === `Bearer ${ACCESS_TOKEN}`
    const denied = { status: 401, body: { detail: 'Not authenticated' } }
    this.installAskSurroundings()
    this.installKnowledgeMap()
    this.installChapter()

    b.on('POST', '/auth/login', ({ body }) => {
      const { email, password } = body as { email: string; password: string }
      if (email !== STUDENT.email || password !== STUDENT.password) {
        // What the backend answers for a refused sign-in: the security body at the top level.
        return {
          status: 401,
          body: {
            code: 'invalid_credentials',
            message: 'Check your email and password, then try signing in again.',
            correlationId: 'e2e-correlation',
          },
        }
      }
      return { status: 200, body: { accessToken: ACCESS_TOKEN, user: user(this.locale) } }
    })
    b.on('GET', '/auth/me', ({ headers }) => (signedIn(headers) ? { status: 200, body: user(this.locale) } : denied))
    b.on('POST', '/auth/logout', () => ({ status: 204 }))
    b.on('GET', '/notifications', ({ headers }) =>
      signedIn(headers) ? { status: 200, body: { items: [], count: 0 } } : denied,
    )
    b.on('GET', '/students/me/profile', ({ headers }) => (signedIn(headers) ? { status: 200, body: this.profile() } : denied))
    b.on('PATCH', '/students/me/profile', ({ headers, body }) => {
      if (!signedIn(headers)) return denied
      const sent = body as { grade?: string; primarySubjects?: string[]; answerStyle?: string }
      this.profileWrites.push(sent)
      // As the backend: any code in no list refuses the whole request, nothing in it is saved.
      if (sent.grade !== undefined && sent.grade !== '' && !GRADES.some((choice) => choice.code === sent.grade)) {
        return {
          status: 422,
          body: { detail: { code: 'profile_choice_unknown', message: 'Choose a year group from the list.', fields: ['grade'], action: 'correct_input' } },
        }
      }
      if (sent.answerStyle !== undefined && sent.answerStyle !== '' && !ANSWER_STYLES.some((choice) => choice.code === sent.answerStyle)) {
        return {
          status: 422,
          body: { detail: { code: 'profile_choice_unknown', message: 'Choose an answer style from the list.', fields: ['answerStyle'], action: 'correct_input' } },
        }
      }
      if (sent.grade !== undefined) this.grade = sent.grade
      if (sent.answerStyle !== undefined) this.answerStyle = sent.answerStyle || 'standard'
      if (sent.primarySubjects !== undefined) this.primarySubjects = sent.primarySubjects
      return { status: 200, body: this.profile() }
    })
    b.on('GET', '/conversations', ({ headers }) =>
      signedIn(headers)
        ? { status: 200, body: { items: [...this.conversations.values()].map((c) => this.summary(c)), truncated: false } }
        : denied,
    )
    b.on('POST', '/conversations', ({ headers, body }) => {
      if (!signedIn(headers)) return denied
      const { subject, grade, initialMessage } = body as { subject?: string | null; grade: string; initialMessage?: string }
      const id = `e2e-conversation-${this.nextConversation++}`
      // Left out for no particular subject, kept as null as the backend keeps it (stoa-backend#729).
      const conversation: Conversation = { id, subject: subject ?? null, grade, createdAt: this.now(), messages: [] }
      this.conversations.set(id, conversation)
      if (initialMessage) this.accept(conversation, `initial-${id}`, initialMessage)
      return { status: 201, body: this.detail(conversation) }
    })
    b.on('GET', '/conversations/{conv_id}', ({ headers, pathname }) => {
      if (!signedIn(headers)) return denied
      const conversation = this.conversations.get(lastSegment(pathname))
      return conversation ? { status: 200, body: this.detail(conversation) } : { status: 404, body: { detail: 'Not Found' } }
    })
    b.on('POST', '/conversations/{conv_id}/messages/stream', ({ headers, pathname, body }) => {
      if (!signedIn(headers)) return denied
      const conversation = this.conversations.get(pathname.split('/')[2])
      if (!conversation) return { status: 404, body: { detail: 'Not Found' } }
      const { content, idempotencyKey } = body as { content: string; idempotencyKey: string }
      // What the backend does with a retryable failure sent again under the same key:
      // the same command is reopened, no second one is made.
      const failed = this.commands.get(idempotencyKey)
      if (failed?.failed) {
        failed.failed = false
        failed.attempt += 1
        failed.reads = 0
      }
      const student = this.accept(conversation, idempotencyKey, content)
      const { commandId } = commandIds(conversation.id, idempotencyKey)
      return {
        status: 202,
        body: { conversationId: conversation.id, commandId, idempotencyKey, status: 'message_committed', studentMessage: student },
      }
    })
    b.on('GET', '/conversations/{conv_id}/generation', ({ headers, pathname, query }) => {
      if (!signedIn(headers)) return denied
      const conversationId = pathname.split('/')[2]
      const key = query.get('idempotencyKey') ?? ''
      const command = this.commands.get(key)
      if (!command || command.conversationId !== conversationId) {
        // What the backend answers (`AttachmentErrorCode.MESSAGE_COMMAND_NOT_FOUND`): 409, not 404.
        return {
          status: 409,
          body: {
            detail: {
              code: 'message_command_not_found',
              message: 'This message request is unavailable. Send it again.',
              correlationId: 'e2e-correlation',
            },
          },
        }
      }
      if (command.failed) {
        return {
          status: 200,
          body: {
            conversationId,
            commandId: commandIds(conversationId, key).commandId,
            status: 'failed',
            attempt: command.attempt,
            assistantMessageId: null,
            retryable: true,
            failureCategory: 'provider_dependency_error',
            steps: [],
            updatedAt: this.now(),
          },
        }
      }
      command.reads += 1
      if (!command.finished && this.autoFinishAfterReads !== null && command.reads >= this.autoFinishAfterReads) {
        this.complete(command)
      }
      const ids = commandIds(conversationId, key)
      return {
        status: 200,
        body: {
          conversationId,
          commandId: ids.commandId,
          status: command.finished ? 'completed' : 'ai_running',
          attempt: command.attempt,
          assistantMessageId: command.finished ? ids.assistantMessageId : null,
          retryable: null,
          failureCategory: null,
          steps: [],
          updatedAt: this.now(),
        },
      }
    })
  }

  /**
   * The star map read model (stoa-backend#59), as #48 wires it in: a skeleton
   * of every star, and the few stars around one in full (#503).
   */
  private installKnowledgeMap() {
    const halfway = {
      unitId: 'reducing',
      name: 'Reducing fractions',
      nebulaId: 'fractions',
      order: 0,
      // A newcomer has started nothing (the first-sign-in onboarding, #490); anyone else is halfway.
      state: this.newcomer ? 'ready' : 'in_progress',
      progress: this.newcomer ? 0 : 0.5,
      unmetExercises: 2,
      reviewDue: this.reviewSummary.dueCount,
      recommendation: { source: 'system' } as Record<string, unknown>,
      x: 0.5,
      y: 0.5,
      skills: [],
      chapter: this.newcomer ? { lessonCount: 2, lessonsDone: 0, nextLesson: null } : { lessonCount: 2, lessonsDone: 1, nextLesson: null },
    }
    // Beside it in the same constellation, for a world that needs a second star.
    const reducing = halfway
    const own = () =>
      this.starLit ? { ...halfway, state: 'lit', progress: 1, litAt: '2026-09-29T08:00:00Z', litAtSource: 'observed', unmetExercises: 0, recommendation: null, chapter: { lessonCount: 2, lessonsDone: 2, nextLesson: null } } : halfway
    const adding = { ...reducing, unitId: 'adding', name: 'Adding fractions', order: 1, state: 'ready', progress: 0, recommendation: null, x: 0.75 }
    const math = this.subject === 'math'
    const neighbours = [
      { topicId: math ? 'math-circles-similarity-trig' : 'physics-forces', name: 'Circles and trigonometry', stars: ['Circles', 'Similarity', 'Sine'] },
      { topicId: math ? 'math-analytic-geometry' : 'physics-motion-energy', name: 'Line and circle equations', stars: ['Line equations', 'Circle equations'] },
    ]
    const others = [
      { subjectId: 'physics', topicId: 'physics-forces', name: 'Forces', stars: ['Speed', 'Newton'] },
      { subjectId: 'physics', topicId: 'physics-waves-sound-light', name: 'Waves and light', stars: ['Oscillations', 'Light'] },
      { subjectId: 'english', topicId: 'english-verbs', name: 'Tenses', stars: ['Present simple', 'Past simple'] },
      { subjectId: 'english', topicId: 'english-food', name: 'Food', stars: ['Fruit'] },
      ...(this.german ? [{ subjectId: 'german', topicId: 'german-reading', name: 'Reading', stars: ['Stories', 'Poems'] }] : []),
    ]
    const far = [
      ['math-ratio-percent', 'Ratio', 'Percent'],
      ['math-sequences', 'Rows', 'Sums'],
      ['math-linear-equations', 'Balance', 'Unknowns'],
      ['math-functions-basics', 'Graphs', 'Slope'],
      ['math-trig-functions', 'Sine wave', 'Period'],
      ['math-statistics', 'Mean', 'Median'],
      ['math-probability', 'Dice', 'Trees'],
    ].map(([topicId, ...stars]) => ({ subjectId: 'math', topicId, name: topicId, stars }))
    const whole = [
      'counting-to-1000', 'times-divide', 'quantities', 'plane-shapes', 'patterns-logic', 'fractions-decimals', 'angles-area', 'data-chance', 'rational-powers', 'symmetry',
      'solids', 'probability', 'linear-equations', 'sets-complex', 'ratio-percent', 'quadratics', 'functions-basics', 'triangles-proof', 'exponentials', 'circles-similarity-trig',
      'vectors', 'statistics', 'trig-functions', 'sequences', 'analytic-geometry', 'dot-product', 'distributions', 'calculus', 'conics', 'integral',
    ].map((id) => ({ subjectId: 'math', topicId: `math-${id}`, name: id, stars: [id] }))
    const beside = () => [...(this.wholeSubject ? whole : []), ...(this.farOnes ? far : []), ...(this.neighbours ? neighbours.map((one) => ({ subjectId: this.subject, ...one })) : []), ...(this.otherSubjects ? others : [])]
    const galaxies = () => Object.entries({ physics: 'Physics', english: 'English', ...(this.german ? { german: 'German' } : {}) }).filter(() => this.otherSubjects).map(([subjectId, name]) => ({ subjectId, name, lit: 0, total: others.filter((one) => one.subjectId === subjectId).flatMap((one) => one.stars).length, enrolled: true }))
    const neighbourStars = () => beside().flatMap(({ topicId, stars }) => stars.map((name, order) => ({ ...adding, unitId: name.toLowerCase().replace(' ', '-'), name, nebulaId: topicId, order }))).map((star) => (star.unitId === this.neighbourLit ? { ...star, state: 'lit', progress: 1, litAt: '2026-09-29T08:00:00Z', litAtSource: 'observed', unmetExercises: 0 } : star))
    this.backend.on('GET', '/practice/review/summary', ({ headers }) =>
      headers.authorization === `Bearer ${ACCESS_TOKEN}` ? { status: 200, body: this.reviewSummary } : { status: 401, body: { detail: 'Not authenticated' } },
    )
    this.backend.on('GET', '/practice/knowledge-map/stars', () => ({
      status: 200,
      body: {
        subjectId: this.subject,
        focus: 'reducing',
        stars: [
          { ...own(), relation: 'focus', prerequisiteUnitIds: [], practiceSets: [] },
          ...(this.secondStar ? [{ ...adding, relation: 'nebula', prerequisiteUnitIds: [], practiceSets: [] }] : []),
        ],
      },
    }))
    // Read when asked: "About you" saves a year group, and the sky read again recommends by it.
    const graded = () =>
      this.newcomer && GRADES.some((choice) => choice.code === this.grade)
        ? { ...reducing, recommendation: { source: 'system', reason: 'grade', relatedUnitId: null } }
        : own()
    this.backend.on('GET', '/practice/knowledge-map', () => ({
      status: 200,
      body: {
        view: 'skeleton',
        subjectId: this.subject,
        galaxies: [{ subjectId: this.subject, name: math ? 'Mathematics' : 'Physics', lit: 0, total: 1, enrolled: true }, ...galaxies()],
        nebulae: [{ topicId: 'fractions', name: 'Fractions', order: 0, subjectId: this.subject }, ...beside().map(({ topicId, name, subjectId }, i) => ({ topicId, name, order: i + 1, subjectId }))],
        stars: [graded(), ...(this.secondStar ? [adding] : []), ...neighbourStars()],
        prerequisites: this.otherSubjects && this.neighbours ? [{ from: 'sine', to: 'oscillations' }] : [],
        summary: { lit: this.starLit ? 1 : 0, total: 1, streakDays: 0, score: 0 },
        ...((this.starLit || this.neighbourLit) && !this.starSeenLit ? { unacknowledgedLit: [this.neighbourLit || 'reducing'] } : {}),
      },
    }))
    this.backend.on('POST', '/practice/knowledge-map/acknowledged-lit', ({ body }) => {
      this.starSeenLit = true
      return { status: 200, body: { acknowledged: (body as { unitIds: string[] }).unitIds } }
    })
  }

  /** The chapters behind the stars: a star's open card reads them ahead, so every world has them. */
  private installChapter() {
    const units = [
      { id: 'reducing', title: this.chapterName, order: 0 },
      { id: 'adding', title: 'Adding fractions', order: 1 },
    ]
    const lessonsOf = (unitId: string) => [1, 2].map((n) => ({ id: `${unitId}-${n}`, title: `Step ${n}`, order: n, unitId }))
    const place = { gradeLevel: '8', topicId: 'fractions', subjectId: this.subject }
    this.backend.on('GET', '/practice/curriculum/catalog', () => ({
      status: 200,
      body: {
        subjects: [],
        topics: [],
        units: units.map((unit) => ({ ...place, ...unit, description: '', rolloutState: 'active' })),
        lessons: units.flatMap((unit) =>
          lessonsOf(unit.id).map(({ id, title, unitId }) => ({ ...place, id, unitId, title, objective: '', difficulty: 'intro', estimatedMinutes: 5, rolloutState: 'active', exerciseCount: 1, source: 'e2e' })),
        ),
        rolloutSubjects: [this.subject],
        includePreview: false,
        source: 'e2e',
      },
    }))
    this.backend.on('GET', '/practice/{subject_id}/{topic_id}/roadmap', () => ({
      status: 200,
      body: {
        ...place,
        topic: { id: 'fractions', subjectId: this.subject, gradeLevel: '8', title: 'Fractions', description: '', progress: 0 },
        progress: 0,
        currentLessonId: 'reducing-2',
        units: units.map((unit) => ({
          ...unit,
          description: '',
          lessons: lessonsOf(unit.id).map((lesson) => ({
            ...place,
            ...lesson,
            status: unit.id === 'reducing' && (lesson.order === 1 || this.starLit) ? 'completed' : lesson.order === 2 && unit.id === 'reducing' ? 'current' : 'available',
            estimatedMinutes: 5,
            challengeCount: 1,
          })),
        })),
      },
    }))
    // One exercise each; the last one of "Reducing fractions" lights it.
    const exercise = (lessonId: string) => ({ ...place, challengeId: `${lessonId}-e1`, lessonId, unitId: lessonId.slice(0, -2), topic: 'Fractions' })
    this.backend.on('GET', '/practice/lessons/{lesson_id}', ({ pathname }) => {
      const id = pathname.split('/')[3]
      return {
        status: 200,
        body: {
          ...place, id, unitId: id.slice(0, -2), title: `Step ${id.slice(-1)}`, topic: 'Fractions', difficulty: 'intro', status: 'available', estimatedMinutes: 5,
          challenges: [{ ...exercise(id), type: 'multiple_choice', prompt: 'Pick B', options: ['A', 'B'], hintAvailable: false }],
        },
      }
    })
    this.backend.on('POST', '/practice/challenges/{challenge_id}/answer', ({ pathname }) => {
      if (pathname.includes('reducing-2')) this.starLit = true
      return { status: 200, body: { attemptId: 'a1', challengeId: pathname.split('/')[3], correct: true, standardAnswer: 'B', explanation: 'B is right.', feedback: 'Right.', retryAllowed: false, attemptsRemaining: 0 } }
    })
    this.backend.on('POST', '/practice/lessons/{lesson_id}/complete', ({ pathname }) => ({
      status: 200,
      body: { ...place, lessonId: pathname.split('/')[3], correctCount: 1, totalCount: 1, progressPoints: 10, studyStreak: 1, timeSpentSeconds: 30, mistakes: [] },
    }))
  }

  private installAskSurroundings() {
    const b = this.backend
    b.on('GET', '/teacher-help/availability', () => ({ status: 200, body: { online: false, availableTeachers: 0 } }))
    // The student's plan and usage period, as stoa-backend#343 shapes it (no trial fields since).
    // Every page reads it too, for the usage period reminder (#616).
    b.on('GET', '/students/me/entitlement', () => ({
      status: 200,
      body: {
        effectivePlan: 'standard',
        newUsageAllowed: this.usagePeriod.state === 'active',
        teacherSupportIncluded: true,
        dailyAiQuestionLimit: null,
        dailyChatMessageLimit: null,
        usagePeriod: this.usagePeriod,
        renewalContactEmail: 'info@stoaedu.ch',
      },
    }))
    // Whether the student may ask by voice (#697); Ask's host reads it on every student page.
    b.on('GET', '/students/me/voice-questions', () => ({ status: 200, body: this.voiceQuestions }))
    // What the backend answers for a conversation nobody asked a teacher about.
    b.on('GET', '/teacher-help/conversations/{conv_id}/request', () => ({
      status: 404,
      body: { detail: 'This conversation was never escalated to a teacher' },
    }))
    // The virtual classroom (#696, stoa-backend#467) as the backend answers it
    // until its whiteboard and voice are configured: the classroom says it is unavailable.
    b.on('POST', '/conversations/{conv_id}/classroom', () => ({
      status: 503,
      body: {
        detail: {
          code: 'classroom_unavailable',
          message: 'The classroom is not available right now.',
          correlationId: 'e2e-correlation',
          action: 'retry_later',
        },
      },
    }))
    // What the backend answers for a student with no evidence yet (stoasystem/stoa-backend#81):
    // every supported subject, whatever subject is asked about, all counts at zero.
    b.on('GET', '/adaptive/students/me/memory', () => ({
      status: 200,
      body: {
        studentId: STUDENT.id,
        roleView: 'student',
        locale: {
          effectiveLocale: 'de',
          contentLanguage: 'de',
          supportedLocales: ['de', 'en', 'fr', 'it'],
          canonicalValuesStable: true,
        },
        subjects: [
          { id: 'math', label: 'Mathematics', rolloutState: 'active' },
          { id: 'physics', label: 'Physics', rolloutState: 'foundation' },
          { id: 'german', label: 'German', rolloutState: 'foundation' },
          { id: 'english', label: 'English', rolloutState: 'foundation' },
        ],
        subjectActivity: [
          {
            subject: 'math',
            label: 'Mathematics',
            rolloutState: 'active',
            questionCount: 0,
            aiResolvedCount: 0,
            teacherEscalationCount: 0,
            feedbackAverage: null,
          },
          {
            subject: 'physics',
            label: 'Physics',
            rolloutState: 'foundation',
            questionCount: 0,
            aiResolvedCount: 0,
            teacherEscalationCount: 0,
            feedbackAverage: null,
          },
          {
            subject: 'german',
            label: 'German',
            rolloutState: 'foundation',
            questionCount: 0,
            aiResolvedCount: 0,
            teacherEscalationCount: 0,
            feedbackAverage: null,
          },
          {
            subject: 'english',
            label: 'English',
            rolloutState: 'foundation',
            questionCount: 0,
            aiResolvedCount: 0,
            teacherEscalationCount: 0,
            feedbackAverage: null,
          },
        ],
        weakTopics: [],
        strengthTopics: [],
        memorySnapshots: [],
        recommendations: [],
        sequencingSummary: {
          recommendedCount: 0,
          topCandidateType: null,
          topTopicId: null,
          topConfidence: null,
          activeAssignments: 0,
          completedAssignments: 0,
          skippedAssignments: 0,
          archivedAssignments: 0,
          explanation: 'No reviewed next-work recommendation is available from current signals.',
        },
        freshness: { status: 'empty', staleCount: 0 },
        updatedAt: '2026-09-29T08:00:00Z',
      },
    }))
  }

  private accept(conversation: Conversation, key: string, question: string): Message {
    const ids = commandIds(conversation.id, key)
    const existing = conversation.messages.find((message) => message.id === ids.studentMessageId)
    if (existing) return existing
    const student = { id: ids.studentMessageId, conversationId: conversation.id, role: 'user', content: question, createdAt: this.now() }
    conversation.messages.push(student)
    const failed = this.failNextRetryably
    this.failNextRetryably = false
    this.commands.set(key, {
      key,
      conversationId: conversation.id,
      question,
      answer: this.answerFor(question),
      structured: this.structuredFor(question),
      finished: false,
      failed,
      attempt: 1,
      reads: 0,
    })
    return student
  }

  private structuredFor(question: string): Record<string, unknown> | undefined {
    const sections = this.sections.get(question)
    const replies = this.quickReplies.get(question)
    if (!replies) return sections
    return { ...(sections ?? { kind: 'followUp' }), quickReplies: replies }
  }

  private complete(command: Command) {
    if (command.finished) return
    command.finished = true
    const conversation = this.conversations.get(command.conversationId)!
    conversation.messages.push({
      id: commandIds(command.conversationId, command.key).assistantMessageId,
      conversationId: command.conversationId,
      role: 'assistant',
      content: command.answer,
      createdAt: this.now(),
      ...(command.structured ? { structured: command.structured } : {}),
    })
  }

  private summary(conversation: Conversation) {
    const last = conversation.messages[conversation.messages.length - 1]
    return {
      id: conversation.id,
      title: conversation.messages[0]?.content.slice(0, 60) ?? 'New conversation',
      subject: conversation.subject,
      grade: conversation.grade,
      updatedAt: last?.createdAt ?? conversation.createdAt,
      lastMessagePreview: last?.content.slice(0, 120) ?? null,
    }
  }

  private detail(conversation: Conversation) {
    return { ...this.summary(conversation), messages: conversation.messages.map((message) => ({ ...message })) }
  }
}

function user(locale: string) {
  return {
    id: STUDENT.id,
    name: STUDENT.name,
    email: STUDENT.email,
    role: 'student',
    preferredLocale: locale,
    effectiveLocale: locale,
    mustChangePassword: false,
  }
}


function lastSegment(pathname: string) {
  return pathname.split('/').filter(Boolean).pop() ?? ''
}

/** The backend's message ids: UUIDv5 from the conversation and the idempotency key (`stoa.conversation.send.v1`). */
export function commandIds(conversationId: string, key: string) {
  const commandId = uuid5('6ba7b811-9dad-11d1-80b4-00c04fd430c8', `stoa.conversation.send.v1:${conversationId}:${key}`)
  return {
    commandId,
    studentMessageId: uuid5(commandId, 'student-message'),
    assistantMessageId: uuid5(commandId, 'assistant-message'),
  }
}

function uuid5(namespace: string, name: string) {
  const bytes = createHash('sha1')
    .update(Buffer.from(namespace.replace(/-/g, ''), 'hex'))
    .update(name, 'utf8')
    .digest()
    .subarray(0, 16)
  bytes[6] = (bytes[6] & 0x0f) | 0x50
  bytes[8] = (bytes[8] & 0x3f) | 0x80
  const hex = bytes.toString('hex')
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`
}
