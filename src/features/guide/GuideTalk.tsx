/*
 * Murmi between the guide's stages (#787), wherever the stage ended, by the
 * star in the star map's bottom-left corner (the guide's menu,
 * `GuideMenu.tsx`) or, with no star on screen -- a star's card is open, the
 * demo classroom -- over the card or Ask's bar, or in the page's bottom-left
 * corner, saying that the star is on the star map:
 *
 *   - ask:   on to the next part? Yes starts it; Not now has Murmi say where
 *            to come back.
 *   - later: once, after Not now or a Skip: "You can carry on any time from
 *            the star at the bottom left". OK (or Escape) and Murmi goes into it.
 *   - done:  after the last part, the guide is complete, and every part can
 *            be replayed from that star.
 *
 * Nothing here goes by itself: Murmi waits for the student's answer.
 */
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Button } from '@/components/base'
import { GuideBubble } from '@/features/guide/GuideBubble'
import type { GuideRun } from '@/features/guide/guideModel'
import { docksHere, drawnAll } from '@/features/guide/guidePlace'
import { WAY_FIRST, WAY_TEXT } from '@/features/starmap/components/bubbleWays'

/** The help star's button, which the talk stands by. */
const STAR = '[data-starmap-help-button]'

type Talk = Extract<GuideRun, { phase: 'ask' | 'later' }>

export function GuideTalk({ run, onAnswer, onClose, onSetOff }: { run: Talk; onSetOff?: (height: number) => void; onAnswer: (yes: boolean) => void; onClose: () => void }) {
  const { t } = useTranslation('starmap')
  const kind = run.phase === 'ask' ? 'ask' : run.reason === 'done' ? 'done' : 'later'
  // No star to point at here: the words say it is on the star map.
  const [away] = useState(() => document.querySelector(STAR) === null)
  const title = kind === 'ask' ? t('guide.ask.title') : kind === 'done' ? t('guide.later.doneTitle') : t('guide.later.title')
  const body =
    run.phase === 'ask'
      ? t('guide.ask.body', { stage: t(`guide.stages.${run.next}`) })
      : kind === 'done'
        ? t('guide.later.done')
        : away
          ? t('guide.later.bodyAway')
          : t('guide.later.body')
  return (
    <GuideBubble
      id={`talk.${kind}`}
      title={title}
      body={body}
      find={() => ({ els: drawnAll(STAR).slice(0, 1) })}
      // On a phone right over the star, or under the top rows where the star is up there.
      dock={(found) => (found ? (docksHere() ? 'aboveOrUnder' : null) : docksHere() && drawnAll('[data-star-sheet]').length > 0 ? 'sheet' : 'composer')}
      onSetOff={onSetOff}
      overAsk
      // Waved away with Escape: an ask is a No, and its "later" follows; a "later" is heard.
      onLeave={run.phase === 'ask' ? () => onAnswer(false) : onClose}
      ways={{
        kind,
        buttons: run.phase === 'ask' ? (
          <span className="ml-auto flex items-center gap-1">
            <Button {...WAY_TEXT} data-guide-no onClick={() => onAnswer(false)}>
              {t('guide.ask.no')}
            </Button>
            <Button {...WAY_FIRST} data-guide-yes data-guide-first onClick={() => onAnswer(true)}>
              {t('guide.ask.yes')}
            </Button>
          </span>
        ) : (
          <Button {...WAY_FIRST} data-guide-ok data-guide-first className="ml-auto" onClick={onClose}>
            {t('guide.later.ok')}
          </Button>
        ),
      }}
    />
  )
}
