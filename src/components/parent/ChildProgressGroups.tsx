import { useTranslation } from 'react-i18next'
import { Group, Progress, Row } from '@/components/base'
import { ParentLoadError } from '@/components/parent/ParentLoadError'
import { Caption, GroupStats, GroupText, Wrapped } from '@/components/parent/rowText'
import { useChildLearningProgressQuery } from '@/hooks/parent/useChildLearningProgressQuery'
import { getSubjectLabel } from '@/lib/displayLabels'
import { formatDayAndMonth } from '@/lib/formatDateTime'
import type { ChildLearningProgress, ChildProgressWeek, ChildSubjectProgress } from '@/types/parent'

/** A week's Monday as a moment at noon, so it is the same day in every time zone a parent reads in. */
const noon = (day: string) => `${day}T12:00:00`

/*
 * What the child's own home shows them, for their parent: how many stars are
 * lit per subject and which comes next, the streak and what is due for review,
 * the last four weeks, and the stars lit last. The stars and the next one are
 * the child's map's own, so both read the same.
 */
export function ChildProgressGroups({ childId }: { childId: string }) {
  const { t } = useTranslation('parent')
  const query = useChildLearningProgressQuery(childId)
  const progress = query.data

  return (
    <>
      {query.isLoading && (
        <Group title={t('learning.stars')}>
          <GroupText>
            <span role="status">{t('learning.loading')}</span>
          </GroupText>
        </Group>
      )}
      {/* What is on screen stays when it cannot be read again (#457). */}
      {query.isError && (
        <ParentLoadError message={t('learning.loadFailed')} onRetry={() => query.refetch()} />
      )}
      {progress && (
        <>
          <Stars subjects={progress.subjects} />
          <Weeks progress={progress} />
          <LatestStars stars={progress.recentlyLit} />
        </>
      )}
    </>
  )
}

function Stars({ subjects }: { subjects: ChildSubjectProgress[] }) {
  const { t } = useTranslation('parent')
  return (
    <div className="space-y-2" data-child-stars>
      <Group title={t('learning.stars')}>
        {subjects.length === 0 && <GroupText>{t('learning.noSubjects')}</GroupText>}
        {subjects.map((subject) => {
          const name = getSubjectLabel(subject.subjectId, t)
          const count = t('learning.litOfTotal', { lit: subject.lit, total: subject.total })
          return (
            <Row
              key={subject.subjectId}
              title={name}
              subtitle={
                <>
                  {subject.next && (
                    <Wrapped>
                      {t(subject.next.started ? 'learning.workingOn' : 'learning.next', { name: subject.next.title })}
                    </Wrapped>
                  )}
                  <Progress
                    className="mt-2 mb-1"
                    width="100%"
                    value={subject.lit}
                    max={subject.total}
                    label={`${name}: ${count}`}
                  />
                </>
              }
              trailing={<span className="tabular-nums">{count}</span>}
            />
          )
        })}
      </Group>
      <Caption>{t('learning.starsHint')}</Caption>
    </div>
  )
}

function Weeks({ progress }: { progress: ChildLearningProgress }) {
  const { t } = useTranslation('parent')
  // The newest week on top, as every other list here.
  const weeks = [...progress.weeks].reverse()
  return (
    <div data-child-weeks>
      <Group title={t('learning.weeks')}>
        <GroupStats
          items={[
            { key: 'streak', value: progress.studyStreak, label: t('learning.streak', { count: progress.studyStreak }) },
            { key: 'review', value: progress.reviewDue, label: t('learning.reviewDue', { count: progress.reviewDue }) },
          ]}
        />
        {weeks.map((week, index) => (
          <WeekRow key={week.weekStart} week={week} current={index === 0} />
        ))}
      </Group>
    </div>
  )
}

function WeekRow({ week, current }: { week: ChildProgressWeek; current: boolean }) {
  const { t } = useTranslation('parent')
  const title = current ? t('summary.thisWeek') : t('learning.weekOf', { date: formatDayAndMonth(noon(week.weekStart)) })
  const days = t('learning.days', { count: week.studyDays })
  const quiet = week.studyDays + week.starsLit + week.lessonsCompleted === 0
  return (
    <Row
      title={title}
      subtitle={
        <Wrapped>
          {quiet
            ? t('learning.quietWeek')
            : [
                t('learning.starsLit', { count: week.starsLit }),
                t('learning.lessons', { count: week.lessonsCompleted }),
              ].join(' · ')}
        </Wrapped>
      }
      trailing={
        quiet ? undefined : (
          <span className="flex flex-col items-end gap-1.5">
            <span className="text-[13px] leading-[1.3]">{days}</span>
            <Progress value={week.studyDays} max={7} width={72} label={`${title}: ${days}`} />
          </span>
        )
      }
    />
  )
}

function LatestStars({ stars }: { stars: ChildLearningProgress['recentlyLit'] }) {
  const { t } = useTranslation('parent')
  // A child without one yet reads so from the counts above.
  if (stars.length === 0) return null
  return (
    <Group title={t('learning.latestStars')}>
      {stars.map((star) => (
        <Row
          key={star.unitId}
          title={<Wrapped>{star.title}</Wrapped>}
          subtitle={[getSubjectLabel(star.subjectId, t), formatDayAndMonth(star.litAt)].filter(Boolean).join(' · ')}
        />
      ))}
    </Group>
  )
}

/** One child's week under their row on the Overview: nothing while it loads or cannot be read, the row still leads on. */
export function ChildWeekGlance({ childId }: { childId: string }) {
  const { t } = useTranslation('parent')
  const progress = useChildLearningProgressQuery(childId).data
  const week = progress?.weeks[progress.weeks.length - 1]
  if (!progress || !week) return null
  return (
    <div data-child-glance>
      <GroupStats
        items={[
          { key: 'days', value: week.studyDays, label: t('learning.glanceDays') },
          { key: 'stars', value: week.starsLit, label: t('learning.glanceStars') },
          { key: 'lessons', value: week.lessonsCompleted, label: t('summary.practiceCompleted') },
          { key: 'streak', value: progress.studyStreak, label: t('learning.streak', { count: progress.studyStreak }) },
        ]}
      />
    </div>
  )
}
