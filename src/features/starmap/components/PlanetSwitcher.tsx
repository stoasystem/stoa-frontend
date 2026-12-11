/*
 * The subject switcher as planets (card 136): one small flat planet and the
 * subject's name per galaxy, the current one raised. On a phone the planets
 * alone, each named for a screen reader and a 44 px target, the current one
 * with its name too (card 139), scrolling sideways if they must: a chevron
 * on the edge says more planets lie that way, and the current one is scrolled
 * into view.
 *
 * On a wide stage it folds (card 136 follow-up, `collapsible`): only the
 * current subject's planet stands at the top right, a button named for the
 * subject and the change. Pressed, the other subjects open to its left in one
 * row over whatever is there, each planet and name, the current one still
 * rightmost and raised; choosing one goes there and folds it. Escape (focus
 * back on the planet), a press outside or tabbing out fold it too. Folded or
 * open it keeps the room of the one planet, so the top line does not move.
 */
import { ChevronLeft, ChevronRight } from 'lucide-react'
import { useEffect, useId, useLayoutEffect, useRef, useState, type KeyboardEvent } from 'react'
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
  collapsible,
}: {
  label: string
  items: PlanetSwitcherItem[]
  activeIndex: number
  wide: boolean
  /** 卡 139：手机上当前学科也写名字。 */
  nameActive?: boolean
  /** Wide only: fold to the current planet (card 136 follow-up); the button's name for a subject. */
  collapsible?: { changeLabel: (name: string) => string }
}) {
  if (wide && collapsible) return <FoldingSwitcher label={label} items={items} activeIndex={activeIndex} changeLabel={collapsible.changeLabel} />
  return <RowSwitcher label={label} items={items} activeIndex={activeIndex} wide={wide} nameActive={nameActive} />
}

const TAB =
  'inline-flex min-h-11 min-w-11 shrink-0 items-center justify-center gap-1 rounded-[var(--corner-pill)] border border-solid text-[14px] font-bold no-underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring'
const TAB_ACTIVE = 'border-[color:var(--shell136-line-strong)] bg-[color:var(--shell136-chip)] text-on-sky'
const TAB_OTHER = 'border-transparent text-[color:var(--on-sky-text-body)] hover:text-on-sky'

function FoldingSwitcher({
  label,
  items,
  activeIndex,
  changeLabel,
}: {
  label: string
  items: PlanetSwitcherItem[]
  activeIndex: number
  changeLabel: (name: string) => string
}) {
  const [open, setOpen] = useState(false)
  const frameRef = useRef<HTMLDivElement>(null)
  const buttonRef = useRef<HTMLButtonElement>(null)
  const listId = useId()
  const current = items[activeIndex] ?? items[0]
  const others = items.filter((item) => item !== current)

  // A press anywhere outside folds it.
  useEffect(() => {
    if (!open) return
    const away = (event: PointerEvent) => {
      if (event.target instanceof Node && frameRef.current?.contains(event.target)) return
      setOpen(false)
    }
    document.addEventListener('pointerdown', away)
    return () => document.removeEventListener('pointerdown', away)
  }, [open])

  if (!current) return null
  const glyph = <PlanetGlyph body={subjectPlanet(current.subjectId, current.label)} size="28px" className="shrink-0" />
  // One subject: the planet alone, nothing to open.
  if (others.length === 0) {
    return (
      <div data-planet-switcher-frame className="starmap-flat flex rounded-[var(--corner-pill)] p-0.5">
        <span title={current.label} data-planet-tab={current.subjectId} className={cn(TAB, 'px-1.5', TAB_ACTIVE)}>
          {glyph}
        </span>
      </div>
    )
  }

  const onKeyDown = (event: KeyboardEvent) => {
    if (event.key !== 'Escape' || !open) return
    event.stopPropagation()
    setOpen(false)
    buttonRef.current?.focus()
  }

  return (
    // The room of the one planet (44 and the pill's 2 each side); the open row lies over the line, to the left.
    <div
      ref={frameRef}
      data-planet-switcher-frame
      data-planet-folding={open ? 'open' : 'folded'}
      className="relative size-12 shrink-0"
      onKeyDown={onKeyDown}
      onBlur={(event) => {
        if (open && !event.currentTarget.contains(event.relatedTarget)) setOpen(false)
      }}
    >
      <div className={cn('starmap-flat absolute top-0 right-0 flex flex-row-reverse items-center gap-0.5 rounded-[var(--corner-pill)] p-0.5', open && 'z-10')}>
        <button
          ref={buttonRef}
          type="button"
          aria-expanded={open}
          aria-controls={listId}
          aria-label={changeLabel(current.label)}
          title={changeLabel(current.label)}
          data-planet-toggle={current.subjectId}
          onClick={() => setOpen((was) => !was)}
          className={cn(TAB, 'cursor-pointer', open ? 'pr-3 pl-1.5' : 'px-1.5', TAB_ACTIVE)}
        >
          {glyph}
          {open && <span className="whitespace-nowrap">{current.label}</span>}
        </button>
        <nav
          id={listId}
          aria-label={label}
          data-planet-switcher
          hidden={!open}
          className="flex items-center gap-0.5 overflow-hidden transition-[opacity,max-width] duration-[var(--motion-panel)] ease-[var(--ease-out)] starting:max-w-0 starting:opacity-0 motion-reduce:transition-none max-w-[960px] opacity-100"
        >
          {others.map((item) => (
            <Link
              key={item.key}
              to={item.to}
              data-planet-tab={item.subjectId}
              onClick={() => setOpen(false)}
              className={cn(TAB, 'pr-3 pl-1.5', TAB_OTHER)}
            >
              <PlanetGlyph body={subjectPlanet(item.subjectId, item.label)} size="28px" className="shrink-0" />
              <span className="whitespace-nowrap">{item.label}</span>
            </Link>
          ))}
        </nav>
      </div>
    </div>
  )
}

function RowSwitcher({
  label,
  items,
  activeIndex,
  wide,
  nameActive,
}: {
  label: string
  items: PlanetSwitcherItem[]
  activeIndex: number
  wide: boolean
  nameActive: boolean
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
              className={cn(TAB, named ? 'pr-3 pl-1.5' : 'px-1.5', active ? TAB_ACTIVE : TAB_OTHER)}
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
