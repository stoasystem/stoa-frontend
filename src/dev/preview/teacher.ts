/*
 * The demo teacher's own pages in the design preview: the request list, its
 * numbers, the profile, and what the preparation table shows of the demo
 * request. Dev server only; `classroom.ts` keeps where the demo request
 * (`demo-help-1`) stands and what the teacher saved on Availability.
 *
 * Five requests, newest first as the backend sends them, so finished ones
 * stand between open ones: no subject; offered for the classroom and at risk;
 * resolved; the demo request, answered late; resolved with a low priority.
 * Only the demo request can be accepted and answered; the others open to read.
 */
import { DEMO_KNOWLEDGE_POINT, localize, type Localized } from '@/dev/demo/sky/demoSky'
import {
  DEMO_CLASSROOM_REQUEST_ID,
  demoOwnAvailability,
  demoTeacher,
  demoTeacherRequestDetail,
} from '@/dev/preview/classroom'
import { demo } from '@/dev/preview/demoSource'
import type { SupportedLanguage } from '@/i18n/languages'
import type {
  TeacherHelpRequestDetail,
  TeacherHelpRequestSummary,
  TeacherPrepQuestion,
  TeacherProfile,
  TeacherSlaSnapshot,
  TeacherStats,
} from '@/types/teacher'

const L = (en: string, de: string, fr: string, it: string): Localized => ({ en, de, fr, it })
const say = (text: Localized) => localize(text, (demo().demoStudent.preferredLanguage ?? 'en') as SupportedLanguage)

const opened = Date.now()
const minutesAgo = (minutes: number) => new Date(opened - minutes * 60_000).toISOString()

const TARGET_MINUTES = 30
const sla = (status: TeacherSlaSnapshot['status'], elapsed: number | null = null): TeacherSlaSnapshot => ({
  status,
  requestToFirstActionMinutes: elapsed,
  targetMinutes: TARGET_MINUTES,
})

type OtherRequest = Omit<TeacherHelpRequestSummary, 'conversationId' | 'requestMessage'> & { asked: Localized }

const others: OtherRequest[] = [
  {
    requestId: 'demo-help-2',
    studentId: 'demo-student-2',
    studentName: 'Noah Meier',
    subject: null,
    grade: 'grade_8_secondary',
    status: 'pending',
    mode: 'text',
    priority: 'medium',
    createdAt: minutesAgo(4),
    sla: sla('within_target'),
    asked: L(
      'How do I plan my revision for three tests in one week?',
      'Wie plane ich das Lernen für drei Prüfungen in einer Woche?',
      'Comment organiser mes révisions pour trois contrôles en une semaine ?',
      'Come organizzo il ripasso per tre verifiche in una settimana?',
    ),
  },
  {
    requestId: 'demo-help-3',
    studentId: 'demo-student-3',
    studentName: 'Alessandra Bernasconi-Zimmermann',
    subject: 'physics',
    grade: 'grade_secondary_ii',
    status: 'pending',
    mode: 'classroom',
    priority: 'high',
    createdAt: minutesAgo(24),
    sla: sla('at_risk'),
    asked: L(
      'Why does the acceleration stay $9.81\\,\\mathrm{m/s^2}$ at the top of the throw, when the ball stands still there?',
      'Warum bleibt die Beschleunigung im höchsten Punkt des Wurfs $9.81\\,\\mathrm{m/s^2}$, wenn der Ball dort stillsteht?',
      "Pourquoi l'accélération reste-t-elle de $9.81\\,\\mathrm{m/s^2}$ au sommet du lancer, alors que la balle s'y arrête ?",
      "Perché l'accelerazione resta $9.81\\,\\mathrm{m/s^2}$ nel punto più alto del lancio, se lì la palla è ferma?",
    ),
  },
  {
    requestId: 'demo-help-4',
    studentId: 'demo-student-4',
    studentName: 'Emma Rossi',
    subject: 'math',
    grade: 'grade_7_secondary',
    status: 'resolved',
    mode: 'text',
    priority: 'medium',
    createdAt: minutesAgo(65),
    firstTeacherActionAt: minutesAgo(53),
    sla: sla('within_target', 12),
    asked: L(
      'Is $-3^2$ the same as $(-3)^2$?',
      'Ist $-3^2$ dasselbe wie $(-3)^2$?',
      'Est-ce que $-3^2$ est la même chose que $(-3)^2$ ?',
      '$-3^2$ è la stessa cosa di $(-3)^2$?',
    ),
  },
  {
    requestId: 'demo-help-5',
    studentId: 'demo-student-5',
    studentName: 'Liam Favre',
    subject: 'math',
    grade: 'grade_6_primary',
    status: 'resolved',
    mode: 'text',
    priority: 'low',
    createdAt: minutesAgo(26 * 60),
    firstTeacherActionAt: minutesAgo(25 * 60),
    sla: sla('breached', 60),
    asked: L(
      'How do I turn 0.75 into a fraction?',
      'Wie mache ich aus 0.75 einen Bruch?',
      'Comment transformer 0.75 en fraction ?',
      'Come trasformo 0.75 in una frazione?',
    ),
  },
]

const DEMO_ASKED_MINUTES_AGO = 95

function summary({ asked, ...request }: OtherRequest): TeacherHelpRequestSummary {
  return { ...request, conversationId: `${request.requestId}-conversation`, requestMessage: say(asked) }
}

function demoRequestSummary(): TeacherHelpRequestSummary | null {
  const detail = demoTeacherRequest(DEMO_CLASSROOM_REQUEST_ID)
  return detail && {
    requestId: detail.requestId,
    conversationId: detail.conversationId,
    studentId: detail.student.id,
    studentName: detail.student.name,
    subject: detail.subject,
    grade: detail.student.grade,
    status: detail.status,
    mode: detail.mode,
    requestMessage: detail.requestMessage,
    priority: 'medium',
    createdAt: minutesAgo(DEMO_ASKED_MINUTES_AGO),
    firstTeacherActionAt: detail.firstTeacherActionAt,
    sla: detail.sla,
  }
}

/** `GET /teachers/me/help-requests`: by when they came in, whatever became of them. */
export function demoTeacherRequests(): { items: TeacherHelpRequestSummary[] } {
  const own = demoRequestSummary()
  return {
    items: [...others.map(summary), ...(own ? [own] : [])].sort((a, b) => b.createdAt.localeCompare(a.createdAt)),
  }
}

/** `GET /teachers/me/stats`, counted from the list. */
export function demoTeacherStats(): TeacherStats {
  const { items } = demoTeacherRequests()
  return {
    pendingRequests: items.filter((request) => request.status === 'pending').length,
    resolvedToday: items.filter((request) => request.status === 'resolved' && request.createdAt > minutesAgo(24 * 60)).length,
    averageResponseTimeMinutes: 38,
  }
}

/** `GET /teachers/me/help-requests/:id`: the demo request with its preparation table, or one of the others. */
export function demoTeacherRequest(requestId: string): TeacherHelpRequestDetail | null {
  const detail = demoTeacherRequestDetail(requestId)
  if (detail) {
    const accepted = detail.status === 'in_progress' || detail.status === 'resolved'
    const asked = detail.messages.filter((message) => message.role === 'student')
    const question = (message?: (typeof asked)[number]): TeacherPrepQuestion | null =>
      message ? { messageId: message.id, content: message.content, createdAt: message.createdAt } : null
    return {
      ...detail,
      sla: accepted ? sla('breached', 42) : sla('at_risk'),
      firstTeacherActionAt: accepted ? minutesAgo(DEMO_ASKED_MINUTES_AGO - 42) : undefined,
      firstQuestion: question(asked[0]),
      lastQuestion: asked.length > 1 ? question(asked[asked.length - 1]) : null,
      uploads: [],
      askedStars: [{ unitId: DEMO_KNOWLEDGE_POINT.unitId, title: say(DEMO_KNOWLEDGE_POINT.name) }],
      commonErrorCause: null,
      aiHelpedStars: [],
    }
  }
  const other = others.find((request) => request.requestId === requestId)
  if (!other) return null
  const { studentId, studentName, grade, ...request } = summary(other)
  const message = {
    id: `${requestId}-m1`,
    conversationId: request.conversationId,
    role: 'student' as const,
    content: request.requestMessage ?? '',
    createdAt: request.createdAt,
    status: 'sent' as const,
  }
  return {
    ...request,
    student: { id: studentId ?? '', name: studentName, grade },
    messages: [message],
    notes: [],
    firstQuestion: { messageId: message.id, content: message.content, createdAt: message.createdAt },
    lastQuestion: null,
    uploads: [],
    askedStars: [],
    commonErrorCause: null,
    aiHelpedStars: [],
  }
}

/** `GET /teachers/me/profile`: the subjects and hours are those of Availability. */
export function demoTeacherProfile(): TeacherProfile {
  const own = demoOwnAvailability()
  return {
    id: demoTeacher.id,
    userId: demoTeacher.id,
    name: demoTeacher.name,
    email: demoTeacher.email,
    accountStatus: 'active',
    availabilityStatus: own.status ?? 'available',
    subjects: own.subjects,
    weeklyAvailability: own.weeklyAvailability,
    createdAt: '2026-08-10T08:00:00.000Z',
    updatedAt: '2026-09-28T08:00:00.000Z',
  }
}
