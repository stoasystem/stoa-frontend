/*
 * Murmi between the guide's stages (#787), where the stage ended: on the star
 * map, beside the star in its bottom-left corner (the guide's menu,
 * `GuideMenu.tsx`), which pulses gold while Murmi points at it
 * (`starmap.css`); in the demo classroom, in that corner of the page, saying
 * the star is on the star map (`away`):
 *
 *   - ask:   "Continue with the next part?" Yes starts it; Not now has Murmi
 *            say where to come back.
 *   - later: once, after Not now or a Skip: "You can continue any time from
 *            the star in the bottom-left corner". OK (or ✕, Escape) and Murmi
 *            goes.
 *   - done:  after the last part, the guide is complete, and every part can
 *            be replayed from that star. (`more`: a next part still being
 *            built, should a stage be added before its screens are.)
 *
 * Nothing here goes by itself: Murmi waits for the student's answer.
 */
import { useCallback, useRef } from 'react'
import { createPortal } from 'react-dom'
import { useTranslation } from 'react-i18next'
import { Button } from '@/components/base'
import type { GuideRun, GuideStageId } from '@/features/guide/guideModel'
import { MurmiBubble } from '@/features/starmap/components/MurmiBubble'
import type { StarOnScreen } from '@/features/starmap/engine/starMapEngine'

/** The help star's button, which the talk stands by. */
const STAR = '[data-starmap-help-button]'
/** Away from the map: the corner Murmi stands in, CSS px from the bottom-left. */
const CORNER = 32

type Talk = Extract<GuideRun, { phase: 'ask' | 'later' }>

export type TalkKind = 'ask' | 'later' | 'more' | 'done'

export function talkKind(run: Talk): TalkKind {
  return run.phase === 'ask' ? 'ask' : run.reason === 'more' || run.reason === 'done' ? run.reason : 'later'
}

export function GuideTalk({
  run,
  watch,
  away = false,
  onAnswer,
  onClose,
}: {
  run: Talk
  watch?: (listener: () => void) => () => void
  /** Not on the star map (the demo classroom): over the whole page, in its bottom-left corner. */
  away?: boolean
  onAnswer: (yes: boolean) => void
  onClose: () => void
}) {
  const { t } = useTranslation('starmap')
  const box = useRef<HTMLDivElement>(null)
  // The star as drawn, in the stage's px: the bubble's layer covers the stage, as this box does. Away from the
  // map, the page's bottom-left corner.
  const locate = useCallback((): StarOnScreen | null => {
    const layer = box.current
    if (!layer) return null
    if (away) return { x: CORNER, y: layer.clientHeight - CORNER, size: 0 }
    const star = layer.closest('[data-starmap-stage]')?.querySelector(STAR)?.getBoundingClientRect()
    if (!star || star.width === 0) return null
    const origin = layer.getBoundingClientRect()
    return { x: star.left + star.width / 2 - origin.left, y: star.top + star.height / 2 - origin.top, size: Math.max(star.width, star.height) }
  }, [away])
  const kind = talkKind(run)
  const stageName = (id: GuideStageId) => t(`guide.stages.${id}`)
  const title =
    kind === 'ask' ? t('guide.ask.title') : kind === 'more' ? t('guide.later.moreTitle') : kind === 'done' ? t('guide.later.doneTitle') : t('guide.later.title')
  const body =
    run.phase === 'ask'
      ? t('guide.ask.body', { stage: stageName(run.next) })
      : kind === 'more'
        ? t('guide.later.more')
        : kind === 'done'
          ? t('guide.later.done')
          : away
            ? t('guide.later.bodyAway')
            : t('guide.later.body')
  const talk = (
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
  if (!away) return talk
  if (typeof document === 'undefined') return null
  return createPortal(
    <div data-guide-layer="talk" data-surface="sky" className="pointer-events-none fixed inset-0 z-[70]">
      {talk}
    </div>,
    document.body,
  )
}
