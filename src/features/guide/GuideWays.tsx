/*
 * The ways on inside Murmi's bubble on a guide step (#787): Skip, Back and
 * Next, and the dots that say how far along the stage is. Next hands focus on
 * to the next step's own Next once that bubble has arrived (the bubble does
 * not take focus by itself: it is not a dialog).
 */
import { useCallback, useRef, type RefObject } from 'react'
import { useTranslation } from 'react-i18next'
import { Button } from '@/components/base'
import { WAY_FIRST, WAY_TEXT } from '@/features/starmap/components/bubbleWays'

/** Next or Back was pressed from a bubble: the next bubble, once placed, takes the focus. */
let handingOn = false

/** The primary button's ref, and what the bubble calls once placed: focus comes to it if it was handed on. */
export function useGuideFocus() {
  const primary = useRef<HTMLButtonElement>(null)
  const placed = useCallback(() => {
    if (!handingOn) return
    handingOn = false
    primary.current?.focus({ preventScroll: true })
  }, [])
  return { primary, placed }
}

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
  primary,
  onBack,
  onNext,
  onSkip,
}: {
  canBack: boolean
  primary: RefObject<HTMLButtonElement | null>
  onBack: () => void
  onNext: () => void
  /** Skip ends the stage (the bubble fades first). */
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
            onClick={() => {
              handingOn = true
              onBack()
            }}
          >
            {t('guide.back')}
          </Button>
        )}
        <Button
          {...WAY_FIRST}
          ref={primary}
          data-guide-next
          onClick={() => {
            handingOn = true
            onNext()
          }}
        >
          {t('guide.next')}
        </Button>
      </span>
    </>
  )
}
