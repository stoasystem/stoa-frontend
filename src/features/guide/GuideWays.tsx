/*
 * The ways on inside Murmi's bubble on a guide step (#787): Skip, Back and
 * Next, and the dots that say how far along the stage is. They are the same
 * buttons from step to step, so the one pressed keeps the focus.
 */
import { useTranslation } from 'react-i18next'
import { Button } from '@/components/base'
import { WAY_FIRST, WAY_TEXT } from '@/features/starmap/components/bubbleWays'

export function GuideDots({ index, count }: { index: number; count: number }) {
  const { t } = useTranslation('starmap')
  return (
    <span role="img" data-guide-dots aria-label={t('guide.step', { step: index + 1, count })} className="flex h-5 shrink-0 items-center gap-1">
      {Array.from({ length: count }, (_, i) => (
        <span
          key={i}
          data-current={i === index ? '' : undefined}
          className="block size-1.5 rounded-full"
          style={{ background: i === index ? 'var(--lit)' : 'var(--on-sky-text-caption)', opacity: i === index ? 1 : 0.5 }}
        />
      ))}
    </span>
  )
}

export function GuideWays({
  canBack,
  onBack,
  onNext,
  onSkip,
}: {
  canBack: boolean
  onBack: () => void
  onNext: () => void
  /** Skip ends the stage. */
  onSkip: () => void
}) {
  const { t } = useTranslation('starmap')
  return (
    <>
      <Button {...WAY_TEXT} onClick={onSkip} data-guide-skip className="-ml-3">
        {t('guide.skip')}
      </Button>
      <span className="ml-auto flex items-center gap-1">
        {canBack && (
          <Button
            {...WAY_TEXT}
            data-guide-back
            onClick={onBack}
          >
            {t('guide.back')}
          </Button>
        )}
        <Button
          {...WAY_FIRST}
          data-guide-next
          data-guide-first
          onClick={onNext}
        >
          {t('guide.next')}
        </Button>
      </span>
    </>
  )
}
