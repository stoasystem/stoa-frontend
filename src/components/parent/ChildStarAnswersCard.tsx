import { useId, useLayoutEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Group, Row } from '@/components/base'
import { Caption, GroupText, Wrapped } from '@/components/parent/rowText'
import { Button } from '@/components/ui/button'
import type { ChildStarAnswers } from '@/types/parent'

/** How many stars are listed before "Show all". */
const FIRST_SHOWN = 5

/** Most exercises answered right first; equal ones keep the catalogue's order. The sent list is left as it is. */
function mostAnsweredFirst(stars: ChildStarAnswers[]) {
  const total = (star: ChildStarAnswers) => star.independent + star.askedAi
  return [...stars].sort((a, b) => total(b) - total(a))
}

/**
 * Per star, the exercises the child answered right on their own and those
 * answered right after asking AI about them first (stoa-backend#449). Both
 * light the star alike; this only lets the parent see the difference.
 *
 * A child who has been at it for a while has well over a hundred stars, so
 * five are shown -- those they answered the most on, as the catalogue's first
 * five are the same early ones for every child -- and the rest on request, in
 * the same order, so opening the list only adds to it. An entry names no
 * subject, so the list is not divided by one.
 *
 * `starAnswers` is undefined from a backend before stoa-backend#460: then the
 * group is not drawn at all, rather than claiming nothing was answered right.
 */
export function ChildStarAnswersCard({ starAnswers }: { starAnswers: ChildStarAnswers[] | undefined }) {
  const { t } = useTranslation('parent')
  const [open, setOpen] = useState(false)
  const listId = useId()
  const button = useRef<HTMLButtonElement>(null)
  const wasOpen = useRef(false)

  // Closed from far down the list, the page would be left somewhere below it.
  useLayoutEffect(() => {
    if (wasOpen.current && !open) button.current?.scrollIntoView?.({ block: 'center' })
    wasOpen.current = open
  }, [open])

  if (!Array.isArray(starAnswers)) return null
  const stars = mostAnsweredFirst(starAnswers)
  const more = stars.length > FIRST_SHOWN

  return (
    <div data-child-star-answers className="space-y-2">
      <div id={listId}>
        <Group title={t('summary.starAnswers')}>
          {stars.length === 0 && <GroupText>{t('summary.starAnswersNone')}</GroupText>}
          {(open ? stars : stars.slice(0, FIRST_SHOWN)).map((star) => (
            <Row
              key={star.unitId}
              title={<Wrapped>{star.title || star.unitId}</Wrapped>}
              subtitle={
                <Wrapped>
                  <span>{t('summary.starAnswersIndependent', { count: star.independent })}</span>
                  {' · '}
                  <span>{t('summary.starAnswersAskedAi', { count: star.askedAi })}</span>
                </Wrapped>
              }
            />
          ))}
        </Group>
      </div>
      <Caption>{t('summary.starAnswersDescription')}</Caption>
      {more && (
        // Open, it stays at the foot of the screen: the list is closed from anywhere in it.
        <div className={open ? 'sticky bottom-4 z-10 mt-3 w-fit px-4' : 'mt-3 w-fit px-4'}>
          <Button
            ref={button}
            type="button"
            variant="outline"
            aria-expanded={open}
            aria-controls={listId}
            onClick={() => setOpen((was) => !was)}
          >
            {open ? t('summary.starAnswersShowFewer') : t('summary.starAnswersShowAll', { count: stars.length })}
          </Button>
        </div>
      )}
    </div>
  )
}
