import type { TFunction } from 'i18next'
import { useParams } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { Group, Pill, Row, type PillTone } from '@/components/base'
import { ErrorState } from '@/components/common/ErrorState'
import { LoadingState } from '@/components/common/LoadingState'
import { ParentLoadError } from '@/components/parent/ParentLoadError'
import { ParentPage } from '@/components/parent/ParentPage'
import { practiceReason } from '@/components/parent/practiceReason'
import { GroupStats, GroupText, Wrapped } from '@/components/parent/rowText'
import { useParentChildProgressQuery } from '@/hooks/learning/useLearningOperationsQueries'
import { useChildLearningSummaryQuery } from '@/hooks/parent/useChildLearningSummaryQuery'
import { useReportsTrail } from '@/hooks/parent/useReportsTrail'
import { getSubjectLabel, getTopicLabel } from '@/lib/displayLabels'
import type { LearningAssignment, ParentProgressResponse } from '@/types/learningOperations'

// The subject and the topics in the parent's language, never as ids (#339);
// one that is not known is left out.
function familyTarget(assignment: LearningAssignment, t: TFunction) {
  const topics = assignment.topicIds.map((topicId) => getTopicLabel(topicId, t)).join(', ')
  return [getSubjectLabel(assignment.subject, t), topics].filter(Boolean).join(' · ')
}

/*
 * The child's weak topics as a parent reads them (#790): each weak topic of the
 * learning memory (`weakAreas`: subject, topicId, label, ...), named by its
 * label or, without one, by the topic's words -- never an id -- with the
 * subject beside it. One entry per topic.
 */
function readableWeakAreas(areas: Array<Record<string, unknown>>, t: TFunction) {
  const seen = new Set<string>()
  const result: Array<{ key: string; topic: string; subject: string }> = []
  areas.forEach((area, index) => {
    const text = (value: unknown) => (typeof value === 'string' ? value.trim() : '')
    const topicId = text(area.topicId) || text(area.topic_id)
    const topic = text(area.label) || (topicId ? getTopicLabel(topicId, t) : '')
    if (!topic) return
    const subject = getSubjectLabel(text(area.subject), t)
    const key = `${subject}|${topic}`
    if (seen.has(key)) return
    seen.add(key)
    result.push({ key: `${key}|${index}`, topic, subject })
  })
  return result
}

// The same statuses the student's assignment list names (practice namespace);
// anything else reads as "Status unavailable", never the raw code (#256).
const assignmentStatuses = new Set([
  'draft',
  'recommended',
  'assigned',
  'started',
  'completed',
  'skipped',
  'archived',
])

function statusLabel(status: string, t: TFunction<'practice'>) {
  if (assignmentStatuses.has(status)) return t(`assignments.status.${status}`)
  return t('assignments.status.unknown')
}

const statusTones: Record<string, PillTone> = { assigned: 'gold', started: 'accent', completed: 'green' }

function FamilyAssignmentRow({ assignment }: { assignment: LearningAssignment }) {
  const { t } = useTranslation('parent')
  const { t: tPractice } = useTranslation('practice')
  const target = familyTarget(assignment, t)
  const reason = practiceReason(assignment, t)

  return (
    <Row
      title={<Wrapped>{assignment.title || tPractice('assignments.untitled')}</Wrapped>}
      subtitle={
        target || reason ? (
          <>
            {target && <Wrapped>{target}</Wrapped>}
            {reason && <Wrapped className="mt-0.5">{reason}</Wrapped>}
          </>
        ) : undefined
      }
      trailing={<Pill tone={statusTones[assignment.status] ?? 'neutral'}>{statusLabel(assignment.status, tPractice)}</Pill>}
    />
  )
}

export function ParentChildProgressPage() {
  const { t } = useTranslation('parent')
  const { childId } = useParams()
  const progressQuery = useParentChildProgressQuery(childId ?? '')
  const progress = progressQuery.data
  // The same query the child page reads, so the name is usually cached already.
  const childName = useChildLearningSummaryQuery(childId).data?.student.name
  // The child's page stays on the trail this one was opened on (Reports', #411).
  const { keep } = useReportsTrail()

  return (
    <ParentPage
      title={childName ? t('progress.titleFor', { name: childName }) : t('progress.title')}
      description={t('progress.description')}
      trail={[
        { label: childName || t('child'), to: childId ? keep(`/parent/children/${childId}`) : undefined },
        { label: t('progress.title') },
      ]}
    >
      {!childId && (
        <ErrorState title={t('progress.missingChild')} message={t('progress.missingChildMessage')} />
      )}
      {progressQuery.isLoading && <LoadingState message={t('progress.loading')} />}
      {progressQuery.error && (
        // The ApiError's own text is the backend's English (#256).
        <ParentLoadError
          title={t('progress.loadFailed')}
          message={t('progress.loadFailedMessage')}
          onRetry={() => progressQuery.refetch()}
        />
      )}
      {progress && <Practice progress={progress} />}
    </ParentPage>
  )
}

function Practice({ progress }: { progress: ParentProgressResponse }) {
  const { t } = useTranslation('parent')
  const weakAreas = readableWeakAreas(progress.weakAreas, t)

  return (
    <>
      <Group>
        <GroupStats
          items={[
            { key: 'assigned', value: progress.assignedPracticeCount, label: t('progress.assignedPractice') },
            { key: 'completed', value: progress.completedPracticeCount, label: t('progress.completedPractice') },
            { key: 'weak', value: weakAreas.length, label: t('summary.weakTopics') },
          ]}
        />
      </Group>
      <Group title={t('progress.activeAssignments')}>
        {progress.assignments.length === 0 && <GroupText>{t('progress.noActiveAssignments')}</GroupText>}
        {progress.assignments.map((assignment) => (
          <FamilyAssignmentRow key={assignment.assignmentId} assignment={assignment} />
        ))}
      </Group>
      <Group title={t('progress.recentlyCompleted')}>
        {progress.completedAssignments.length === 0 && <GroupText>{t('progress.noCompleted')}</GroupText>}
        {progress.completedAssignments.map((assignment) => (
          <FamilyAssignmentRow key={assignment.assignmentId} assignment={assignment} />
        ))}
      </Group>
      {/* The figure above counts these; the list was never drawn (#790). */}
      <div data-weak-areas>
        <Group title={t('summary.weakTopics')}>
          {weakAreas.length === 0 && <GroupText>{t('summary.noWeakTopics')}</GroupText>}
          {weakAreas.map((area) => (
            <Row key={area.key} title={<Wrapped>{area.topic}</Wrapped>} subtitle={area.subject || undefined} />
          ))}
        </Group>
      </div>
    </>
  )
}
