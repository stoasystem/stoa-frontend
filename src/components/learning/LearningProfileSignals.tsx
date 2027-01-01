import type { TFunction } from 'i18next'
import { useTranslation } from 'react-i18next'
import { Group, Row } from '@/components/base'
import { ParentLoadError } from '@/components/parent/ParentLoadError'
import { Caption, GroupText, Wrapped } from '@/components/parent/rowText'
import { formattingLocale } from '@/i18n/languages'
import { getTopicLabel } from '@/lib/displayLabels'
import { formatDayAndMonth } from '@/lib/formatDateTime'
import {
  learningSubjectLabelKey,
  type LearningProfile,
  type LearningSubjectActivity,
  type LearningSubjectDefinition,
} from '@/types/learningProfile'

type LearningProfileSignalsProps = {
  profile?: LearningProfile
  isLoading: boolean
  isError: boolean
  onRetry: () => unknown
  /** Topics to list when the profile has none: the child summary's own, already in words. */
  otherWeakTopics?: string[]
}

/*
 * What a child finds hard and has asked about, for their parent: the weak
 * topics with how recent they are, then a row per subject (#790). A subject's rollout state is
 * STOA's own planning and is not shown; a rating only where there is one.
 */
export function LearningProfileSignals({ profile, isLoading, isError, onRetry, otherWeakTopics = [] }: LearningProfileSignalsProps) {
  const { t } = useTranslation(['practice', 'parent'])
  const { t: tChat } = useTranslation('chat')
  const activity = profile?.subjectActivity ?? []
  // Questions no subject was found for (#817): a row of their own after the subjects.
  const general = activity.filter((item) => item.subject === null)
  // Every one the backend sends, its ten heaviest: this is where a parent looks for them.
  const weakTopics = profile?.weakTopics ?? []

  return (
    <>
      {isLoading && (
        <Group title={t('parent:summary.subjects')}>
          <GroupText>{t('profile.loadingSignals')}</GroupText>
        </Group>
      )}
      {/* What is on screen stays when it cannot be read again (#457). */}
      {isError && (
        <ParentLoadError
          message={t(profile ? 'profile.signalsRefreshFailed' : 'profile.signalsUnavailable')}
          onRetry={onRetry}
        />
      )}
      {!isLoading && (profile || otherWeakTopics.length > 0) && (
        <div className="space-y-2" data-weak-topics>
          <Group title={t('parent:summary.weakTopics')}>
            {weakTopics.map((topic) => (
              <Row
                key={`${topic.subject ?? GENERAL_KEY}-${topic.topicId}`}
                title={<Wrapped>{readableWeakTopic(topic, t)}</Wrapped>}
                subtitle={
                  <Wrapped>
                    <span>
                      {topic.subject === null
                        ? t('practice:profile.generalSubject')
                        : learningSubjectName(profile?.subjects.find((item) => item.id === topic.subject) ?? { id: topic.subject }, tChat)}
                      {topic.latestEvidenceAt ? ` · ${formatDayAndMonth(topic.latestEvidenceAt)}` : ''}
                    </span>
                    {' · '}
                    <span>{t('profile.signals', { count: topic.count })}</span>
                  </Wrapped>
                }
              />
            ))}
            {weakTopics.length === 0 &&
              otherWeakTopics.map((topic) => <Row key={topic} title={<Wrapped>{topic}</Wrapped>} />)}
            {weakTopics.length === 0 && otherWeakTopics.length === 0 && (
              <GroupText>{t('parent:summary.noWeakTopics')}</GroupText>
            )}
          </Group>
          {profile && <Caption>{t('profile.asOf', { date: formatDayAndMonth(profile.updatedAt) })}</Caption>}
        </div>
      )}
      {!isLoading && profile && profile.subjects.length + general.length > 0 && (
        <Group title={t('parent:summary.subjects')}>
          {profile.subjects.map((subject) => (
            <Row
              key={subject.id}
              title={learningSubjectName(subject, tChat)}
              subtitle={<Wrapped>{subjectLine(activity.find((item) => item.subject === subject.id), t)}</Wrapped>}
            />
          ))}
          {general.map((item, index) => (
            <Row
              key={`${GENERAL_KEY}-${index}`}
              title={generalSubjectName(item, t)}
              subtitle={<Wrapped>{subjectLine(item, t)}</Wrapped>}
            />
          ))}
        </Group>
      )}
    </>
  )
}

/** The key part for what has no subject; no subject id is spelled like it. */
const GENERAL_KEY = '_general'

/**
 * The name of the row for questions without a subject: the backend's word in
 * the reader's language, or ours when it sends none (#817).
 */
export function generalSubjectName(item: Pick<LearningSubjectActivity, 'label'>, t: TFunction) {
  return item.label?.trim() || t('practice:profile.generalSubject')
}

/** "14 questions asked · Teacher helped 2 times · Answers rated 4.5/5", without the parts that are zero. */
function subjectLine(activity: LearningSubjectActivity | undefined, t: TFunction) {
  const parts = [
    activity?.questionCount ? t('practice:profile.questionCount', { count: activity.questionCount }) : '',
    activity?.teacherEscalationCount ? t('practice:profile.teacherHelpCount', { count: activity.teacherEscalationCount }) : '',
    typeof activity?.feedbackAverage === 'number'
      ? t('practice:profile.feedbackScore', { score: formatFeedback(activity.feedbackAverage, t) })
      : '',
  ].filter(Boolean)
  return parts.join(' · ') || t('practice:profile.noActivity')
}

/*
 * A weak topic's name as a parent reads it: its label when that is words, the
 * topic spelled out when the label is an id ("satz-des-pythagoras") or
 * missing. This is the only place a parent's page lists weak topics
 * (#790), so it does what a second card used to (#339).
 */
function readableWeakTopic(topic: { label?: string | null; topicId: string }, t: TFunction) {
  const label = topic.label?.trim() ?? ''
  if (/\s/.test(label)) return label
  return getTopicLabel(label || topic.topicId, t)
}

// One decimal in the reader's locale: 4.5 in German, 4,5 in French (#280).
export function formatFeedback(value: number | null | undefined, t: TFunction) {
  if (typeof value !== 'number') return t('practice:profile.noScore')
  const score = new Intl.NumberFormat(formattingLocale(), { minimumFractionDigits: 1, maximumFractionDigits: 1 }).format(value)
  return `${score}/5`
}

/**
 * A subject's name in the reader's language. The profile endpoints send
 * `{ id, label }` without `labelKey`, so the key comes from the id; a subject
 * we have no key for shows the backend's label (#639).
 */
export function learningSubjectName(
  subject: Pick<LearningSubjectDefinition, 'id' | 'labelKey' | 'label'>,
  tChat: TFunction,
) {
  return tChat(learningSubjectLabelKey(subject), { ns: 'chat', defaultValue: subject.label ?? subject.id })
}
