/*
 * The subject switcher as planets (card 136): one small flat planet and the
 * subject's name per galaxy, the current one raised. On a phone the planets
 * alone, each named for a screen reader and a 44 px target, the current one
 * with its name too (card 139), scrolling sideways if they must: a chevron
 * on the edge says more planets lie that way, and the current one is scrolled
 * into view.
 *
 * On a wide stage there is no row (card 136 follow-up): where you are -- the
 * subject's planet, name and count at the top right -- is itself the switch
 * (`SubjectFold`). Pressed, the other subjects open to its left, each planet
 * and name, over whatever is there -- in one row, or, where the row would reach
 * the way back, stacked in a panel as wide as the widest name; choosing one
 * goes there and folds it.
 * Escape (focus back on the trigger), a press outside or tabbing out fold it
 * too. The open row lies over the line, so the line does not move.
 */
import { ChevronDown, ChevronLeft, ChevronRight } from 'lucide-react'
import { useEffect, useId, useLayoutEffect, useRef, useState, type KeyboardEvent, type ReactNode } from 'react'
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
  return <RowSwitcher label={label} items={items} activeIndex={activeIndex} wide={wide} nameActive={nameActive} />
}

const TAB =
  'inline-flex min-h-11 min-w-11 shrink-0 items-center justify-center gap-1 rounded-[var(--corner-pill)] border border-solid text-[14px] font-bold no-underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring'
const TAB_ACTIVE = 'border-[color:var(--shell136-line-strong)] bg-[color:var(--shell136-chip)] text-on-sky'
const TAB_OTHER = 'border-transparent text-[color:var(--on-sky-text-body)] hover:text-on-sky'

/**
 * Where you are, as the subject switch (wide). `whole`: the whole block is the
 * trigger (a button laid over it, so the heading stays a heading); otherwise
 * only the subject's planet, set before the block. `room` gives the open row's
 * left limit (a viewport x), so it wraps short of the way back.
 */
export function SubjectFold({
  label,
  items,
  activeIndex,
  changeLabel,
  whole,
  room,
  children,
}: {
  label: string
  items: PlanetSwitcherItem[]
  activeIndex: number
  changeLabel: (name: string) => string
  whole: boolean
  room?: () => number | null
  children: ReactNode
}) {
  const [open, setOpen] = useState(false)
  const [maxWidth, setMaxWidth] = useState<number | null>(null)
  const [stacked, setStacked] = useState(false)
  const frameRef = useRef<HTMLDivElement>(null)
  const buttonRef = useRef<HTMLButtonElement>(null)
  const navRef = useRef<HTMLElement>(null)
  const listId = useId()
  const current = items[activeIndex] ?? items[0]
  const others = items.filter((item) => item !== current)

  // A press anywhere but on its trigger or the open row folds it: also on the block beside the planet
  // (card 138 follow-up: the constellation's name there opens the constellation list instead).
  useEffect(() => {
    if (!open) return
    const away = (event: PointerEvent) => {
      const target = event.target
      if (target instanceof Node && (buttonRef.current?.contains(target) || navRef.current?.contains(target))) return
      setOpen(false)
    }
    document.addEventListener('pointerdown', away)
    return () => document.removeEventListener('pointerdown', away)
  }, [open])

  // The open row stops short of the way back on the left. Past that the subjects stack one under
  // another, the panel as wide as the widest of them: a wrapped row kept the row's whole width, a
  // blank stretch beside the short line.
  useLayoutEffect(() => {
    if (!open) return
    const measure = () => {
      const left = room?.()
      const frame = frameRef.current?.getBoundingClientRect()
      const width = left == null || !frame ? 0 : frame.left - FOLD_GAP - left - FOLD_GAP
      const limit = width > 0 ? width : null
      setMaxWidth(limit)
      const nav = navRef.current
      setStacked(limit != null && nav != null && rowWidth(nav) > limit)
    }
    measure()
    window.addEventListener('resize', measure)
    return () => window.removeEventListener('resize', measure)
  }, [open, room, items])

  const glyph = current ? <PlanetGlyph body={subjectPlanet(current.subjectId, current.label)} size="40px" className="shrink-0" /> : null
  // One subject (or none): the block alone, nothing to open.
  if (!current || others.length === 0) {
    return (
      <div data-subject-fold className="flex min-w-0 items-center gap-3">
        {!whole && glyph}
        {children}
      </div>
    )
  }

  const onKeyDown = (event: KeyboardEvent) => {
    if (event.key !== 'Escape' || !open) return
    event.stopPropagation()
    setOpen(false)
    buttonRef.current?.focus()
  }
  const chevron = (
    <ChevronDown
      size={18}
      strokeWidth={1.8}
      aria-hidden="true"
      className={cn('shrink-0 text-[color:var(--on-sky-plain)] transition-transform motion-reduce:transition-none', open && 'rotate-180')}
    />
  )
  const trigger = {
    ref: buttonRef,
    type: 'button' as const,
    'aria-expanded': open,
    'aria-controls': listId,
    'aria-label': changeLabel(current.label),
    title: changeLabel(current.label),
    'data-planet-toggle': current.subjectId,
    onClick: () => setOpen((was) => !was),
  }

  return (
    <div
      ref={frameRef}
      data-subject-fold
      data-planet-switcher-frame
      data-planet-folding={open ? 'open' : 'folded'}
      className="group/fold relative flex min-w-0 items-center gap-3"
      onKeyDown={onKeyDown}
      onBlur={(event) => {
        if (open && !event.currentTarget.contains(event.relatedTarget)) setOpen(false)
      }}
    >
      {!whole && (
        <button {...trigger} className={cn(FOLD_TRIGGER, 'inline-flex shrink-0 items-center gap-1 rounded-[var(--corner-pill)] p-1 pr-2')}>
          {glyph}
          {chevron}
        </button>
      )}
      {children}
      {whole && (
        <>
          {chevron}
          {/* Laid over the block: the planet, the name and the count all open it, and the h1 stays a heading. */}
          <button {...trigger} className={cn(FOLD_TRIGGER, 'absolute -inset-2 rounded-[var(--corner-card)]')} />
        </>
      )}
      {/* The first row centred on the block (a row is 50 high); short of room the subjects stack downward, over the map. */}
      <nav
        ref={navRef}
        id={listId}
        aria-label={label}
        data-planet-switcher
        data-planet-stacked={stacked ? '' : undefined}
        hidden={!open}
        style={maxWidth == null ? undefined : { maxWidth }}
        className={cn(
          'starmap-flat absolute top-1/2 right-full z-10 mr-4 flex w-max -translate-y-[25px] gap-0.5 rounded-[var(--corner-card)] p-0.5',
          stacked ? 'flex-col items-stretch' : 'items-center',
          'transition-[opacity,translate] duration-[var(--motion-panel)] ease-[var(--ease-out)] starting:translate-x-3 starting:opacity-0 motion-reduce:transition-none',
        )}
      >
        {others.map((item) => (
          <Link
            key={item.key}
            to={item.to}
            data-planet-tab={item.subjectId}
            onClick={() => setOpen(false)}
            className={cn(TAB, 'pr-3 pl-1.5', stacked && 'justify-start', TAB_OTHER)}
          >
            <PlanetGlyph body={subjectPlanet(item.subjectId, item.label)} size="28px" className="shrink-0" />
            <span className="whitespace-nowrap">{item.label}</span>
          </Link>
        ))}
      </nav>
    </div>
  )
}

/** Between the trigger and the open row (`mr-4`), and between the row and the way back. */
const FOLD_GAP = 16

/**
 * The open row's width laid out in one line, whichever way it is laid out now: each subject's own
 * width (its name's right edge, plus the tab's right padding and border) and the gaps and padding
 * between. A stacked tab is stretched and its contents start at its left edge, so the name still
 * ends where it would.
 */
function rowWidth(nav: HTMLElement): number {
  const style = getComputedStyle(nav)
  const gap = parseFloat(style.columnGap) || 0
  const tabs = Array.from(nav.children) as HTMLElement[]
  let sum = (parseFloat(style.paddingLeft) || 0) + (parseFloat(style.paddingRight) || 0) + nav.offsetWidth - nav.clientWidth
  tabs.forEach((tab, index) => {
    const name = tab.lastElementChild as HTMLElement | null
    const own = getComputedStyle(tab)
    const end = name ? name.getBoundingClientRect().right - tab.getBoundingClientRect().left : tab.offsetWidth
    sum += end + (parseFloat(own.paddingRight) || 0) + (parseFloat(own.borderRightWidth) || 0) + (index > 0 ? gap : 0)
  })
  return sum
}

const FOLD_TRIGGER =
  'cursor-pointer border border-solid border-transparent bg-transparent text-inherit hover:border-[color:var(--shell136-line-strong)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring aria-expanded:border-[color:var(--shell136-line-strong)]'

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
