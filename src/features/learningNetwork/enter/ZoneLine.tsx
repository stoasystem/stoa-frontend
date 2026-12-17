/*
 * An entered zone (#831, ADR 0008 decision 1): its stars as one line, in the
 * order they are learnt (`zoneLine.ts`), each one a link to its chapter.
 *
 * Drawn over the network, which stays mounted underneath with its camera; the
 * way out (the back button, Escape, or the browser's back) shows the network
 * again exactly where it was. One straight line, top to bottom, on every
 * screen: no branches, because how zones depend on each other is what the
 * network outside shows.
 */
import { ChevronLeft } from 'lucide-react'
import { useEffect, useRef, type KeyboardEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router-dom'
import { ICON } from '@/components/base/sizes'
import { Fraction } from '@/components/common/Numerals'
import { chapterPath } from '@/features/chapter/useChapter'
import type { NetworkBack } from '@/features/learningNetwork/enter/zoneAddress'
import type { ZoneLineStar } from '@/features/learningNetwork/enter/zoneLineStars'
import { StarGlyph } from '@/features/starmap/components/StarGlyph'
import type { StarLook } from '@/features/starmap/model/starMap'
import { cn } from '@/lib/utils'

const GLYPH_SIZE = 24

function lookOf(star: ZoneLineStar): StarLook {
  return star.state === 'locked' ? 'ready' : star.state
}

type Props = {
  zoneId: string
  name: string
  subjectName: string
  stars: readonly ZoneLineStar[]
  lit: number
  /** What each chapter link carries, so the chapter's "back" returns here. */
  back: NetworkBack
  onLeave: () => void
}

export function ZoneLine({ zoneId, name, subjectName, stars, lit, back, onLeave }: Props) {
  const { t } = useTranslation('starmap')
  const heading = useRef<HTMLHeadingElement>(null)

  // Entering moves focus into the line, so a keyboard or a screen reader is where the eyes are.
  useEffect(() => {
    heading.current?.focus()
  }, [zoneId])

  const onKeyDown = (event: KeyboardEvent<HTMLElement>) => {
    if (event.key !== 'Escape') return
    event.preventDefault()
    onLeave()
  }

  return (
    <section
      data-zone-line={zoneId}
      aria-labelledby="zone-line-title"
      onKeyDown={onKeyDown}
      className="absolute inset-0 flex min-h-0 flex-col bg-[color:var(--sky)]/95 backdrop-blur-sm"
    >
      <header className="flex shrink-0 items-start gap-2 px-4 pt-3 pb-2 sm:px-6">
        <button
          type="button"
          onClick={onLeave}
          data-zone-line-leave
          aria-label={t('learningNetwork.zone.leave')}
          title={t('learningNetwork.zone.leave')}
          className="flex size-11 shrink-0 cursor-pointer items-center justify-center rounded-full border border-[color:var(--sky-glass-border)] bg-[color:var(--sky-2)] text-[color:var(--on-sky-text)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
        >
          <ChevronLeft size={20} strokeWidth={ICON.stroke} aria-hidden="true" />
        </button>
        <div className="flex min-w-0 flex-col gap-0.5 pt-0.5">
          <span className="t-label text-[color:var(--on-sky-text-caption)]">{subjectName}</span>
          <h1 ref={heading} id="zone-line-title" tabIndex={-1} title={name} className="m-0 min-w-0 t-title-1 t-name t-clamp-1 outline-none">
            {name}
          </h1>
          <span data-zone-line-lit className="inline-flex items-baseline gap-1.5 text-[color:var(--on-sky-text-body)]">
            <span className="sr-only">{t('summary.lit', { lit, total: stars.length })}</span>
            <span aria-hidden="true">
              <Fraction done={lit} total={stars.length} />
            </span>
          </span>
        </div>
      </header>

      <div className="min-h-0 flex-1 overflow-y-auto px-4 pb-[calc(7rem+var(--page-bottom-inset,0px))] sm:px-6">
        {stars.length === 0 ? (
          <p className="mx-auto mt-6 max-w-md text-center text-[14px] text-[color:var(--on-sky-text-body)]">{t('learningNetwork.zone.empty')}</p>
        ) : (
          <ol data-zone-line-list aria-label={t('learningNetwork.zone.order', { name })} className="mx-auto my-2 flex max-w-md list-none flex-col p-0">
            {stars.map((star, index) => {
              const look = lookOf(star)
              const walked = index < stars.length - 1 && star.state === 'lit' && stars[index + 1].state === 'lit'
              return (
                <li key={star.unitId} className="relative">
                  {index < stars.length - 1 && (
                    // From this star's centre to the next one's (every row is as tall): gold once both are lit.
                    <span
                      aria-hidden="true"
                      data-walked={walked ? '' : undefined}
                      className={cn(
                        'absolute top-[1.625rem] left-[2.125rem] h-full w-[2px] -translate-x-1/2',
                        walked ? 'bg-[color:var(--line-lit)]' : 'bg-[color:var(--rule)]',
                      )}
                    />
                  )}
                  <Link
                    to={chapterPath(star.unitId)}
                    state={{ networkBack: back }}
                    data-zone-line-star={star.unitId}
                    data-zone-line-state={star.recommended ? 'recommended' : look}
                    aria-label={t('learningNetwork.zone.star', { n: index + 1, name: star.name, state: t(`state.${look === 'waiting' ? 'ready' : look}`) })}
                    className="relative flex h-[3.25rem] items-center gap-3 rounded-[var(--corner-card)] px-3 text-[color:var(--on-sky-text)] no-underline hover:bg-[color:var(--on-sky-selected)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
                  >
                    <span className="relative inline-flex size-11 shrink-0 items-center justify-center rounded-full bg-[color:var(--sky)]">
                      <StarGlyph state={look} size={GLYPH_SIZE} progress={star.progress} recommended={star.recommended} />
                    </span>
                    <span aria-hidden="true" className={cn('t-number w-6 shrink-0', star.state === 'in_progress' ? 'text-type-primary' : 'text-type-dim')}>
                      {String(index + 1).padStart(2, '0')}
                    </span>
                    <span className="min-w-0 flex-1 t-clamp-1 text-[15px]" title={star.name}>
                      {star.name}
                    </span>
                  </Link>
                </li>
              )
            })}
          </ol>
        )}
      </div>
    </section>
  )
}
