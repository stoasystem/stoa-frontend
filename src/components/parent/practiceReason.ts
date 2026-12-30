import type { TFunction } from 'i18next'
import { getRecommendationRationale, getTopicLabel } from '@/lib/displayLabels'
import type { LearningAssignment } from '@/types/learningOperations'

const TEACHER_APPROVED = /^Teacher-approved practice was assigned for (.+) based on recent learning signals\.$/
const UNNAMED_TOPIC = 'the current learning target'
// What the backend writes when it has nothing to say about this one exercise:
// it is prepared from "recent learning signals", or keeps "memory fresh".
const SAYS_NOTHING = /learning signals|learning evidence|assignment signals|learning memory/i

/*
 * Why a child was given an exercise, as their parent reads it (#790), or null.
 * The backend's reason is an English sentence. One that would fit any exercise
 * is left out, and so is one with no translation for a reader of another
 * language; the page used to put a sentence of its own there, the same under
 * every exercise. The teacher's approval has its own words here, because the
 * student's sentence speaks to the student.
 */
export function practiceReason(assignment: Pick<LearningAssignment, 'automation' | 'rationale'>, t: TFunction): string | null {
  const sentence = (assignment.automation?.explanation || assignment.rationale || '').trim()
  if (!sentence) return null
  const approved = TEACHER_APPROVED.exec(sentence)
  if (approved && approved[1] !== UNNAMED_TOPIC) {
    return t('parent:progress.reasonTeacher', { topic: getTopicLabel(approved[1], t) })
  }
  if (SAYS_NOTHING.test(sentence)) return null
  return getRecommendationRationale(sentence, t, '') || null
}
