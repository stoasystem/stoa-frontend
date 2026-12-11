/*
 * The subject switcher as planets (card 136): one small flat planet and the
 * subject's name per galaxy, the current one raised. On a phone the planets
 * alone, each named for a screen reader and a 44 px target, the current one
 * with its name too (card 139), scrolling sideways if they must: a chevron
 * on the edge says more planets lie that way, and the current one is scrolled
 * into view.
 */
import { ChevronLeft, ChevronRight } from 'lucide-react'
import { useLayoutEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { PlanetGlyph } from '@/features/solarSystem/PlanetGlyph'
import type { PlanetBody } from '@/features/solarSystem/planetArt'
import { planetOrMoon } from '@/features/solarSystem/subjectPlanet'
import { cn } from '@/lib/utils'

/** The planet a subject is drawn as; a subject without one is the moon. */
export function subjectPlanet(subjectId: string, name: string): PlanetBody {
  return planetOrMoon(subjectId, name)
}

export type PlanetSwitcherItem = { key: string; to: string; label: string; subjectId: string }

type More = { start: boolean; end: boolean }

const MORE_EDGE =
  'pointer-events-none absolute inset-y-px flex w-6 items-center justify-center bg-[color:var(--shell136-panel)] text-[color:var(--on-sky-plain)]'

export function PlanetSwitcher({
  label,
  items,
  activeIndex,
  wide,
  nameActive = false,
}: {
  label: string
  items: PlanetSwitcherItem[]
  activeIndex: number
  wide: boolean
  /** 卡 139：手机上当前学科也写名字。 */
  nameActive?: boolean
}) {
  const navRef = useRef<HTMLElement>(null)
  const [more, setMore] = useState<More>({ start: false, end: false })

  useLayoutEffect(() => {
    const nav = navRef.current
    if (!nav || wide) {
      setMore({ start: false, end: false })
      return
    }
    const active = nav.querySelector<HTMLElement>('[aria-current="page"]')
    if (active && nav.scrollWidth > nav.clientWidth) {
      const right = active.offsetLeft + active.offsetWidth
      if (right > nav.scrollLeft + nav.clientWidth) nav.scrollLeft = right - nav.clientWidth + 24
      else if (active.offsetLeft < nav.scrollLeft) nav.scrollLeft = Math.max(0, active.offsetLeft - 24)
    }
    const measure = () => {
      const start = nav.scrollLeft > 1
      const end = nav.scrollLeft + nav.clientWidth < nav.scrollWidth - 1
      setMore((prev) => (prev.start === start && prev.end === end ? prev : { start, end }))
    }
    measure()
    nav.addEventListener('scroll', measure, { passive: true })
    const resize = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(measure)
    resize?.observe(nav)
    return () => {
      nav.removeEventListener('scroll', measure)
      resize?.disconnect()
    }
  }, [wide, items.length, activeIndex, nameActive])

  return (
    <div className={cn('relative flex', !wide && 'min-w-0')} data-planet-switcher-frame data-more-start={more.start ? '' : undefined} data-more-end={more.end ? '' : undefined}>
      <nav
        ref={navRef}
        aria-label={label}
        data-planet-switcher
        className={cn('starmap-flat flex items-center gap-0.5 rounded-[var(--corner-pill)] p-0.5', !wide && 'min-w-0 overflow-x-auto [scrollbar-width:none]')}
      >
        {items.map((item, index) => {
          const active = index === activeIndex
          const named = wide || (nameActive && active)
          return (
            <Link
              key={item.key}
              to={item.to}
              aria-current={active ? 'page' : undefined}
              aria-label={named ? undefined : item.label}
              title={named ? undefined : item.label}
              data-planet-tab={item.subjectId}
              className={cn(
                'inline-flex min-h-11 min-w-11 shrink-0 items-center justify-center gap-1 rounded-[var(--corner-pill)] border border-solid text-[14px] font-bold no-underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring',
                named ? 'pr-3 pl-1.5' : 'px-1.5',
                active
                  ? 'border-[color:var(--shell136-line-strong)] bg-[color:var(--shell136-chip)] text-on-sky'
                  : 'border-transparent text-[color:var(--on-sky-text-body)] hover:text-on-sky',
              )}
            >
              <PlanetGlyph body={subjectPlanet(item.subjectId, item.label)} size="28px" className="shrink-0" />
              {named && <span className="whitespace-nowrap">{item.label}</span>}
            </Link>
          )
        })}
      </nav>
      {more.start && (
        <span aria-hidden="true" data-planet-more="start" className={cn(MORE_EDGE, 'left-px rounded-l-[var(--corner-pill)]')}>
          <ChevronLeft size={16} strokeWidth={2} />
        </span>
      )}
      {more.end && (
        <span aria-hidden="true" data-planet-more="end" className={cn(MORE_EDGE, 'right-px rounded-r-[var(--corner-pill)]')}>
          <ChevronRight size={16} strokeWidth={2} />
        </span>
      )}
    </div>
  )
}
