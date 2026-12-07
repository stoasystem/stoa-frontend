/*
 * Murmi between the guide's stages (#787), on the star map, beside the star
 * in its bottom-left corner (the guide's menu, `GuideMenu.tsx`), which pulses
 * gold while Murmi points at it (`starmap.css`):
 *
 *   - ask:   "Continue with the next part?" Yes starts it; Not now has Murmi
 *            say where to come back.
 *   - later: once, after Not now, a Skip, or the last part there is: "You can
 *            continue any time from the star in the bottom-left corner". OK
 *            (or ✕, Escape) and Murmi goes.
 *
 * Nothing here goes by itself: Murmi waits for the student's answer.
 */
import { useCallback, useRef } from 'react'
import { useTranslation } from 'react-i18next'
import { Button } from '@/components/base'
import type { GuideRun, GuideStageId } from '@/features/guide/guideModel'
import { MurmiBubble } from '@/features/starmap/components/MurmiBubble'
import type { StarOnScreen } from '@/features/starmap/engine/starMapEngine'

/** The help star's button, which the talk stands by. */
const STAR = '[data-starmap-help-button]'

type Talk = Extract<GuideRun, { phase: 'ask' | 'later' }>

export function GuideTalk({
  run,
  watch,
  onAnswer,
  onClose,
}: {
  run: Talk
  watch?: (listener: () => void) => () => void
  onAnswer: (yes: boolean) => void
  onClose: () => void
}) {
  const { t } = useTranslation('starmap')
  const box = useRef<HTMLDivElement>(null)
  // The star as drawn, in the stage's px: the bubble's layer covers the stage, as this box does.
  const locate = useCallback((): StarOnScreen | null => {
    const layer = box.current
    const star = layer?.closest('[data-starmap-stage]')?.querySelector(STAR)?.getBoundingClientRect()
    if (!layer || !star || star.width === 0) return null
    const origin = layer.getBoundingClientRect()
    return { x: star.left + star.width / 2 - origin.left, y: star.top + star.height / 2 - origin.top, size: Math.max(star.width, star.height) }
  }, [])
  const kind = run.phase === 'ask' ? 'ask' : run.reason === 'more' ? 'more' : 'later'
  const stageName = (id: GuideStageId) => t(`guide.stages.${id}`)
  const title = kind === 'ask' ? t('guide.ask.title') : kind === 'more' ? t('guide.later.moreTitle') : t('guide.later.title')
  const body = run.phase === 'ask' ? t('guide.ask.body', { stage: stageName(run.next) }) : kind === 'more' ? t('guide.later.more') : t('guide.later.body')
  return (
    <>
      <div ref={box} aria-hidden="true" data-guide-talk={kind} className="pointer-events-none absolute inset-0" />
      <MurmiBubble
        key={kind}
        unitId={`guide-${kind}`}
        marker="data-guide-talk-bubble"
        title={title}
        body={body}
        closeLabel={t('clusterGuide.close')}
        locate={locate}
        watch={watch}
        // Waved away (✕, Escape): an ask is a No, and its "later" follows; a "later" is heard.
        onDismiss={run.phase === 'ask' ? () => onAnswer(false) : onClose}
        ways={({ leave }) =>
          run.phase === 'ask' ? (
            <>
              <Button variant="onSky" size="small" data-guide-yes onClick={() => onAnswer(true)}>
                {t('guide.ask.yes')}
              </Button>
              <Button variant="onSkyPlain" size="small" data-guide-no onClick={leave}>
                {t('guide.ask.no')}
              </Button>
            </>
          ) : (
            <Button variant="onSky" size="small" data-guide-ok onClick={leave}>
              {t('guide.later.ok')}
            </Button>
          )
        }
      />
    </>
  )
}
