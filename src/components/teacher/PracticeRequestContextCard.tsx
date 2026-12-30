import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { Group } from '@/components/base'
import { MathRenderer } from '@/components/ui/MathRenderer'
import type { PracticeTeacherRequestContext } from '@/types/practice'

/** The exercise the student asked from: its question, what they answered, how often they tried. */
export function PracticeRequestContextCard({ context }: { context: PracticeTeacherRequestContext }) {
  const { t } = useTranslation('teacher')
  return (
    <Group title={t('practiceContext.title')}>
      <div className="px-4 py-3">
        <p className="m-0 text-[13px] text-caption">
          {t('practiceContext.source', {
            source: context.source === 'question-bank' ? t('practiceContext.library') : t('practiceContext.path'),
          })}
        </p>
        <dl className="m-0 mt-1 divide-y divide-hairline">
          <Fact label={t('practiceContext.topic')}>{context.topic}</Fact>
          {context.challengePrompt && (
            <Fact label={t('practiceContext.question')}>
              <MathRenderer plain>{context.challengePrompt}</MathRenderer>
            </Fact>
          )}
          <Fact label={t('practiceContext.answer')}>
            {context.studentAnswer ? (
              <MathRenderer plain>{context.studentAnswer}</MathRenderer>
            ) : (
              t('practiceContext.notRecorded')
            )}
          </Fact>
          <Fact label={t('practiceContext.attempts')}>{context.attempts}</Fact>
          <Fact label={t('practiceContext.hint')}>
            {context.hintViewed ? t('practiceContext.yes') : t('practiceContext.no')}
          </Fact>
        </dl>
      </div>
    </Group>
  )
}

function Fact({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="grid gap-0.5 py-2.5 sm:grid-cols-[10rem_minmax(0,1fr)] sm:gap-4">
      <dt className="text-[13px] leading-6 text-caption">{label}</dt>
      <dd className="m-0 min-w-0 whitespace-pre-wrap break-words text-sm leading-6 text-ink">{children}</dd>
    </div>
  )
}
