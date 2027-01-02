/*
 * The demo student's page and the pages behind it in the design preview (#790),
 * with `?role=parent`: the children, one child's summary and subjects, the
 * account and family page, the weekly report (the latest and three weeks
 * before it, each week its own `/reports/{week}`), the practice page and the
 * learning history. The child's words are in the page's language. Dev server
 * only.
 *
 *   ?parentFails=<page>   that page's read fails until "Try again":
 *                         `account`, `report`, `progress`, `history`,
 *                         `summary`, `children`, `profile` (weak topics and
 *                         subjects), `learning` (stars, weeks), `voice`
 *   ?parentEmpty=1        a child who has not started: no grade, no figures,
 *                         empty lists, no report yet
 *   ?parentStars=few      two stars with answers instead of the 128 of a child
 *                         who has been at it for a while
 *   ?parentAccount=<how>  `unverified`: the parent's own email still has to be
 *                         verified; `checking`: a usage count STOA is still
 *                         checking, which raises nothing for the parent
 *
 * Shapes as the backend answers them (stoa-backend `parents.py`,
 * `adaptive_learning_service.parent_progress_signal`).
 */
import { DEMO_STUDENT_ID } from '@/dev/demo/data/student'
import { demo, demoLanguage } from '@/dev/preview/demoSource'
import type { LearningProfile } from '@/types/learningProfile'
import type { ParentProgressResponse } from '@/types/learningOperations'
import type { ChildLearningHistoryResponse, ChildLearningProgress, ChildLearningSummary, ChildStarAnswers, ParentChild, ParentChildActivity } from '@/types/parent'
import type { ParentAccountOperations } from '@/types/parentAccountOperations'
import type { ParentChildReportDetail, ParentChildReportState } from '@/types/parentReport'

const setting = (name: string) => new URLSearchParams(window.location.search).get(name)
const isEmpty = () => setting('parentEmpty') === '1'

/** The child's own words and the topics, in the page's language. */
const say = (en: string, de: string, fr: string, it: string) => ({ en, de, fr, it })[demoLanguage()] ?? en
const daysAgo = (days: number) => new Date(Date.now() - days * 86_400_000).toISOString()

const TOPICS = {
  fractions: () => say('Adding fractions', 'Brüche addieren', 'Additionner des fractions', 'Sommare le frazioni'),
  equations: () => say('Linear equations', 'Lineare Gleichungen', 'Équations linéaires', 'Equazioni lineari'),
  refraction: () => say('Refraction of light', 'Lichtbrechung', 'Réfraction de la lumière', 'Rifrazione della luce'),
}

/*
 * `?parentFails=<page>`: that page's read fails twice -- the app reads a failed
 * one again by itself, once -- and the next goes through, so the error's
 * "Try again" can be seen working.
 */
const failures = new Map<string, number>()
export function demoParentReadFails(page: string): boolean {
  const failed = failures.get(page) ?? 0
  if (setting('parentFails') !== page || failed >= 2) return false
  failures.set(page, failed + 1)
  return true
}

/** `GET /parents/me/children`: the demo student as their parent sees them. */
export function demoParentChildren(): { items: ParentChild[] } {
  const student = demo().demoStudent
  return {
    items: [
      {
        id: DEMO_STUDENT_ID,
        userId: DEMO_STUDENT_ID,
        name: student.name,
        email: student.email,
        grade: isEmpty() ? null : 'grade_8_secondary',
        subjects: isEmpty() ? [] : ['math', 'physics', 'german'],
        relationship: 'parent',
      },
    ],
  }
}

function recentActivity(): ParentChildActivity[] {
  if (isEmpty()) return []
  return [
    {
      id: 'demo-history-1',
      type: 'question',
      title: say('How do I add 1/3 and 1/4?', 'Wie addiere ich 1/3 und 1/4?', 'Comment additionner 1/3 et 1/4 ?', 'Come sommo 1/3 e 1/4?'),
      summary: say('Asked about common denominators.', 'Fragte nach gemeinsamen Nennern.', 'A posé une question sur les dénominateurs communs.', 'Ha chiesto dei denominatori comuni.'),
      subject: 'math',
      createdAt: daysAgo(1),
    },
    {
      id: 'demo-history-2',
      type: 'practice',
      title: say('Solving equations step by step', 'Gleichungen Schritt für Schritt lösen', 'Résoudre des équations pas à pas', 'Risolvere equazioni passo dopo passo'),
      summary: say('Finished a practice lesson.', 'Hat eine Übungslektion abgeschlossen.', 'A terminé une leçon d’exercices.', 'Ha completato una lezione di esercizi.'),
      subject: 'math',
      createdAt: daysAgo(2),
    },
    {
      id: 'demo-history-3',
      type: 'teacher_help',
      title: say('Why does light bend in water?', 'Warum bricht sich Licht im Wasser?', 'Pourquoi la lumière est-elle déviée dans l’eau ?', 'Perché la luce si piega nell’acqua?'),
      summary: say('A teacher explained it with a drawing.', 'Eine Lehrperson hat es mit einer Zeichnung erklärt.', 'Un enseignant l’a expliqué avec un dessin.', 'Un insegnante l’ha spiegato con un disegno.'),
      subject: 'physics',
      createdAt: daysAgo(4),
    },
  ]
}

/** `GET /parents/me/children/:id/summary`. */
export function demoChildSummary(childId: string): ChildLearningSummary | null {
  if (childId !== DEMO_STUDENT_ID) return null
  const empty = isEmpty()
  return {
    student: { id: DEMO_STUDENT_ID, name: demo().demoStudent.name, grade: empty ? null : 'grade_8_secondary' },
    questionsAskedThisWeek: empty ? 0 : 9,
    aiResolvedThisWeek: empty ? 0 : 7,
    teacherHelpRequestsThisWeek: empty ? 0 : 1,
    practiceLessonsCompletedThisWeek: empty ? 0 : 3,
    // The profile's, by name: the backend takes both from one list.
    weakTopics: empty ? [] : [TOPICS.fractions(), TOPICS.refraction()],
    recentActivity: recentActivity(),
    starAnswers: empty
      ? []
      : [
          ...(setting('parentStars') === 'few' ? [] : manyStarAnswers()),
          { unitId: 'demo-star-fractions', title: TOPICS.fractions(), independent: 6, askedAi: 3 },
          { unitId: 'demo-star-equations', title: TOPICS.equations(), independent: 4, askedAi: 0 },
        ],
  }
}

/** Stars of the demo sky, in its order as the backend sends the catalogue's, with a few answers each. */
function manyStarAnswers(): ChildStarAnswers[] {
  return demo()
    .demoSky.stars.slice(0, 126)
    .map((star, index) => ({
      unitId: star.unitId,
      title: star.name,
      independent: (index * 7) % 5,
      askedAi: 1 + (index % 3),
    }))
}

/** `GET /parents/me/children/:id/learning-profile`: the four subjects, as every profile lists them. */
export function demoChildLearningProfile(childId: string): LearningProfile | null {
  if (childId !== DEMO_STUDENT_ID) return null
  const empty = isEmpty()
  const subjects = [
    { id: 'math', label: 'Mathematics', rolloutState: 'active' as const, asked: 14, helped: 1 },
    { id: 'physics', label: 'Physics', rolloutState: 'foundation' as const, asked: 3, helped: 1 },
    { id: 'german', label: 'German', rolloutState: 'foundation' as const, asked: 1, helped: 0 },
    { id: 'english', label: 'English', rolloutState: 'foundation' as const, asked: 0, helped: 0 },
  ]
  const weak = (subject: string, topicId: string, label: string, count: number, days: number) => ({
    subject,
    topicId,
    label,
    count,
    latestEvidenceAt: daysAgo(days),
    evidenceQuestionIds: [],
  })
  return {
    studentId: DEMO_STUDENT_ID,
    subjects: subjects.map(({ id, label, rolloutState }) => ({ id, label, rolloutState })),
    subjectActivity: subjects.map(({ id, label, rolloutState, asked, helped }) => ({
      subject: id,
      label,
      rolloutState,
      questionCount: empty ? 0 : asked,
      aiResolvedCount: empty ? 0 : asked - helped,
      teacherEscalationCount: empty ? 0 : helped,
      feedbackAverage: null,
    })),
    weakTopics: empty
      ? []
      : [weak('math', 'fractions', TOPICS.fractions(), 3, 1), weak('physics', 'refraction', TOPICS.refraction(), 1, 4)],
    strengthTopics: [],
    updatedAt: new Date().toISOString(),
  }
}

/** `GET /parents/me/children/:id/learning-progress`: what the child's own home shows them. */
export function demoChildLearningProgress(childId: string): ChildLearningProgress | null {
  if (childId !== DEMO_STUDENT_ID) return null
  const empty = isEmpty()
  const weeks = [
    { starsLit: 1, lessonsCompleted: 2, studyDays: 2 },
    { starsLit: 0, lessonsCompleted: 0, studyDays: 0 },
    { starsLit: 3, lessonsCompleted: 6, studyDays: 5 },
    { starsLit: 2, lessonsCompleted: 3, studyDays: 4 },
  ]
  const star = (unitId: string, title: string, subjectId: string, days: number) => ({ unitId, title, subjectId, litAt: daysAgo(days) })
  return {
    studyStreak: empty ? 0 : 4,
    practisedToday: !empty,
    reviewDue: empty ? 0 : 5,
    subjects: empty
      ? []
      : [
          { subjectId: 'math', lit: 23, inProgress: 1, total: 96, next: { unitId: 'demo-star-fractions', title: TOPICS.fractions(), started: true } },
          { subjectId: 'physics', lit: 4, inProgress: 0, total: 41, next: { unitId: 'demo-star-refraction', title: TOPICS.refraction(), started: false } },
        ],
    weeks: weeks.map((week, index) => ({
      weekStart: mondayWeeksBack(weeks.length - 1 - index),
      ...(empty ? { starsLit: 0, lessonsCompleted: 0, studyDays: 0 } : week),
    })),
    recentlyLit: empty
      ? []
      : [star('demo-star-equations', TOPICS.equations(), 'math', 1), ...demo().demoSky.stars.slice(0, 3).map((item, index) => star(item.unitId, item.name, 'math', 2 + index * 3))],
  }
}

/** `GET /parents/me/account-operations`. */
export function demoParentAccountOperations(): ParentAccountOperations {
  const student = demo().demoStudent
  const today = new Date().toISOString().slice(0, 10)
  const verified = {
    emailVerificationStatus: 'verified',
    emailVerificationRequired: false,
    accountActivationStatus: 'active',
    supportRecoveryState: 'verified',
    supportAction: 'none',
    resendAllowed: true,
    emailVerificationResendCount: 1,
    emailVerifiedAt: daysAgo(40),
  }
  const unverified = {
    emailVerificationStatus: 'pending_verification',
    emailVerificationRequired: true,
    accountActivationStatus: 'pending_email_verification',
    supportRecoveryState: 'resend_available',
    supportAction: 'resend_verification_code',
    resendAllowed: true,
    emailVerificationResendCount: 1,
    emailVerificationLastResendAt: daysAgo(1),
  }
  const how = setting('parentAccount')
  const checking = how === 'checking'
  // The backend answers one row per child, their questions (`usage_ledger_service`).
  const usage = {
    studentId: DEMO_STUDENT_ID,
    quotaPeriod: today,
    action: 'question_submission',
    consumed: 4,
    limit: 20,
    remaining: 16,
    supportAction: checking ? 'review_count_mismatch' : 'none',
    explanationCode: checking ? 'count_mismatch' : 'counter_matches_ledger',
    explanationParams: checking ? { counter: 4, ledger: 5 } : {},
    unreconciled: checking,
  }
  return {
    parentId: 'demo-parent-1',
    parent: {
      userId: 'demo-parent-1',
      email: 'sandra.keller@example.com',
      name: 'Sandra Keller',
      role: 'parent',
      verification: how === 'unverified' ? unverified : verified,
    },
    billing: { status: 'active' },
    children: [
      {
        studentId: DEMO_STUDENT_ID,
        profile: { userId: DEMO_STUDENT_ID, email: student.email, name: student.name, role: 'student', verification: verified },
        binding: { status: 'active', relationship: 'parent' },
        usage,
      },
    ],
    usage: [usage],
    supportState:
      how === 'unverified'
        ? { state: 'blocked', blockers: ['parent_email_unverified'], warnings: [] }
        : { state: checking ? 'attention' : 'ready', blockers: [], warnings: checking ? ['usage_unreconciled'] : [] },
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
    recommendationItems: [
      say('Ten minutes of fractions practice on two evenings.', 'An zwei Abenden zehn Minuten Brüche üben.', 'Dix minutes d’exercices sur les fractions, deux soirs.', 'Dieci minuti di esercizi sulle frazioni, per due sere.'),
      say('Ask about the steps, not only the answer.', 'Nach den Schritten fragen, nicht nur nach der Lösung.', 'Demandez les étapes, pas seulement la réponse.', 'Chieda i passaggi, non solo la risposta.'),
    ],
    stats: {
      questionsAsked: asked,
      aiResolved: asked - 2,
      teacherHelpRequests: 1,
      practiceLessonsCompleted: 3 - Math.min(index, 2),
      mistakesLogged: 2 + index,
    },
    summary: say(
      `A steady week: ${asked} questions, mostly about fractions, and the practice lessons were finished.`,
      `Eine gute Woche: ${asked} Fragen, vor allem zu Brüchen, und die Übungslektionen sind abgeschlossen.`,
      `Une semaine régulière : ${asked} questions, surtout sur les fractions, et les leçons d’exercices sont terminées.`,
      `Una settimana regolare: ${asked} domande, soprattutto sulle frazioni, e le lezioni di esercizi sono completate.`,
    ),
    strengths: [say('Explains the steps in their own words.', 'Erklärt die Schritte in eigenen Worten.', 'Explique les étapes avec ses propres mots.', 'Spiega i passaggi con parole proprie.')],
    weakTopics: [{
      topic: TOPICS.fractions(),
      note: say('Common denominators still slip now and then.', 'Der gemeinsame Nenner gelingt noch nicht immer.', 'Le dénominateur commun pose encore parfois problème.', 'Il denominatore comune a volte sfugge ancora.'),
    }],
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
  if (isEmpty()) return missing
  return { status: 'available', report: reportFor(mondayWeeksBack(REPORT_WEEKS[0]), 0) }
}

/** `GET /parents/me/children/:id/reports/:week`: that week's, or missing. */
export function demoChildReportForWeek(childId: string, week: string): ParentChildReportState | null {
  if (childId !== DEMO_STUDENT_ID) return null
  if (isEmpty()) return missing
  const index = REPORT_WEEKS.findIndex((back) => mondayWeeksBack(back) === week)
  return index === -1 ? missing : { status: 'available', report: reportFor(week, index) }
}

/** `GET /adaptive/parents/me/children/:id/progress`. */
export function demoChildProgress(childId: string): ParentProgressResponse | null {
  if (childId !== DEMO_STUDENT_ID) return null
  const empty = isEmpty()
  const assignment = (id: string, status: string, title: string, topic: string, explanation: string | null) => ({
    assignmentId: id,
    studentId: DEMO_STUDENT_ID,
    status,
    sourceType: 'automation',
    sourceId: 'demo',
    title,
    subject: 'math',
    topicIds: [topic],
    rationale: explanation,
    reviewed: true,
  })
  return {
    studentId: DEMO_STUDENT_ID,
    weakAreas: empty
      ? []
      : [
          { subject: 'math', topicId: 'fractions', label: TOPICS.fractions(), count: 3, score: 0.6 },
          { subject: 'physics', topicId: 'refraction', label: TOPICS.refraction(), count: 1, score: 0.2 },
        ],
    recommendations: [],
    sequencingSummary: {},
    assignedPracticeCount: empty ? 0 : 2,
    completedPracticeCount: empty ? 0 : 1,
    freshness: {},
    // One reason that names a teacher, one that would fit any exercise (not shown).
    assignments: empty
      ? []
      : [
          assignment(
            'demo-assignment-1',
            'assigned',
            say('Fractions: common denominators', 'Brüche: gemeinsame Nenner', 'Fractions : dénominateurs communs', 'Frazioni: denominatori comuni'),
            'fractions',
            'Teacher-approved practice was assigned for fractions based on recent learning signals.',
          ),
          assignment(
            'demo-assignment-3',
            'started',
            say('Equations with brackets', 'Gleichungen mit Klammern', 'Équations avec parenthèses', 'Equazioni con parentesi'),
            'linear-equations',
            'Reviewed practice was prepared for linear-equations based on recent learning signals.',
          ),
        ],
    completedAssignments: empty
      ? []
      : [
          assignment(
            'demo-assignment-2',
            'completed',
            say('Equations: first steps', 'Gleichungen: erste Schritte', 'Équations : premiers pas', 'Equazioni: primi passi'),
            'linear-equations',
            null,
          ),
        ],
  }
}

/** `GET /parents/me/children/:id/history`. */
export function demoChildHistory(childId: string): ChildLearningHistoryResponse | null {
  if (childId !== DEMO_STUDENT_ID) return null
  if (isEmpty()) return { items: [] }
  return {
    items: [
      ...recentActivity(),
      {
        id: 'demo-history-4',
        type: 'report',
        title: say('Weekly report available', 'Wochenbericht verfügbar', 'Rapport hebdomadaire disponible', 'Report settimanale disponibile'),
        summary: say('A steady week.', 'Eine gute Woche.', 'Une semaine régulière.', 'Una settimana regolare.'),
        subject: null,
        createdAt: daysAgo(6),
      },
    ],
  }
}
