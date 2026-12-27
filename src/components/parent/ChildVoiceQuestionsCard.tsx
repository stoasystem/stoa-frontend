import { ChevronRight, RotateCcw } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router-dom'
import { Group, Row } from '@/components/base'
import { Toggle } from '@/components/base/Toggle'
import { GroupText, Wrapped } from '@/components/parent/rowText'
import { Button } from '@/components/ui/button'
import { formattingLocale } from '@/i18n/languages'
import { useChildVoiceQuestionsQuery, useSetChildVoiceQuestionsMutation } from '@/hooks/parent/useChildVoiceQuestions'

/*
 * The parent's side of the voice question switch (#697, stoa-backend#469): one
 * switch per child, off by default. Under it, what its position means and the
 * way to the privacy notice; what happens to a recording once it is on is one
 * tap away (#790), in the same words as the privacy notice (ADR-010): turned
 * into text in Ireland by Voxtral, with nothing of the child sent along, kept
 * nowhere. The child may change it too, in their own settings
 * (stoa-backend#722), and so may any linked parent; the last change wins, so
 * the group says whether this parent changed it last. The backend does not say
 * which of the others did, so neither does the group.
 *
 * The switch shows what the server holds: while a change is on its way it is
 * held, and a change that fails leaves it where it was, with the reason.
 *
 * On a group's `bg-surface`, the background the contrast gate rates the off
 * toggle against.
 */
export function ChildVoiceQuestionsCard({ childId, childName }: { childId: string; childName: string }) {
  const { t, i18n } = useTranslation('parent')
  const query = useChildVoiceQuestionsQuery(childId)
  const update = useSetChildVoiceQuestionsMutation(childId)
  const titleId = `child-voice-questions-${childId}`
  const setting = query.data
  const changed = setting?.changedAt ? new Date(setting.changedAt) : null
  const changedOn = changed && !Number.isNaN(changed.getTime())
    ? new Intl.DateTimeFormat(formattingLocale(i18n.resolvedLanguage ?? i18n.language), { dateStyle: 'long' }).format(changed)
    : null

  return (
    <div data-child-voice-questions>
      <Group title={t('voiceQuestions.title')}>
        {query.isLoading && (
          <GroupText>
            <span role="status">{t('voiceQuestions.loading')}</span>
          </GroupText>
        )}
        {query.isError && !query.data && (
          <GroupText className="space-y-2 text-red">
            <p role="alert" className="m-0">{t('voiceQuestions.loadFailed')}</p>
            <Button type="button" variant="outline" size="sm" onClick={() => void query.refetch()} data-parent-retry>
              <RotateCcw aria-hidden="true" className="h-4 w-4" />
              {t('common:actions.tryAgain')}
            </Button>
          </GroupText>
        )}
        {setting && (
          <Row
            title={<Wrapped id={titleId}>{t('voiceQuestions.label')}</Wrapped>}
            subtitle={<Wrapped>{t('voiceQuestions.description', { name: childName })}</Wrapped>}
            trailing={
              <Toggle
                checked={setting.allowed}
                aria-labelledby={titleId}
                aria-describedby={`${titleId}-processing`}
                disabled={update.isPending}
                onCheckedChange={(next) => update.mutate(next)}
                data-child-voice-questions-switch
              />
            }
          />
        )}
        {setting && (
          <GroupText className="space-y-2 text-[13px]">
            {/* What the switch's position means now: the off copy stood there with the switch on too (#790). */}
            <p className="m-0" data-child-voice-questions-state>
              {t(setting.allowed ? 'voiceQuestions.on' : 'voiceQuestions.off')}
            </p>
            {changedOn && setting.changedByMe != null && (
              <p data-child-voice-questions-changed className="m-0">
                {t(setting.changedByMe ? 'voiceQuestions.changedByMe' : 'voiceQuestions.changedByOther', { date: changedOn })}
              </p>
            )}
            <details className="group/processing">
              <summary className="flex cursor-pointer list-none items-center gap-1 py-1.5 font-medium text-ink [&::-webkit-details-marker]:hidden">
                {t('voiceQuestions.processingTitle')}
                <ChevronRight aria-hidden="true" className="h-4 w-4 shrink-0 transition-transform group-open/processing:rotate-90" />
              </summary>
              <p id={`${titleId}-processing`} className="m-0 leading-[1.5]">
                {t('voiceQuestions.processing')}
              </p>
            </details>
            <p className="m-0">
              <Link to="/privacy" className="text-accent underline underline-offset-2">
                {t('voiceQuestions.privacyLink')}
              </Link>
            </p>
          </GroupText>
        )}
      </Group>
      <p role="status" className="m-0 px-4 pt-2 text-[13px] text-caption empty:hidden">
        {update.isPending ? t('voiceQuestions.saving') : ''}
      </p>
      {update.isError && (
        <p role="alert" className="m-0 px-4 pt-2 text-[13px] text-red">
          {t('voiceQuestions.saveFailed')}
        </p>
      )}
    </div>
  )
}
