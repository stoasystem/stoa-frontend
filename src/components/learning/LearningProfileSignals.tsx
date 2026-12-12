import type { TFunction } from 'i18next'
import { useTranslation } from 'react-i18next'
import { BookOpenCheck, CircleAlert, Gauge, HelpCircle } from 'lucide-react'
import { formattingLocale } from '@/i18n/languages'
import { SectionHeader } from '@/components/common/SectionHeader'
import { Badge } from '@/components/ui/badge'
import { Card, CardContent } from '@/components/ui/card'
import { getTopicLabel } from '@/lib/displayLabels'
import { formatDayAndMonth } from '@/lib/formatDateTime'
import { learningSubjectLabelKey, type LearningProfile, type LearningSubjectDefinition } from '@/types/learningProfile'

type LearningProfileSignalsProps = {
  title: string
  description: string
  profile?: LearningProfile
  isLoading: boolean
  isError: boolean
}

export function LearningProfileSignals({
  title,
  description,
  profile,
  isLoading,
  isError,
}: LearningProfileSignalsProps) {
  const { t: tPractice } = useTranslation('practice')
  const { t: tChat } = useTranslation('chat')
  const activity = profile?.subjectActivity ?? []
  const weakTopics = profile?.weakTopics ?? []

  return (
    <section className="space-y-4">
      <SectionHeader title={title} description={description} />
      {isLoading && (
        <div className="rounded-lg border border-dashed border-border/80 p-5 text-sm text-muted-foreground">
          {tPractice('profile.loadingSignals')}
        </div>
      )}
      {/* Signals on screen stay when they cannot be read again (#457). */}
      {isError && !profile && (
        <div role="alert" className="rounded-lg border border-destructive/25 bg-destructive/5 p-5 text-sm text-destructive">
          {tPractice('profile.signalsUnavailable')}
        </div>
      )}
      {isError && profile && (
        <p role="alert" className="text-sm text-destructive">
          {tPractice('profile.signalsRefreshFailed')}
        </p>
      )}
      {!isLoading && profile && (
        <div className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
            {profile.subjects.map((subject) => {
              const subjectActivity = activity.find((item) => item.subject === subject.id)
              return (
                <Card key={subject.id} className="border-border/70">
                  <CardContent className="p-4">
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <p className="text-sm font-medium">{learningSubjectName(subject, tChat)}</p>
                        <p className="mt-1 text-xs text-muted-foreground">
                          {formatRolloutState(subject.rolloutState, tPractice)}
                        </p>
                      </div>
                      <Badge variant={subject.rolloutState === 'active' ? 'default' : 'secondary'}>
                        {subject.rolloutState === 'active' ? tPractice('progress.subjectActive') : tPractice('progress.subjectFoundation')}
                      </Badge>
                    </div>
                    <div className="mt-4 grid grid-cols-2 gap-3 text-sm">
                      <SignalMetric
                        icon={BookOpenCheck}
                        label={tPractice('profile.questionsAsked')}
                        value={String(subjectActivity?.questionCount ?? 0)}
                      />
                      <SignalMetric
                        icon={HelpCircle}
                        label={tPractice('ui.teacherHelp')}
                        value={String(subjectActivity?.teacherEscalationCount ?? 0)}
                      />
                    </div>
                    <div className="mt-3">
                      <SignalMetric
                        icon={Gauge}
                        label={tPractice('profile.feedback')}
                        value={formatFeedback(subjectActivity?.feedbackAverage, tPractice)}
                      />
                    </div>
                  </CardContent>
                </Card>
              )
            })}
          </div>

          <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_18rem]">
            <Card className="border-border/70">
              <CardContent className="p-4">
                <div className="flex items-center gap-2">
                  <CircleAlert className="h-4 w-4 text-primary" aria-hidden="true" />
                  <h3 className="text-sm font-semibold">
                    {tPractice('profile.weakTopicEvidence')}
                  </h3>
                </div>
                {weakTopics.length === 0 ? (
                  <p className="mt-3 text-sm text-muted-foreground">
                    {tPractice('profile.noWeakTopics')}
                  </p>
                ) : (
                  <div className="mt-3 divide-y divide-border/70">
                    {weakTopics.slice(0, 6).map((topic) => (
                      <div key={`${topic.subject}-${topic.topicId}`} className="py-3 first:pt-0 last:pb-0">
                        <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
                          <div>
                            <p className="text-sm font-medium">{readableWeakTopic(topic, tPractice)}</p>
                            <p className="mt-1 text-xs text-muted-foreground">
                              {formatSubjectLabel(profile, topic.subject, tChat)}
                              {topic.latestEvidenceAt
                                ? ` · ${formatDayAndMonth(topic.latestEvidenceAt)}`
                                : ''}
                            </p>
                          </div>
                          <Badge variant="outline">
                            {tPractice('profile.signals', { count: topic.count })}
                          </Badge>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </CardContent>
            </Card>
            <Card className="border-border/70">
              <CardContent className="p-4">
                <p className="text-sm font-semibold">{tPractice('profile.freshness')}</p>
                <p className="mt-2 text-sm text-muted-foreground">
                  {tPractice('profile.freshnessBody', {
                    date: formatDayAndMonth(profile.updatedAt),
                  })}
                </p>
              </CardContent>
            </Card>
          </div>
        </div>
      )}
    </section>
  )
}

function SignalMetric({
  icon: Icon,
  label,
  value,
}: {
  icon: typeof BookOpenCheck
  label: string
  value: string
}) {
  return (
    <div className="rounded-md border border-border/70 p-3">
      <div className="flex items-center gap-2 text-xs text-muted-foreground">
        <Icon className="h-3.5 w-3.5" aria-hidden="true" />
        {label}
      </div>
      <p className="mt-1 text-base font-semibold">{value}</p>
    </div>
  )
}

/*
 * A weak topic's name as a parent reads it: its label when that is words, the
 * topic spelled out when the label is an id ("satz-des-pythagoras") or
 * missing. This card is now the only place the child page lists weak topics
 * (#790), so it does what the second card used to (#339).
 */
function readableWeakTopic(topic: { label?: string | null; topicId: string }, t: TFunction) {
  const label = topic.label?.trim() ?? ''
  if (/\s/.test(label)) return label
  return getTopicLabel(label || topic.topicId, t)
}

function formatRolloutState(state: string, t: TFunction) {
  return state === 'active' ? t('practice:profile.rolloutCore') : t('practice:profile.rolloutFoundation')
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

function formatSubjectLabel(profile: LearningProfile, subjectId: string, tChat: TFunction) {
  const subject = profile.subjects.find((item) => item.id === subjectId)
  return learningSubjectName(subject ?? { id: subjectId }, tChat)
}


