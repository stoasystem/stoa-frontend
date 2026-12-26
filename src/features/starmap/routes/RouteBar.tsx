/*
 * The buttons that say which route of the subject the constellation map shows
 * (stoa-frontend#859), one for each, and beside them where a lighthouse's path
 * goes on when it leaves the route shown, or comes from. Nothing where the subject is one route.
 *
 * Which button stands in which row is counted here (`routeBarRows`), not left
 * to the browser's wrapping: the tree under the bar starts where the bar ends.
 */
import { ChevronLeft, ChevronRight } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Sparkle } from '@/features/starmap/lighthouse/LighthousePanel'
import { cn } from '@/lib/utils'

/** A route as its button has it. */
export type RouteButton = {
  id: string
  name: string
  /** The student's next step is on it. */
  next: boolean
  /** A lighthouse's path runs over it. */
  lighthouse: boolean
}

/** Where the path to these lighthouses goes on, or (`from`) has to come from first: the route's id and name. */
export type RouteOn = { id: string; name: string; lighthouses: string[]; from?: boolean }

const wayKey = (one: RouteOn) => (one.from ? 'tree.pathComesFrom' : 'tree.pathGoesOn')

/** The buttons, on one line or two to a line, or only where a path goes on. */
export type RouteBarRow = { buttons: readonly RouteButton[]; lines: number; on: RouteOn[] }

/** CSS px. */
export const ROUTE_BAR = {
  /** A line of buttons: alone, with the edge it stands in, as tall as a finger wants; two over each other need that each. */
  line: 38,
  lines: 44,
  /** Round the group of buttons, and under each row. */
  edge: 6,
  under: 6,
  /** The bar starts this far over the tree, in the room the map's header leaves free. */
  lift: 48,
  wide: { left: 24, right: 220 },
  phone: { left: 10, right: 10 },
  /** What a button takes besides its name: its padding; each mark; and what the group of them takes. */
  pad: 28,
  mark: 18,
  group: 6,
  gap: 8,
} as const

export function routeBarRows(
  buttons: readonly RouteButton[],
  goesOn: readonly RouteOn[],
  t: (key: string, own: Record<string, unknown>) => string,
  { wide, width, textWidth }: { wide: boolean; width: number; textWidth: (text: string) => number },
): RouteBarRow[] {
  if (buttons.length < 2) return []
  const side = wide ? ROUTE_BAR.wide : ROUTE_BAR.phone
  const room = width - side.left - side.right
  const widthOf = (button: RouteButton) => textWidth(button.name) + ROUTE_BAR.pad + (button.next ? ROUTE_BAR.mark : 0) + (button.lighthouse ? ROUTE_BAR.mark : 0)
  const all = buttons.reduce<number>((sum, button) => sum + widthOf(button), ROUTE_BAR.group)
  const oneLine = all <= room
  const rows: RouteBarRow[] = [{ buttons, lines: oneLine ? 1 : Math.ceil(buttons.length / 2), on: [] }]
  let free = oneLine ? room - all : 0
  for (const one of goesOn) {
    const own = textWidth(t(wayKey(one), { route: one.name })) + ROUTE_BAR.pad + 2 * ROUTE_BAR.mark + ROUTE_BAR.gap
    if (own > free) {
      rows.push({ buttons: [], lines: 1, on: [] })
      free = room
    }
    rows[rows.length - 1].on.push(one)
    free -= own
  }
  return rows
}

const rowHeight = (row: RouteBarRow) => row.lines * (row.lines === 1 ? ROUTE_BAR.line : ROUTE_BAR.lines) + ROUTE_BAR.edge

/** What the bar takes down from its top, the room under it included. */
export function routeBarHeight(rows: readonly RouteBarRow[]): number {
  return rows.reduce<number>((sum, row) => sum + rowHeight(row) + ROUTE_BAR.under, 0)
}

function NextMark() {
  return (
    <svg aria-hidden="true" width={12} height={12} viewBox="0 0 12 12" className="shrink-0">
      <circle cx={6} cy={6} r={4.75} className="starmap-route-next" />
    </svg>
  )
}

export function RouteBar({ rows, label, shown, wide, top, subjectId, announce, onShow }: {
  rows: readonly RouteBarRow[]
  label: string
  /** The route now shown. */
  shown: string | null
  wide: boolean
  top: number
  subjectId: string
  /** What a screen reader hears once another route of the same subject is shown. */
  announce: string
  onShow: (id: string) => void
}) {
  const { t } = useTranslation('starmap')
  const [said, setSaid] = useState('')
  const before = useRef({ subjectId, shown })
  useEffect(() => {
    if (before.current.subjectId === subjectId && before.current.shown === shown) return
    setSaid(before.current.subjectId === subjectId ? announce : '')
    before.current = { subjectId, shown }
  }, [subjectId, shown, announce])
  const side = wide ? ROUTE_BAR.wide : ROUTE_BAR.phone
  return (
    <div
      // On wide over the map's header (z-20), whose empty stretch reaches down here and would take the clicks; on a phone under it, for the subjects open down over the buttons.
      data-route-bar
      data-starmap-overlay
      role="group"
      aria-label={label}
      className={cn('pointer-events-none absolute flex flex-col', wide ? 'z-[21]' : 'z-10')}
      style={{ top, left: side.left, right: side.right, gap: ROUTE_BAR.under }}
    >
      {rows.map((row, i) => (
        <div key={i} className="flex items-center" style={{ height: rowHeight(row), gap: ROUTE_BAR.gap }}>
          {row.buttons.length > 0 && (
            <div className={cn('starmap-flat pointer-events-auto p-[3px]', row.lines === 1 ? 'flex rounded-[var(--corner-pill)]' : 'grid grid-cols-2 rounded-[25px]', !wide && 'w-full')}>
              {row.buttons.map((button) => {
                const here = button.id === shown
                const notes = [button.next && t('tree.routeNext'), button.lighthouse && t('tree.routeLighthouse')].filter(Boolean)
                return (
                  <button
                    key={button.id}
                    type="button"
                    data-route={button.id}
                    aria-pressed={here}
                    aria-label={[button.name, ...notes].join('. ')}
                    onClick={() => onShow(button.id)}
                    style={{ height: row.lines === 1 ? ROUTE_BAR.line : ROUTE_BAR.lines }}
                    className={cn(
                      row.lines === 1 && 'before:absolute before:inset-x-0 before:-inset-y-[3px]',
                      'relative flex cursor-pointer items-center justify-center gap-1.5 rounded-[var(--corner-pill)] border-0 bg-transparent px-3.5 t-meta leading-[15px] focus-visible:outline-2 focus-visible:outline-offset-0 focus-visible:outline-ring',
                      here ? 'bg-[color:var(--shell136-chip)] font-semibold text-type-primary' : 'text-type-secondary hover:text-type-primary',
                    )}
                  >
                    {button.next && <NextMark />}
                    <span className={row.lines === 1 ? 'whitespace-nowrap' : 'text-balance'}>{button.name}</span>
                    {button.lighthouse && <Sparkle size={12} />}
                  </button>
                )
              })}
            </div>
          )}
          {row.on.map((one) => (
            <button
              key={`${one.from}:${one.id}`}
              type="button"
              {...{ [one.from ? 'data-route-comes-from' : 'data-route-goes-on']: one.id }}
              aria-label={t(`${wayKey(one)}Label`, { names: one.lighthouses.join(', '), route: one.name })}
              onClick={(event) => {
                // This one goes with the route it is said on: the focus goes to the button of the one now shown.
                event.currentTarget.closest('[data-route-bar]')?.querySelector<HTMLElement>(`[data-route="${CSS.escape(one.id)}"]`)?.focus({ preventScroll: true })
                onShow(one.id)
              }}
              className="starmap-flat pointer-events-auto flex h-11 cursor-pointer items-center gap-1.5 rounded-[var(--corner-pill)] px-3.5 t-meta whitespace-nowrap text-[color:var(--starmap-ice)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
            >
              {one.from && <ChevronLeft aria-hidden="true" className="size-3.5 shrink-0" />}
              <Sparkle size={12} />
              {t(wayKey(one), { route: one.name })}
              {!one.from && <ChevronRight aria-hidden="true" className="size-3.5 shrink-0" />}
            </button>
          ))}
        </div>
      ))}
      <p role="status" aria-live="polite" className="sr-only" data-route-announce>
        {said}
      </p>
    </div>
  )
}
