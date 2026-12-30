/*
 * The subject switcher as planets (card 136): one small flat planet and the
 * subject's name per galaxy.
 *
 * There is no always-open row (card 136 follow-up; on a phone too, card 139): where you are -- the
 * subject's planet, name and count at the top right -- is itself the switch
 * (`SubjectFold`). Pressed, the other subjects open to its left, each planet
 * and name, over whatever is there -- in one row, or, where the row would reach
 * the way back, stacked in a panel as wide as the widest name; choosing one
 * goes there and folds it.
 * Escape (focus back on the trigger), a press outside or tabbing out fold it
 * too. The open row lies over the line, so the line does not move.
 *
 * On a phone (`drop`) the switch is a pill at the top right, as the planet is
 * on a wide stage: the current planet, its subject's name and a ▾, 44 px high.
 * Pressed, the other subjects drop down under it, right-aligned with it, one
 * per line, each planet and name, within the screen's 16 px margins; the rest
 * is the same.
 */
import { ChevronDown } from 'lucide-react'
import { useEffect, useId, useLayoutEffect, useRef, useState, type KeyboardEvent, type ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { PlanetGlyph } from '@/features/solarSystem/PlanetGlyph'
import type { PlanetBody } from '@/features/solarSystem/planetArt'
import { planetOrMoon } from '@/features/solarSystem/subjectPlanet'
import { cn } from '@/lib/utils'
import { MotionAside, MotionGlide, MotionSwap } from '@/motion'

/** The planet a subject is drawn as; a subject without one is the moon. */
export function subjectPlanet(subjectId: string, name: string): PlanetBody {
  return planetOrMoon(subjectId, name)
}

export type PlanetSwitcherItem = { key: string; to: string; label: string; subjectId: string }

const TAB =
  'inline-flex min-h-11 min-w-11 shrink-0 items-center justify-center gap-1 rounded-[var(--corner-pill)] border border-solid text-[14px] font-bold no-underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring'
const TAB_ACTIVE = 'border-[color:var(--shell136-line-strong)] bg-[color:var(--shell136-chip)] text-on-sky'
const TAB_OTHER = 'border-transparent text-[color:var(--on-sky-text-body)] hover:text-on-sky'
/**
 * 竖排的学科菜单（手机下拉、宽屏放不下一行时）照 Material 3 的菜单：列表上下各留 8，每项 48 高、左右 12，
 * 项与项之间不留空，悬停时整行着底色。
 */
const MENU_LIST = 'flex-col items-stretch py-[var(--space-8)]'
const MENU_ITEM = 'min-h-12 justify-start rounded-none border-0 px-[var(--space-12)] hover:bg-[color:var(--shell136-chip)]'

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
  drop = false,
  keepOut = false,
  beside = '',
  order,
  children,
}: {
  label: string
  items: PlanetSwitcherItem[]
  activeIndex: number
  changeLabel: (name: string) => string
  whole: boolean
  room?: () => number | null
  /** On a phone: the trigger is a pill (planet, name, ▾) and the subjects drop down under it. */
  drop?: boolean
  /** It stands over the open constellation: the canvas keeps stars and names off it. */
  keepOut?: boolean
  /** What the block beside the planet is about: as that changes, and its width with it, the planet goes to its new place. */
  beside?: string
  /** The subjects as they stand side by side: which way the pill's words go for those of another. */
  order?: readonly string[]
  children?: ReactNode
}) {
  const [open, setOpen] = useState(false)
  const [maxWidth, setMaxWidth] = useState<number | null>(null)
  const [stacked, setStacked] = useState(false)
  const frameRef = useRef<HTMLDivElement>(null)
  const buttonRef = useRef<HTMLButtonElement>(null)
  const navRef = useRef<HTMLDivElement>(null)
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
    if (!open || drop) return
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
  }, [open, room, items, drop])

  const glyph = current ? <PlanetGlyph body={subjectPlanet(current.subjectId, current.label)} size="40px" className="shrink-0" /> : null
  // One subject (or none): the block alone, nothing to open.
  if (!current || others.length === 0) {
    return (
      <div data-subject-fold data-canvas-keepout={keepOut ? '' : undefined} className="flex min-w-0 items-center gap-3">
        <MotionAside away={whole} role="heading" className="flex shrink-0">
          {!whole && (
            <MotionGlide id={beside} role="heading" className="flex shrink-0">
              {glyph}
            </MotionGlide>
          )}
        </MotionAside>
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
      data-canvas-keepout={keepOut ? '' : undefined}
      data-planet-switcher-frame
      data-planet-folding={open ? 'open' : 'folded'}
      className="group/fold relative flex min-w-0 items-center gap-3"
      onKeyDown={onKeyDown}
      onBlur={(event) => {
        if (open && !event.currentTarget.contains(event.relatedTarget)) setOpen(false)
      }}
    >
      {drop && (
        // The button is the same for every subject, and keeps the focus; the pill it is seen as goes with the name, whose width it has.
        <button {...trigger} className="group/pill relative min-h-11 max-w-full cursor-pointer rounded-[var(--corner-pill)] border-0 bg-transparent p-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring">
          <MotionSwap
            id={current.subjectId}
            role="heading"
            order={order}
            className={cn(
              TAB,
              TAB_ACTIVE,
              'starmap-flat flex pr-2 pl-1.5 group-hover/pill:border-[color:var(--shell136-line-strong)] group-aria-expanded/pill:border-[color:var(--shell136-line-strong)]',
            )}
          >
            <PlanetGlyph body={subjectPlanet(current.subjectId, current.label)} size="28px" className="shrink-0" />
            <span aria-hidden="true" className="min-w-0 truncate">
              {current.label}
            </span>
            {chevron}
          </MotionSwap>
        </button>
      )}
      {!drop && (
        <MotionAside away={whole} role="heading" className="flex shrink-0">
          {!whole && (
            <MotionGlide id={beside} role="heading" className="flex shrink-0">
              <button {...trigger} className={cn(FOLD_TRIGGER, 'inline-flex shrink-0 items-center gap-1 rounded-[var(--corner-pill)] p-1 pr-2')}>
                {glyph}
                {chevron}
              </button>
            </MotionGlide>
          )}
        </MotionAside>
      )}
      {children}
      {!drop && (
        <MotionAside away={!whole} role="heading" className="flex shrink-0">
          {whole && chevron}
        </MotionAside>
      )}
      {/* Laid over the block: the planet, the name and the count all open it, and the h1 stays a heading. */}
      {!drop && whole && <button {...trigger} className={cn(FOLD_TRIGGER, 'absolute -inset-2 rounded-[var(--corner-card)]')} />}
      {/* The first row centred on the block (a row is 50 high); short of room the subjects stack downward, over the map. */}
      <MotionAside
        as="nav"
        away={!open}
        role="heading"
        ref={navRef}
        id={listId}
        aria-label={label}
        data-planet-switcher
        data-planet-stacked={stacked || drop ? '' : undefined}
        data-planet-drop={drop ? '' : undefined}
        style={drop || maxWidth == null ? undefined : { maxWidth }}
        className={cn(
          drop
            ? cn('starmap-flat absolute top-full right-0 z-10 mt-1 flex w-max max-w-[calc(100vw-2rem)] overflow-hidden rounded-[var(--corner-card)]', MENU_LIST)
            : 'starmap-flat absolute top-1/2 right-full z-10 mr-4 flex w-max -translate-y-[25px] overflow-hidden rounded-[var(--corner-card)]',
          !drop && (stacked ? MENU_LIST : 'items-center gap-0.5 p-0.5'),
        )}
      >
        {others.map((item) => (
          <Link
            key={item.key}
            to={item.to}
            data-planet-tab={item.subjectId}
            onClick={() => setOpen(false)}
            className={cn(TAB, TAB_OTHER, stacked || drop ? MENU_ITEM : 'pr-3 pl-1.5')}
          >
            <PlanetGlyph body={subjectPlanet(item.subjectId, item.label)} size="28px" className="shrink-0" />
            <span className="whitespace-nowrap">{item.label}</span>
          </Link>
        ))}
      </MotionAside>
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
