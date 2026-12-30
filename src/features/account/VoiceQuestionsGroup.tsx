import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router-dom'
import { Group, Row } from '@/components/base/Group'
import { Toggle } from '@/components/base/Toggle'
import { voiceQuestionsQueryKey } from '@/hooks/student/useVoiceQuestionInput'
import {
  getMyVoiceQuestions,
  setMyVoiceQuestions,
  type StudentVoiceQuestions,
} from '@/services/student/voiceQuestionsApi'

/*
 * The student's own switch for voice questions (stoa-backend#722): off until
 * someone turns it on, and theirs to turn on and off, with or without a
 * linked parent. A linked parent holds the same switch on the child's page
 * (`ChildVoiceQuestionsCard`); it is one value and the last change wins, which
 * the note under it says.
 *
 * The switch shows what the server holds: while a change is on its way it is
 * held, and a change that fails leaves it where it was, with the reason. The
 * answer goes into the query Ask's microphone reads (`useVoiceQuestionInput`),
 * so the microphone follows without a reload.
 *
 * In a `Group` (--surface), a background the contrast gate rates the off
 * toggle against.
 */
export function VoiceQuestionsGroup() {
  const { t } = useTranslation('common')
  const queryClient = useQueryClient()
  const query = useQuery({ queryKey: voiceQuestionsQueryKey, queryFn: getMyVoiceQuestions, retry: false })
  const update = useMutation({
    mutationFn: setMyVoiceQuestions,
    onSuccess: (saved) => {
      queryClient.setQueryData<StudentVoiceQuestions>(voiceQuestionsQueryKey, saved)
    },
  })
  const titleId = 'me-voice-questions-title'

  return (
    <div className="flex flex-col gap-2" data-me-voice-questions>
      <Group title={t('me.voiceQuestions.heading')}>
        {/* The row as it will stand, so the card hardly grows when the switch comes. */}
        {query.isLoading && <Row title={t('me.voiceQuestions.title')} subtitle={t('me.voiceQuestions.loading')} />}
        {query.isError && !query.data && <Row compact title={t('me.voiceQuestions.unavailable')} />}
        {query.data && (
          <Row
            title={<span id={titleId}>{t('me.voiceQuestions.title')}</span>}
            subtitle={t('me.voiceQuestions.body')}
            subtitleLines={2}
            trailing={
              <Toggle
                checked={query.data.allowed}
                aria-labelledby={titleId}
                aria-describedby="me-voice-questions-note"
                disabled={update.isPending}
                onCheckedChange={(next) => update.mutate(next)}
              />
            }
          />
        )}
      </Group>
      <p id="me-voice-questions-note" className="m-0 px-4 text-[13px] leading-[1.35] text-caption">
        {t('me.voiceQuestions.note')}{' '}
        <Link to="/privacy" className="text-accent underline underline-offset-2">
          {t('me.voiceQuestions.privacyLink')}
        </Link>
      </p>
      {update.isError && (
        <p className="m-0 px-4 text-[13px] leading-[1.35] text-red" role="alert">
          {t('me.voiceQuestions.saveFailed')}
        </p>
      )}
    </div>
  )
}
