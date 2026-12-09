/*
 * The subject switcher as planets (card 136): one small flat planet and the
 * subject's name per galaxy, the current one raised. On a phone the planets
 * alone, each named for a screen reader and a 44 px target (the trail under
 * them names the current subject), scrolling sideways if they must.
 */
import { Link } from 'react-router-dom'
import { PlanetGlyph } from '@/features/solarSystem/PlanetGlyph'
import type { PlanetBody } from '@/features/solarSystem/planetArt'
import { normalSubjectId } from '@/lib/subjects'
import { cn } from '@/lib/utils'

const SUBJECT_PLANETS: Record<string, PlanetBody> = {
  math: 'saturn',
  english: 'earth',
  physics: 'jupiter',
  german: 'mars',
  chemistry: 'venus',
  biology: 'uranus',
}

const SPARE_PLANETS: readonly PlanetBody[] = ['neptune', 'mercury', 'pluto', 'moon']

/** The planet a subject is drawn as; a subject without one takes a spare by its place. */
export function subjectPlanet(subjectId: string, name: string, index: number): PlanetBody {
  const id = normalSubjectId(subjectId) ?? normalSubjectId(name)
  if (id && SUBJECT_PLANETS[id]) return SUBJECT_PLANETS[id]
  return SPARE_PLANETS[((index % SPARE_PLANETS.length) + SPARE_PLANETS.length) % SPARE_PLANETS.length]
}

export type PlanetSwitcherItem = { key: string; to: string; label: string; subjectId: string }

export function PlanetSwitcher({ label, items, activeIndex, wide }: { label: string; items: PlanetSwitcherItem[]; activeIndex: number; wide: boolean }) {
  return (
    <nav
      aria-label={label}
      data-planet-switcher
      className={cn('starmap-flat flex items-center gap-0.5 rounded-[var(--corner-pill)] p-0.5', !wide && 'min-w-0 overflow-x-auto [scrollbar-width:none]')}
    >
      {items.map((item, index) => {
        const active = index === activeIndex
        const named = wide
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
            <PlanetGlyph body={subjectPlanet(item.subjectId, item.label, index)} size="28px" className="shrink-0" />
            {named && <span className="whitespace-nowrap">{item.label}</span>}
          </Link>
        )
      })}
    </nav>
  )
}
