/*
 * The demo parent's other pages in the design preview (#790), with `?role=parent`:
 * the account and family page, the weekly report (the latest and three weeks
 * before it, each week its own `/reports/{week}`), the practice progress and
 * the learning history of the demo student. Dev server only.
 *
 *   ?parentFails=<page>   that page's read fails until "Try again":
 *                         `account`, `report`, `progress`, `history`,
 *                         `summary`, `children`
 *
 * Shapes as the backend answers them (stoa-backend `parents.py`,
 * `adaptive_learning_service.parent_progress_signal`).
 */
import { DEMO_STUDENT_ID } from '@/dev/demo/data/student'
import { demo } from '@/dev/preview/demoSource'
import type { ParentProgressResponse } from '@/types/learningOperations'
import type { ChildLearningHistoryResponse } from '@/types/parent'
import type { ParentAccountOperations } from '@/types/parentAccountOperations'
import type { ParentChildReportDetail, ParentChildReportState } from '@/types/parentReport'

const setting = (name: string) => new URLSearchParams(window.location.search).get(name)


/*
 * `?parentFails=<page>`: the first read of that page fails, the next goes
 * through, so the error's "Try again" can be seen working.
 */
const failedOnce = new Set<string>()
export function demoParentReadFails(page: string): boolean {
  if (setting('parentFails') !== page || failedOnce.has(page)) return false
  failedOnce.add(page)
  return true
}

/** `GET /parents/me/account-operations`. */
export function demoParentAccountOperations(): ParentAccountOperations {
  const student = demo().demoStudent
  const today = new Date().toISOString().slice(0, 10)
  const verified = {
    emailVerificationStatus: 'verified',
    accountActivationStatus: 'active',
    supportRecoveryState: 'none',
    supportAction: 'none',
    resendAllowed: false,
    emailVerificationResendCount: 1,
    emailVerifiedAt: new Date(Date.now() - 40 * 86_400_000).toISOString(),
  }
  const usage = {
    studentId: DEMO_STUDENT_ID,
    quotaPeriod: today,
    action: 'question_submission',
    consumed: 4,
    limit: 20,
    remaining: 16,
    supportAction: 'none',
    explanationCode: 'counter_matches_ledger',
    unreconciled: false,
  }
  return {
    parentId: 'demo-parent-1',
    parent: { userId: 'demo-parent-1', email: 'sandra.keller@example.com', name: 'Sandra Keller', role: 'parent', verification: verified },
    billing: { status: 'active' },
    children: [
      {
        studentId: DEMO_STUDENT_ID,
        // No name on the profile: the row shows the email once (#790).
        profile: { userId: DEMO_STUDENT_ID, email: student.email, name: '', role: 'student', verification: verified },
        binding: { status: 'active', relationship: 'parent' },
        usage,
      },
    ],
    usage: [
      usage,
      {
        studentId: DEMO_STUDENT_ID,
        quotaPeriod: today,
        action: 'chat_message',
        consumed: 12,
        limit: 10,
        remaining: 0,
        supportAction: 'review_counter_and_entitlement',
        explanationCode: 'counter_over_limit',
        explanationParams: { counter: 12, limit: 10 },
        unreconciled: true,
      },
    ],
    supportState: { state: 'attention', blockers: [], warnings: ['usage_unreconciled'] },
  }
}

/** The Monday `weeksBack` weeks before this week's, `YYYY-MM-DD`. */
function mondayWeeksBack(weeksBack: number) {
  const day = new Date()
  day.setUTCHours(0, 0, 0, 0)
  day.setUTCDate(day.getUTCDate() - ((day.getUTCDay() + 6) % 7) - 7 * weeksBack)
  return day.toISOString().slice(0, 10)
}

function addDays(day: string, days: number) {
  const date = new Date(`${day}T00:00:00Z`)
  date.setUTCDate(date.getUTCDate() + days)
  return date.toISOString().slice(0, 10)
}

/** The weeks with a report: last week (the latest) and the three before it. */
const REPORT_WEEKS = [1, 2, 3, 4]

function reportFor(week: string, index: number): ParentChildReportDetail {
  const asked = 9 - index * 2
  return {
    reportId: `demo-report-${week}`,
    parentId: 'demo-parent-1',
    studentId: DEMO_STUDENT_ID,
    weekStart: week,
    weekEnd: addDays(week, 6),
    usageCount: asked,
    aiResolved: asked - 2,
    teacherResolved: 1,
    weakKnowledgePoints: [],
    recommendations: '',
    recommendationItems: ['Ten minutes of fractions practice on two evenings.', 'Ask about the steps, not only the answer.'],
    stats: {
      questionsAsked: asked,
      aiResolved: asked - 2,
      teacherHelpRequests: 1,
      practiceLessonsCompleted: 3 - Math.min(index, 2),
      mistakesLogged: 2 + index,
    },
    summary: `A steady week: ${asked} questions, mostly about fractions, and the practice lessons were finished.`,
    strengths: ['Explains the steps in their own words.'],
    weakTopics: [{ topic: 'Adding fractions', note: 'Common denominators still slip now and then.' }],
    teacherNote: null,
    generatedAt: new Date(`${addDays(week, 7)}T06:00:00Z`).toISOString(),
    emailStatus: 'sent',
    reportStatus: 'email_sent',
  }
}

const missing: ParentChildReportState = { status: 'missing', report: null, message: 'No weekly report is available yet.' }

/** `GET /parents/me/children/:id/report`: the latest week's. */
export function demoChildReport(childId: string): ParentChildReportState | null {
  if (childId !== DEMO_STUDENT_ID) return null
  return { status: 'available', report: reportFor(mondayWeeksBack(REPORT_WEEKS[0]), 0) }
}

/** `GET /parents/me/children/:id/reports/:week`: that week's, or missing. */
export function demoChildReportForWeek(childId: string, week: string): ParentChildReportState | null {
  if (childId !== DEMO_STUDENT_ID) return null
  const index = REPORT_WEEKS.findIndex((back) => mondayWeeksBack(back) === week)
  return index === -1 ? missing : { status: 'available', report: reportFor(week, index) }
}

/** `GET /adaptive/parents/me/children/:id/progress`. */
export function demoChildProgress(childId: string): ParentProgressResponse | null {
  if (childId !== DEMO_STUDENT_ID) return null
  const assignment = (id: string, status: string, title: string, topic: string) => ({
    assignmentId: id,
    studentId: DEMO_STUDENT_ID,
    status,
    sourceType: 'automation',
    sourceId: 'demo',
    title,
    subject: 'math',
    topicIds: [topic],
    rationale: null,
    reviewed: true,
  })
  return {
    studentId: DEMO_STUDENT_ID,
    weakAreas: [
      { subject: 'math', topicId: 'fractions', label: 'Adding fractions', count: 3, score: 0.6 },
      { subject: 'math', topicId: 'linear-equations', label: '', count: 2, score: 0.4 },
      { subject: 'physics', topicId: 'refraction', label: 'Refraction of light', count: 1, score: 0.2 },
    ],
    recommendations: [],
    sequencingSummary: {},
    assignedPracticeCount: 1,
    completedPracticeCount: 1,
    freshness: {},
    assignments: [assignment('demo-assignment-1', 'assigned', 'Fractions: common denominators', 'fractions')],
    completedAssignments: [assignment('demo-assignment-2', 'completed', 'Sine and cosine: first steps', 'trigonometry')],
  }
}

/** `GET /parents/me/children/:id/history`. */
export function demoChildHistory(childId: string): ChildLearningHistoryResponse | null {
  if (childId !== DEMO_STUDENT_ID) return null
  const at = (daysBack: number) => new Date(Date.now() - daysBack * 86_400_000).toISOString()
  return {
    items: [
      { id: 'demo-history-1', type: 'question', title: 'How do I add 1/3 and 1/4?', summary: 'Asked about common denominators.', subject: 'math', createdAt: at(1) },
      { id: 'demo-history-2', type: 'practice', title: 'Sine and cosine', summary: 'Finished a practice lesson.', subject: 'math', createdAt: at(2) },
      { id: 'demo-history-3', type: 'report', title: 'Weekly report available', summary: 'A steady week.', subject: null, createdAt: at(6) },
    ],
  }
}
