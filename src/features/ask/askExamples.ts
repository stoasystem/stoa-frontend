/*
 * The three example questions on Ask's empty state, for where Ask was opened
 * from: the exercise on screen (beside the practice stage), else the subject
 * Ask is about. A subject's first example gives way to the knowledge point
 * recommended now, when there is one.
 *
 * Not the "Find my own star" examples (#586, `findOwnStar.ts`): those say
 * what a student is doing at school so Ask can find their star; these are
 * questions to ask. The subject is already one of the four Ask knows
 * (`subjectFor` in `AskPanel`), so nothing here maps subject ids again.
 */
import type { TFunction } from 'i18next'

/** The subjects with examples of their own, as `learningSubjectOptions` names them. */
const SUBJECTS: readonly string[] = ['math', 'physics', 'german', 'english']
const SUBJECT_EXAMPLES = ['first', 'check', 'practise'] as const
const EXERCISE_EXAMPLES = ['explain', 'hint', 'start'] as const

export function askExamples(
  t: TFunction<'chat'>,
  { exercise, subject, recommendedPoint }: { exercise: boolean; subject: string; recommendedPoint?: string | null },
): string[] {
  if (exercise) return EXERCISE_EXAMPLES.map((key) => t(`ask.empty.exercise.${key}`))
  const group = SUBJECTS.includes(subject) ? subject : 'math'
  const examples = SUBJECT_EXAMPLES.map((key) => t(`ask.empty.subject.${group}.${key}`))
  if (recommendedPoint) examples[0] = t('ask.empty.point', { point: recommendedPoint })
  return examples
}
