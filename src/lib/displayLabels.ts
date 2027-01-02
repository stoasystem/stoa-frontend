import type { TFunction } from 'i18next'
import type { SubscriptionPlan, SubscriptionStatus } from '@/types/billing'
import type { UploadedFileStatus } from '@/types/file'
import type { SupportTicketPriority, SupportTicketStatus } from '@/types/supportTicket'
import type { TeacherHelpStatus } from '@/types/teacherHelp'
import { normalSubjectId, subjectSlug } from '@/lib/subjects'
import { readsEnglish } from '@/lib/userFacingText'

type LabelMap = Record<string, string>

// A status value is a single key segment; anything else (dots, colons, empty)
// would address a different key or a whole group, so it reads as unknown.
const statusValuePattern = /^[a-z0-9_]+$/i

/**
 * A status value in the reader's language. A value the locales do not know
 * says "status unavailable" in that language too, rather than in English
 * (#279).
 */
function statusLabel(t: TFunction, group: string, value: string) {
  const unavailable = t('common:status.unavailable')
  if (!statusValuePattern.test(value)) return unavailable
  return t(`common:status.${group}.${value}`, { defaultValue: unavailable })
}

export function getTeacherHelpStatusLabel(status: TeacherHelpStatus | string, t: TFunction) {
  return statusLabel(t, 'teacherHelp', status)
}

export function getSupportTicketStatusLabel(status: SupportTicketStatus | string, t: TFunction) {
  return statusLabel(t, 'supportTicket', status)
}

export function getSupportTicketPriorityLabel(priority: SupportTicketPriority | string, t: TFunction) {
  return statusLabel(t, 'priority', priority)
}

export function getSubscriptionStatusLabel(status: SubscriptionStatus | string, t: TFunction) {
  return statusLabel(t, 'subscription', status)
}

export function getSubscriptionPlanLabel(plan: SubscriptionPlan | string, t: TFunction) {
  return statusLabel(t, 'plan', plan)
}

export function getFileStatusLabel(status: UploadedFileStatus | string, t: TFunction) {
  return statusLabel(t, 'file', status)
}

export function getLearningTopicStatusLabel(status: string, t: TFunction) {
  return statusLabel(t, 'learningTopic', status)
}

export function getAdminFeedbackStatusLabel(status: string, t: TFunction) {
  return statusLabel(t, 'adminFeedback', status)
}

const subjectLabels: LabelMap = {
  math: 'Mathematics',
  physics: 'Physics',
  german: 'German',
  english: 'English',
}

// Seeded ZAP curriculum topics, keyed by the same slug the content ids use.
const curriculumTopicLabels: LabelMap = {
  brueche: 'Brüche',
  gleichungen: 'Gleichungen',
  geometrie: 'Geometrie',
  prozentrechnung: 'Prozentrechnung',
  textaufgaben: 'Textaufgaben',
}

// The recommendation rationale arrives as English prose with no key attached.
const rationaleKeys: Record<string, string> = {
  'Recent learning evidence points to this topic as the next reviewed remediation area.':
    'practice:progress.weakTopicReason',
  'A reviewed curriculum exercise is available for this weak topic.':
    'practice:progress.rationale.curriculumExercise',
  'A teacher-reviewed AI practice draft matches this learning need.':
    'practice:progress.rationale.reviewedDraft',
  'Continue with one short reviewed practice item to keep learning memory fresh.':
    'practice:progress.rationale.continuation',
  'Assigned from reviewed curriculum exercise.': 'practice:progress.rationale.assignedCurriculum',
  'Assigned from teacher-reviewed AI exercise draft.': 'practice:progress.rationale.assignedDraft',
  'Recommendations are based on recent learning and assignment signals.':
    'practice:progress.rationale.signals',
}

/**
 * A subject in the reader's language, or an empty string when there is none
 * or the app does not know it. Reader endpoints send only the canonical id
 * (`math`) or `null` and leave the naming to us (stoa-backend#637); an id we
 * cannot name is left out rather than shown as sent (#745).
 */
export function getSubjectLabel(subject: string | null | undefined, t: TFunction): string {
  // Every spelling resolves to one id through the app's one alias table.
  const id = normalSubjectId(subject)
  if (!id || !(id in subjectLabels)) return ''
  return t(`chat:subjects.${id}`, { defaultValue: subjectLabels[id] })
}

/**
 * A help request's "subject · grade" line; just the grade when the request
 * has no subject we can name (#745).
 */
export function getHelpRequestWhere(
  subject: string | null | undefined,
  grade: string | null | undefined,
  t: TFunction,
): string {
  const gradeLabel = getGradeLabelOrNotSet(grade, t)
  const subjectLabel = getSubjectLabel(subject, t)
  return subjectLabel ? t('teacher:requests.row', { subject: subjectLabel, grade: gradeLabel }) : gradeLabel
}

/*
 * The year groups the backend stores (`learning_profile_service.GRADE_LEVEL_CODES`,
 * stoa-backend#310; upper secondary since stoa-backend#419), and the two older free-text spellings it reads as one of
 * them (`LEGACY_GRADE_SPELLINGS`). A student's own screens get the names from
 * `choices.grade`; a parent's or a teacher's screen gets only the code, and
 * printed it as sent: "grade_6_primary", or "Grade 6" on a German page (#641).
 */
const gradeCodes = new Set([
  'grade_1_primary',
  'grade_2_primary',
  'grade_3_primary',
  'grade_4_primary',
  'grade_5_primary',
  'grade_6_primary',
  'grade_7_secondary',
  'grade_8_secondary',
  'grade_9_secondary',
  'grade_secondary_i',
  'grade_secondary_ii',
])

const legacyGradeSpellings: LabelMap = {
  'grade 6': 'grade_6_primary',
  sek1: 'grade_secondary_i',
}

/**
 * The year group code a stored grade stands for, the two older spellings
 * included, or null when none was said or it is other old free text.
 */
export function gradeCodeOf(grade: string | null | undefined): string | null {
  const value = (grade ?? '').trim()
  if (gradeCodes.has(value)) return value
  return legacyGradeSpellings[value.toLowerCase().split(/\s+/).join(' ')] ?? null
}

/**
 * A student's year group in the reader's language, or null when none was
 * said. Other old free text ("14") is what the student typed, and is shown as
 * typed rather than guessed at.
 */
export function getGradeLabel(grade: string | null | undefined, t: TFunction): string | null {
  const value = (grade ?? '').trim()
  if (!value) return null
  const code = gradeCodeOf(value)
  return code ? t(`common:grades.${code}`) : value
}

/** A year group, or "year not given" in the reader's language. */
export function getGradeLabelOrNotSet(grade: string | null | undefined, t: TFunction): string {
  return getGradeLabel(grade, t) ?? t('common:grades.notSet')
}

/** Turn a curriculum topic slug into a readable title, keeping unknown labels as sent. */
export function getCurriculumTopicLabel(label: string, t: TFunction) {
  const slug = subjectSlug(label)
  const fallback = curriculumTopicLabels[slug]
  if (!fallback) return label
  return t(`practice:progress.topicNames.${slug}`, { defaultValue: fallback })
}

/**
 * A topic id as a reader sees it: the curriculum title when the topic is a
 * seeded one, otherwise the slug spelled out ("linear-equations" → "Linear
 * equations") rather than shown as sent (#278).
 */
export function getTopicLabel(topicId: string, t: TFunction) {
  const curriculum = getCurriculumTopicLabel(topicId, t)
  if (curriculum !== topicId) return curriculum
  const words = topicId.trim().replace(/[-_]+/g, ' ').replace(/\s+/g, ' ')
  return words.charAt(0).toUpperCase() + words.slice(1)
}

/**
 * A span of minutes in words, at most two units: minutes up to an hour, then
 * hours and minutes, then days and hours ("4 Tage 13 Stunden"). Teacher
 * figures printed the raw count and read "Breached 6576m / 30m" and
 * "6576 Min." (#223).
 */
export function formatMinutes(minutes: number, t: TFunction) {
  const total = Math.max(0, Math.round(minutes))
  const say = (unit: 'minutes' | 'hours' | 'days', count: number) =>
    t(`common:duration.${unit}`, { count })
  if (total < 60) return say('minutes', total)
  if (total < 1440) {
    const rest = total % 60
    return rest ? `${say('hours', Math.floor(total / 60))} ${say('minutes', rest)}` : say('hours', total / 60)
  }
  const rest = Math.floor((total % 1440) / 60)
  const days = say('days', Math.floor(total / 1440))
  return rest ? `${days} ${say('hours', rest)}` : days
}

// The automation explanation names the topic inside the English sentence.
// Each with its sentence for when no topic is named, written out so the key check (#281) sees it.
const automationExplanations: Array<[RegExp, string, string]> = [
  [
    /^Teacher-approved practice was assigned for (.+) based on recent learning signals\.$/,
    'practice:assignments.automationExplanation.teacherApproved',
    'practice:assignments.automationExplanation.teacherApprovedNoTopic',
  ],
  [
    /^Reviewed practice was prepared for (.+) based on recent learning signals\.$/,
    'practice:assignments.automationExplanation.reviewed',
    'practice:assignments.automationExplanation.reviewedNoTopic',
  ],
]

const unnamedAutomationTopic = 'the current learning target'

/**
 * The server's English reason for a recommendation or assignment, in the
 * reader's language. A sentence with no translation is shown as sent to a
 * reader of English; anyone else gets `fallback` when one is passed (#278).
 */
export function getRecommendationRationale(rationale: string, t: TFunction, fallback?: string) {
  const sentence = rationale.trim()
  const key = rationaleKeys[sentence]
  if (key) return t(key, { defaultValue: rationale })
  for (const [pattern, explanationKey, noTopicKey] of automationExplanations) {
    const match = pattern.exec(sentence)
    if (!match) continue
    // No topic named: its own sentence, since "zu {{topic}}" / "su {{topic}}" cannot take
    // "your current goal" in German or Italian (#993).
    if (match[1] === unnamedAutomationTopic) return t(noTopicKey, { defaultValue: rationale })
    return t(explanationKey, { topic: getTopicLabel(match[1], t), defaultValue: rationale })
  }
  if (fallback !== undefined && !readsEnglish()) return fallback
  return rationale
}
