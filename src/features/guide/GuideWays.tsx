/*
 * The ways on inside Murmi's bubble on a guide step (#787): the progress dots,
 * Back, Skip and Next, the same on the star map and on a route. Next hands
 * focus on to the next step's own Next once that bubble has arrived (the
 * bubble does not take focus by itself: it is not a dialog).
 */
import { useCallback, useRef, type RefObject } from 'react'
import { useTranslation } from 'react-i18next'
import { Button } from '@/components/base'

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

export function GuideWays({
  index,
  count,
  canBack,
  primary,
  onBack,
  onNext,
  onSkip,
}: {
  index: number
  count: number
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
      <span role="img" data-guide-dots aria-label={t('guide.step', { step: index + 1, count })} className="flex w-full items-center gap-1.5 pb-0.5">
        {Array.from({ length: count }, (_, i) => (
          <span
            key={i}
            data-current={i === index ? '' : undefined}
            className="block size-1.5 rounded-full"
            style={{ background: i === index ? 'var(--lit)' : 'var(--on-sky-text-caption)', opacity: i === index ? 1 : 0.5 }}
          />
        ))}
      </span>
      <Button variant="onSkyPlain" size="small" onClick={onSkip} data-guide-skip>
        {t('guide.skip')}
      </Button>
      <span className="ml-auto flex items-center gap-2">
        {canBack && (
          <Button
            variant="onSkyPlain"
            size="small"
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
          ref={primary}
          variant="onSky"
          size="small"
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
