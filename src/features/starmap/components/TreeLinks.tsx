/*
 * The parts of the constellation tree that say what the picked constellation
 * is tied to (#867, #868): the lines of its card, the way out drawn on the
 * sky, and the hints at the edge for what is not in the picture. Where they
 * stand is `ConstellationTree.tsx`'s; how far they reach, `fold/leadsTo.ts`'s.
 */
import { ArrowDown, ArrowUp, ArrowUpRight, ChevronRight } from 'lucide-react'
import { useEffect, useState, type ReactNode, type RefObject } from 'react'
import { PlanetGlyph } from '@/features/solarSystem/PlanetGlyph'
import type { PlanetBody } from '@/features/solarSystem/planetArt'
import { hintLine, type Box } from '@/features/starmap/fold/edgeHints'
import type { Point } from '@/features/starmap/fold/orbitLayout'
import { Sparkle } from '@/features/starmap/lighthouse/LighthousePanel'
import { cn } from '@/lib/utils'

/** One end of a relation, as the card and the hints name it. */
export type TreeLink = {
  id: string
  label: string
  /** Learnt, or presumed so. */
  known: boolean
  horizon?: boolean
  /** The name of the route it is on, where that is not the one shown (#859). */
  route?: string
  /** Set when it is in the other subject. */
  subject?: { name: string; body: PlanetBody }
  /** Set when it stands for several of that subject at once, in a hint. */
  several?: { subjectId: string; count: number }
}

/** The mark before a name: learnt gold, not yet an empty ring; a horizon chapter's spark; the other subject's planet. */
function LinkMark({ link }: { link: Pick<TreeLink, 'known' | 'horizon' | 'subject'> }) {
  if (link.subject) return <PlanetGlyph body={link.subject.body} size="16px" />
  if (link.horizon) return <Sparkle size={11} />
  return <span aria-hidden="true" className={cn('mx-[5px] size-1.5 shrink-0 rounded-full', link.known ? 'bg-[color:var(--shell136-gold)]' : 'border border-[color:var(--line-ready)]')} />
}

/** A line of the card that goes to what it names; without `onGo` (the Foundations glyph) it only names it. */
export function LinkLine({ link, height, stacked = false, onGo, label, ...data }: { link: TreeLink; height: number; /** In half a card: the name on two lines, or the subject under it. */ stacked?: boolean; onGo?: () => void; label?: string; 'data-tree-needs'?: string; 'data-tree-leads'?: string }) {
  const inside = (
    <>
      <span className="grid w-4 shrink-0 place-items-center">
        <LinkMark link={link} />
      </span>
      {stacked ? (
        <span className="flex min-w-0 flex-1 flex-col">
          <span className={cn('t-meta leading-[15px] text-type-secondary', link.subject ? 'truncate' : 't-clamp-2')}>{link.label}</span>
          {link.subject && <span className="truncate text-[11px] leading-[14px] text-type-dim">{link.subject.name}</span>}
        </span>
      ) : (
        <span className="min-w-0 flex-1 truncate t-meta text-type-secondary">{link.label}</span>
      )}
      {link.subject && !stacked && <span className="shrink-0 t-meta text-type-dim">{link.subject.name}</span>}
    </>
  )
  const look = 'flex w-full shrink-0 items-center gap-1.5 rounded-[var(--corner-list)] px-1'
  if (!onGo) return <span {...data} className={look} style={{ height }}>{inside}</span>
  return (
    <button
      {...data}
      type="button"
      onClick={onGo}
      aria-label={label}
      className={cn(look, 'cursor-pointer border-0 bg-transparent text-left hover:bg-[color:var(--shell136-chip)] focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring')}
      style={{ height }}
    >
      {inside}
      {!stacked && <ChevronRight aria-hidden="true" className="size-3.5 shrink-0 text-type-dim" />}
    </button>
  )
}

/** What it is tied to on another route, as one sentence: no line is drawn there, this is the way over. */
export function RouteLine({ link, height, text, onGo, ...data }: { link: TreeLink; height: number; text: string; onGo: () => void; 'data-tree-needs-elsewhere'?: string; 'data-tree-leads-elsewhere'?: string }) {
  return (
    <button
      {...data}
      type="button"
      onClick={onGo}
      className="flex w-full shrink-0 cursor-pointer items-center gap-1.5 rounded-[var(--corner-list)] border-0 bg-transparent px-1 text-left hover:bg-[color:var(--shell136-chip)] focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring"
      style={{ height }}
    >
      <span className="grid w-4 shrink-0 place-items-center">
        <LinkMark link={link} />
      </span>
      <span className="min-w-0 flex-1 t-meta leading-[17px] text-type-secondary">{text}</span>
      <ChevronRight aria-hidden="true" className="size-3.5 shrink-0 text-type-dim" />
    </button>
  )
}

export function LinkHeading({ height, children }: { height: number; children: ReactNode }) {
  return (
    <span className="flex w-full shrink-0 items-center px-1 t-meta text-type-dim" style={{ height }}>
      {children}
    </span>
  )
}

const HEAD = 15

/** The way out to what a constellation leads to: a thin whole line with an arrowhead; the way in is dotted and has none. */
export function WayOut({ d, far }: { d: string; far?: boolean }) {
  const points = d.slice(1).split('L').map((pair) => pair.split(' ').map(Number))
  if (points.length < 2) return null
  const [x, y] = points[points.length - 1]
  const [x0, y0] = points[Math.max(0, points.length - 4)]
  return (
    <g data-tree-way-out>
      <path d={d} fill="none" strokeLinecap="round" className={cn('starmap-tree-way-out', far && 'starmap-tree-way-out-far')} />
      <g transform={`translate(${x} ${y}) rotate(${(Math.atan2(y - y0, x - x0) * 180) / Math.PI})`}>
        {/* The icon's point is at 15 of its 24. */}
        <ChevronRight x={(-HEAD * 15) / 24} y={-HEAD / 2} width={HEAD} height={HEAD} className="starmap-tree-way-out-head" />
      </g>
    </g>
  )
}

export type TreeHint = { link: TreeLink; kind: 'needs' | 'leads'; /** Across to the other subject, or a scroll up or down. */ way: 'across' | 'up' | 'down'; box: Box }

/** What a hint takes across, besides its name: padding, mark, arrow and the gaps between them. */
export const HINT_ROOM = 80
export const HINT_HEIGHT = 44

export function EdgeHint({ hint, caption, name, label, onGo }: { hint: TreeHint; caption: string | null; name: string; label: string; onGo: (byKey: boolean) => void }) {
  const Arrow = hint.way === 'across' ? ArrowUpRight : hint.way === 'up' ? ArrowUp : ArrowDown
  return (
    <button
      type="button"
      data-tree-hint={hint.link.id}
      data-tree-hint-way={hint.way}
      aria-label={label}
      onClick={(event) => onGo(event.detail === 0)}
      className="starmap-flat pointer-events-auto absolute flex cursor-pointer items-center gap-1.5 rounded-[var(--corner-pill)] px-3 text-left focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
      style={hint.box}
    >
      <span className="grid w-4 shrink-0 place-items-center">
        <LinkMark link={hint.link} />
      </span>
      <span className="flex min-w-0 flex-1 flex-col">
        {caption !== null && <span className="truncate text-[11px] leading-[14px] text-type-dim">{caption}</span>}
        <span className="truncate t-meta leading-[17px] text-type-primary">{name}</span>
      </span>
      <Arrow aria-hidden="true" className="size-4 shrink-0 text-[color:var(--starmap-ice)]" />
    </button>
  )
}

/** Between the picked planet and the other subject's hints, following the scroll: dotted for the way in, whole with an arrowhead for the way out. */
export function HintLines({ scroller, from, hints, over, lines, width, height }: {
  scroller: RefObject<HTMLElement | null>
  /** The picked planet, and what its lines had better not cross, both as the tree has them, not as scrolled. */
  from: { x: number; y: number; r: number }
  hints: readonly TreeHint[]
  over: readonly { box: Box; weight: number }[]
  /** The picked one's own lines, which these had better not cross. */
  lines: readonly (readonly Point[])[]
  width: number
  height: number
}) {
  const [top, setTop] = useState(() => scroller.current?.scrollTop ?? 0)
  useEffect(() => {
    const el = scroller.current
    if (!el) return
    const read = () => setTop(el.scrollTop)
    read()
    el.addEventListener('scroll', read, { passive: true })
    return () => el.removeEventListener('scroll', read)
  }, [scroller])
  const seen = over.map(({ box, weight }) => ({ box: { ...box, top: box.top - top }, weight }))
  const drawn = lines.map((line) => line.map(({ x, y }) => ({ x, y: y - top })))
  return (
    <svg aria-hidden="true" width={width} height={height} className="pointer-events-none absolute top-0 left-0 overflow-hidden">
      {hints.map((hint) => {
        const d = hintLine({ ...from, y: from.y - top }, hint.box, seen, drawn)
        return (
          <g key={hint.link.id} data-tree-hint-line={hint.link.id}>
            {hint.kind === 'leads' ? <WayOut d={d} /> : <path d={d} fill="none" strokeLinecap="round" className="starmap-tree-route" />}
          </g>
        )
      })}
    </svg>
  )
}
