/*
 * A subject's star map in the primary tier (ADR 0009, #904): one path of at
 * most five constellations (`juniorPath.ts`), and Murmi saying which one is
 * next, with the one button into it. Every other constellation is on the whole
 * map, one press away; nothing is locked (ADR 0004).
 *
 * Learned, being learned and still to come differ without their colours: a
 * full ring with a tick; larger, with the ring as far as it is; smaller and
 * dim, at the end of a dotted line. Gold is for what is learned only (ADR 0008).
 *
 * The student's lighting moment and the reviews due are here as on the whole
 * map: a star lit a moment ago is celebrated on its constellation, and that
 * constellation is on the path for it; Murmi's reminder keeps its place under
 * the subject. What is inside a constellation is the star map's own.
 */
import { Check, ChevronLeft, RotateCcw } from 'lucide-react'
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, useLocation } from 'react-router-dom'
import { MurmiSays, type MurmiSaysAction } from '@/components/brand/MurmiSays'
import { useAskUsagePeriod } from '@/features/ask/useAskUsagePeriod'
import { reviewWay } from '@/features/solarSystem/continueWay'
import { useBoxSize, useDockNotice, useHeight } from '@/features/solarSystem/homeBox'
import { HomeSearch } from '@/features/solarSystem/homeParts'
import { PlanetGlyph } from '@/features/solarSystem/PlanetGlyph'
import type { PlanetBody } from '@/features/solarSystem/planetArt'
import { subjectPlanet } from '@/features/starmap/components/PlanetSwitcher'
import { regionProgress, type RegionProgress } from '@/features/starmap/constellation/regions'
import { useMapExtras } from '@/features/starmap/fold/mapExtras'
import { bodyShare, ringStroke } from '@/features/starmap/junior/juniorBody'
import { JUNIOR_MAP_PHONE_BELOW, nameRooms, planJuniorMap, type NameSize } from '@/features/starmap/junior/juniorMapLayout'
import { juniorPath, type JuniorStop } from '@/features/starmap/junior/juniorPath'
import { useJuniorLight } from '@/features/starmap/junior/useJuniorLight'
import { withWholeSky, type FromJuniorPath } from '@/features/starmap/junior/wholeSky'
import { LightingOverlay } from '@/features/starmap/lighting/LightingOverlay'
import { usePlanetGlow } from '@/features/starmap/lighting/usePlanetGlow'
import { shortNameOf, subjectOfNebula, type StarMap } from '@/features/starmap/model/starMap'
import { usePrefersReducedMotion } from '@/features/starmap/motion/usePrefersReducedMotion'
import { HORIZON, horizonCircle } from '@/features/starmap/render/constellations'
import { RegionPlanetGlyph } from '@/features/starmap/regionPlanet/RegionPlanetGlyph'
import { ReviewReminderCorner } from '@/features/starmap/reviewReminder/ReviewReminderMurmi'
import { mostDueStar } from '@/features/starmap/reviewReminder/reviewReminder'
import { clusterPath, pathForTarget } from '@/features/starmap/view/layers'
import { useMotionPaused } from '@/lib/attention'
import type { ReviewSummary } from '@/types/practice'
import '@/features/starmap/junior/junior.css'

/** From here on the way to the whole sky has the corner; below, a row of its own over the dock. */
const CORNER_FROM = 1100
/** Between the lowest name and Murmi. */
const UNDER = 10
/** Room kept between the name of the planet you are on and Murmi, when the page first shows it. */
const NAME_GAP_SHOWN = 12
/** The least room above Murmi, under the title, for it to keep to the foot of what is seen: a phone's planet and its name. */
const STUCK_ROOM = 160

export type JuniorMapProps = {
  /** The sky as it is. */
  map: StarMap
  /** The sky as it is drawn: a star waiting for its lighting moment not lit yet (`useLightingStage`). */
  shown: StarMap
  /** The constellation of the star whose moment comes next, if any. */
  waitingRegionId: string | null
  ownerId: string
  /** The reviews due, while Murmi calls. */
  review: { summary: ReviewSummary; onOpen?: () => void } | null
  onReveal: (unitId: string) => void
  onShown: () => void
}

export function JuniorMap({ map, shown, waitingRegionId, ownerId, review, onReveal, onShown }: JuniorMapProps) {
  const { t } = useTranslation('starmap')
  const { search } = useLocation()
  const { studentYear } = useMapExtras()
  const subjectId = map.subject.subjectId
  useEffect(() => onShown(), [onShown])

  // Once a moment has been here its constellation stays, so the path does not change under it.
  const [celebrated, setCelebrated] = useState<{ subjectId: string; regionId: string } | null>(null)
  if (waitingRegionId && (celebrated?.regionId !== waitingRegionId || celebrated.subjectId !== subjectId)) setCelebrated({ subjectId, regionId: waitingRegionId })
  const keep = waitingRegionId ?? (celebrated?.subjectId === subjectId ? celebrated.regionId : null)
  const path = useMemo(() => juniorPath(map, subjectId, studentYear, keep), [map, subjectId, studentYear, keep])
  const stops = path.stops.map((stop) => ({ ...stop, progress: regionProgress(shown, stop.regionId) }))
  const nameOf = ({ regionId, progress }: { regionId: string; progress: RegionProgress }) => {
    const nebula = map.nebulae.find((one) => one.topicId === regionId)
    return nebula ? shortNameOf(nebula) : t(progress.region.nameKey)
  }

  const section = useRef<HTMLElement>(null)
  const page = useRef<HTMLDivElement>(null)
  const canvas = useRef<HTMLCanvasElement>(null)
  const list = useRef<HTMLOListElement>(null)
  const box = useBoxSize()
  const sky = useBoxSize()
  const head = useHeight()
  const foot = useHeight()
  // Murmi keeps to the foot of what is seen only where a planet and its name still have room above it, under the title. A
  // phone held sideways, or a large zoom, leaves less: there Murmi stays in the flow, under the path, and the path has
  // the room above Ask's docked box (#900). Not from the path's own plan, which is laid out in the room this decides.
  const [askRoom, setAskRoom] = useState(0)
  useLayoutEffect(() => {
    const says = page.current?.querySelector<HTMLElement>('[data-junior-says]')
    setAskRoom(says ? parseFloat(getComputedStyle(says).paddingBottom) || 0 : 0)
  }, [foot.height])
  const stuck = foot.height > 0 && box.height - foot.height - head.height >= STUCK_ROOM
  // What the path has without the page scrolling; not its own box's height, which grows with it.
  const room = Math.max(0, box.height - (stuck ? foot.height : askRoom) - UNDER)
  const phone = sky.width < JUNIOR_MAP_PHONE_BELOW
  const still = usePrefersReducedMotion()
  const paused = useMotionPaused(page)
  const { paused: askPaused } = useAskUsagePeriod()
  const notice = useDockNotice(page, askPaused && box.width > 0)

  // The names as the browser sets them: the planets make room for as many lines as each takes.
  const roles = path.stops.map((stop) => stop.role)
  const rooms = nameRooms(roles, sky.width)
  const [sizes, setSizes] = useState<readonly NameSize[]>([])
  const measure = useCallback(() => {
    const now = [...(list.current?.querySelectorAll<HTMLElement>('[data-junior-name]') ?? [])].map((name) => ({ width: name.offsetWidth, height: name.offsetHeight }))
    setSizes((was) => (was.length === now.length && was.every((size, i) => size.width === now[i].width && size.height === now[i].height) ? was : now))
  }, [])
  const asWritten = JSON.stringify([stops.map(nameOf), rooms])
  useLayoutEffect(measure, [measure, asWritten])
  useEffect(() => {
    // The font may come after the names were first set.
    const fonts = (document as Document & { fonts?: FontFaceSet }).fonts
    fonts?.addEventListener?.('loadingdone', measure)
    return () => fonts?.removeEventListener?.('loadingdone', measure)
  }, [measure])
  const planKey = JSON.stringify([roles, stops.map((_, i) => sizes[i] ?? { width: rooms[i], height: 24 }), path.before, path.after, sky.width, room, head.height])
  const plan = useMemo(() => {
    const [as, names, before, after, width, height, top] = JSON.parse(planKey) as [typeof roles, NameSize[], boolean, boolean, number, number, number]
    return planJuniorMap(as.map((role, i) => ({ role, name: names[i] })), { before, after }, { width, height, top })
  }, [planKey])

  // The lighting moment: on the constellation of its star.
  const [busy, setBusy] = useState(false)
  const regionOf = useMemo(() => new Map(map.stars.map((star) => [star.unitId, star.nebulaId])), [map])
  const order = path.stops.map((stop) => stop.regionId).join(' ')
  const locate = useCallback(
    (unitId: string) => {
      const at = plan.stops[order.split(' ').indexOf(regionOf.get(unitId) ?? '')]
      const scroller = page.current
      // On a small screen the page scrolls: out of sight, or behind Murmi at the foot of what is seen, it waits.
      const footTop = scroller && stuck ? Math.min(sky.height, scroller.scrollTop + scroller.clientHeight - foot.height) : sky.height
      if (!at || !scroller || at.y < scroller.scrollTop || at.y > footTop) return null
      // Its label keeps clear of everything written: the names, where you are, Murmi. A planet it may cover.
      const keepClear = [
        ...plan.stops.map(({ x, y, r }, i) => ({ x0: x - (sizes[i]?.width ?? 0) / 2, x1: x + (sizes[i]?.width ?? 0) / 2, y0: y + r, y1: y + r + 5 + (sizes[i]?.height ?? 0) })),
        { x0: 0, x1: sky.width, y0: 0, y1: head.height },
        { x0: 0, x1: sky.width, y0: footTop, y1: footTop + foot.height },
      ]
      return { x: at.x, y: at.y, size: at.r * 1.2, keepClear }
    },
    [plan, order, regionOf, sizes, sky.width, sky.height, head.height, foot.height, stuck],
  )
  const glow = useRef<HTMLDivElement>(null)
  const ignite = usePlanetGlow(glow, locate)
  const at = roles.indexOf('current')
  // Murmi stays at the foot of what is seen (#900): where the path is taller than the room, the page first shows the
  // planet you are on with its name above Murmi. It keeps to that while the page settles (names measured, the reminder
  // arriving under Murmi, Ask's inset), until you scroll yourself.
  useEffect(() => {
    const scroller = page.current
    if (!scroller) return
    let yoursNow = false
    const yours = () => {
      yoursNow = true
    }
    const place = () => {
      const says = scroller.querySelector<HTMLElement>('[data-junior-says]')
      const current = scroller.querySelector<HTMLElement>('[data-junior-stop="current"]')
      if (yoursNow || !says || !current) return
      const origin = scroller.getBoundingClientRect().top - scroller.scrollTop
      // Under Murmi, or in the flow under Ask's docked box, which Murmi's bottom padding is as tall as.
      const under = says.dataset.juniorStuck === undefined ? parseFloat(getComputedStyle(says).paddingBottom) || 0 : says.offsetHeight
      const seen = scroller.clientHeight - under
      // The planet you are on, then as many learned ones under it as fit with it: each whole, its name above Murmi, the
      // planet you are on never scrolled up under the title.
      const title = scroller.querySelector<HTMLElement>('[data-junior-head]')?.offsetHeight ?? 0
      const bottomOf = (stop: HTMLElement) => stop.getBoundingClientRect().bottom - origin + NAME_GAP_SHOWN
      const most = current.getBoundingClientRect().top - origin - title + seen
      const learned = [...scroller.querySelectorAll<HTMLElement>('[data-junior-stop="learned"]')].map(bottomOf).filter((bottom) => bottom <= most)
      scroller.scrollTop = Math.max(0, Math.max(bottomOf(current), ...learned) - seen)
    }
    const events = ['wheel', 'touchstart', 'keydown', 'pointerdown'] as const
    for (const event of events) scroller.addEventListener(event, yours, { passive: true })
    // The border box: Murmi grows by its padding too, when Ask moves its box.
    const observer = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(place)
    for (const child of scroller.querySelectorAll('[data-junior-says], [data-junior-says] + div, [data-junior-stop]')) observer?.observe(child, { box: 'border-box' })
    place()
    return () => {
      observer?.disconnect()
      for (const event of events) scroller.removeEventListener(event, yours)
    }
  }, [subjectId, order, stuck])
  useJuniorLight(canvas, plan, { width: sky.width, height: sky.height, current: at, still, held: paused || busy || waitingRegionId !== null })

  const wholeSky = { to: pathForTarget(subjectId, { layer: 'map' }) + withWholeSky(search, true), state: { fromJuniorPath: true } satisfies FromJuniorPath }
  const into = (regionId: string) => ({ to: clusterPath(subjectId, regionId) + search, state: { fromSky: true } })
  const says = ((): { title: string; line: string; action: MurmiSaysAction } => {
    const current = stops[at]
    if (current) {
      const { lit, total, state } = current.progress
      const started = lit > 0 || state === 'active'
      return {
        title: t(started ? 'solarSystem.junior.underWay' : 'solarSystem.junior.nextUp', { star: nameOf(current) }),
        line: current.gap ? t('junior.tricky') : t('junior.starsLeft', { count: total - lit }),
        action: { label: t(started ? 'solarSystem.junior.goOn' : 'solarSystem.junior.start'), ...into(current.regionId) },
      }
    }
    const due = mostDueStar({ stars: map.stars.filter((star) => subjectOfNebula(map, star.nebulaId) === subjectId) })
    if (due) return { title: t('junior.allLit'), line: t('solarSystem.junior.again', { star: shortNameOf(due) }), action: { label: t('solarSystem.junior.repeat'), ...reviewWay({ subjectId, star: due }, map) } }
    return { title: t('junior.allLit'), line: t('junior.lookAround'), action: { label: t('solarSystem.junior.start'), ...wholeSky } }
  })()

  const learned = stops.filter(({ progress }) => progress.state === 'done').length
  const ownBody = subjectPlanet(subjectId, map.subject.name)
  const corner = box.width >= CORNER_FROM
  const reminder = review && <ReviewReminderCorner mood="calling" summary={review.summary} ownerId={ownerId} onOpen={review.onOpen} words={t('junior.review', { count: review.summary.dueCount })} />
  const wholeLink = (
    <Link {...wholeSky} data-junior-whole className="junior-whole starmap-flat">
      {t('junior.wholeSky')}
    </Link>
  )

  return (
    <section
      ref={section}
      data-junior-map={phone ? 'phone' : 'wide'}
      data-attn-paused={paused || undefined}
      aria-label={t('junior.path', { subject: map.subject.name })}
      className="absolute inset-0 isolate overflow-hidden text-[color:var(--on-sky-text)]"
    >
      <div ref={box.ref} className="pointer-events-none absolute inset-0">
        {box.width > 0 && <Ground body={ownBody} width={box.width} height={box.height} />}
      </div>
      <div
        ref={page}
        data-junior-page
        className="absolute inset-0 overflow-x-hidden overflow-y-auto overscroll-contain"
        // A planet reached by the keyboard scrolls out from under the title and Murmi.
        style={{ scrollPaddingTop: head.height, scrollPaddingBottom: stuck ? foot.height : 'var(--page-bottom-inset, 0px)' }}
      >
        <div className="relative flex min-h-full flex-col">
          {/* Kept in sight while a short phone scrolls the path, as Murmi is at the foot; of no height, so the path lays out as before. */}
          <div className="sticky top-0 z-4 h-0">
            {/* Its empty parts let a tap through to the path under it; the sky behind it fades the path scrolling under it. */}
            <div ref={head.ref} data-junior-head className="pointer-events-none absolute inset-x-0 top-0 flex items-start bg-[linear-gradient(to_bottom,var(--sky)_65%,transparent)] [&_a]:pointer-events-auto [&_button]:pointer-events-auto justify-between gap-3 px-4 pt-1 pb-3 sm:px-6 sm:pt-4 sm:pb-4">
              <Link
                to={'/' + withWholeSky(search, false)}
                aria-label={t('shell136.backToGalaxy')}
                data-starmap-galaxy-link
                className="inline-flex min-h-11 shrink-0 items-center gap-1 text-[15px] font-bold whitespace-nowrap text-[color:var(--on-sky-text-body)] hover:opacity-70 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
              >
                <ChevronLeft size={18} strokeWidth={1.8} aria-hidden="true" />
                <span aria-hidden="true">{t('shell136.galaxy')}</span>
              </Link>
              <div className="flex min-w-0 flex-col items-end gap-2">
                <div className="flex min-w-0 items-center gap-2.5 sm:gap-3.5">
                  {/* The narrowest phones have room for the subject's name only; its planet is at the foot of the page. */}
                  <PlanetGlyph body={ownBody} size={phone ? '48px' : '72px'} className="-my-2 shrink-0 max-[359px]:hidden" />
                  <div className="min-w-0">
                    <h1 className="junior-subject">{map.subject.name}</h1>
                    <p className="m-0 mt-1.5 flex gap-1.5">
                      <span className="sr-only">{t('junior.learnedOf', { count: stops.length, done: learned })}</span>
                      {stops.map(({ regionId, role, progress }) => (
                        <span key={regionId} aria-hidden="true" data-junior-dot={progress.state === 'done' ? 'learned' : role === 'next' ? 'next' : 'current'} className="junior-dot" />
                      ))}
                    </p>
                  </div>
                </div>
                {corner && reminder}
              </div>
            </div>
          </div>

          {/*
            Read and reached first after where you are, drawn under the path. On a short phone the path is taller than the
            room and the page scrolls (#900): Murmi and the buttons stay at the foot of what is seen, clear of Ask's docked
            box (its bottom padding is `--page-bottom-inset`, which Ask sets from where it puts the box), and the path
            scrolls behind them.
          */}
          <div
            ref={foot.ref}
            data-junior-says
            data-junior-stuck={stuck || undefined}
            // Its padding over Ask's dock is empty: a tap there reaches the path.
            className={`${stuck ? 'sticky bottom-0' : 'relative'} pointer-events-none z-4 order-last mx-auto w-full max-w-[640px] px-3 [&>*]:pointer-events-auto`}
            style={{ paddingBottom: `calc(var(--page-bottom-inset, 0px) + var(--space-12) + ${notice}px)` }}
          >
            <MurmiSays mood="pointing" {...says} />
            {box.width > 0 && !corner && (
              <div className="mt-2 flex flex-wrap items-center justify-end gap-x-3 gap-y-2">
                {reminder && <div className="mr-auto flex">{reminder}</div>}
                {wholeLink}
              </div>
            )}
          </div>
          <div ref={sky.ref} className="relative flex-1" style={{ minHeight: plan.height + UNDER }}>
            {sky.width > 0 && (
              <svg aria-hidden="true" className="pointer-events-none absolute inset-0 size-full overflow-visible">
                {plan.before && <path className="junior-line" data-junior-line="walked" d={lineOf(plan.before)} />}
                {plan.legs.map((leg, i) => (
                  <path key={path.stops[i + 1].regionId} className="junior-line" data-junior-line={path.stops[i + 1].role === 'next' ? 'ahead' : 'walked'} d={lineOf(leg)} />
                ))}
                {plan.after && <path className="junior-line" data-junior-line="ahead" d={lineOf(plan.after)} />}
              </svg>
            )}
            <canvas ref={canvas} aria-hidden="true" className="pointer-events-none absolute inset-0 size-full" />
            <div ref={glow} aria-hidden="true" data-junior-glow className="planet-glow" />
            <ol ref={list} className="m-0 list-none p-0">
              {stops.map((stop, i) => (
                <Stop
                  key={stop.regionId}
                  stop={stop}
                  name={nameOf(stop)}
                  placed={plan.stops[i]}
                  room={rooms[i]}
                  way={into(stop.regionId)}
                />
              ))}
            </ol>
          </div>
          <div className="junior-moment pointer-events-none absolute inset-0 z-5">
            <LightingOverlay map={map} locate={locate} ignite={ignite} onReveal={onReveal} onBusy={setBusy} shortNames />
          </div>
        </div>
      </div>
      {corner && (
        <div className="absolute right-6 z-4 flex" style={{ bottom: `calc(var(--page-bottom-inset, 0px) + var(--space-12) + ${notice}px)` }}>
          {wholeLink}
        </div>
      )}
      <HomeSearch map={map} subjectId={subjectId} width={box.width} getContainer={() => section.current} />
    </section>
  )
}

const lineOf = (points: readonly { x: number; y: number }[]) => points.map(({ x, y }, i) => `${i === 0 ? 'M' : 'L'}${x.toFixed(1)} ${y.toFixed(1)}`).join('')

/** `RegionPlanetGlyph` draws a body of 40 in a box of 144. */
const GLYPH_OF_BODY = 1.8

function Stop({
  stop,
  name,
  placed,
  room,
  way,
}: {
  stop: JuniorStop & { progress: RegionProgress }
  name: string
  placed: { x: number; y: number; r: number }
  room: number
  way: { to: string; state: unknown }
}) {
  const { t } = useTranslation('starmap')
  const { role, gap, regionId, progress } = stop
  const { lit, total, state } = progress
  const done = state === 'done'
  const { x, y, r } = placed
  const size = 2 * r
  const stroke = ringStroke(role)
  const ring = role !== 'next' || lit > 0
  const glyph = size * bodyShare(regionId, role, r, ring) * GLYPH_OF_BODY
  const said = done ? 'junior.learned' : role === 'current' ? 'junior.current' : gap ? 'junior.again' : lit > 0 ? 'junior.started' : 'junior.ahead'
  return (
    <li className="absolute" style={{ left: x, top: y - r }}>
      <Link
        {...way}
        data-nebula-link={regionId}
        data-junior-stop={role}
        data-junior-state={state}
        aria-current={role === 'current' ? 'step' : undefined}
        aria-label={t(said, { name, lit, total })}
        className="junior-stop"
      >
        <span className="relative block" style={{ width: size, height: size }}>
          <span className="junior-body absolute" style={{ inset: (size - glyph) / 2 }}>
            <RegionPlanetGlyph regionId={regionId} size={`${glyph}px`} />
          </span>
          {ring && (
            <svg aria-hidden="true" width={size} height={size} viewBox={`${-r} ${-r} ${size} ${size}`} className="absolute inset-0 overflow-visible">
              <circle className="junior-ring" r={r - stroke / 2} strokeWidth={stroke} />
              {lit > 0 && <circle className="junior-ring-lit" r={r - stroke / 2} strokeWidth={stroke} pathLength={100} strokeDasharray={`${(lit / Math.max(1, total)) * 100} 100`} transform="rotate(-90)" />}
            </svg>
          )}
          {(done || gap) && (
            <span aria-hidden="true" data-junior-badge={done ? 'learned' : 'again'} className="junior-badge" style={{ left: r * (1 + Math.SQRT1_2), top: r * (1 - Math.SQRT1_2) }}>
              {done ? <Check size={14} strokeWidth={3.4} /> : <RotateCcw size={14} strokeWidth={2.8} />}
            </span>
          )}
        </span>
        <span data-junior-name className="junior-name" style={{ maxWidth: room }}>
          {name}
        </span>
      </Link>
    </li>
  )
}

/** The subject's own planet at the foot of the page, as on its star map (`drawHorizon`). */
function Ground({ body, width, height }: { body: PlanetBody; width: number; height: number }) {
  const { cx, cy, r, rise } = horizonCircle(width, height)
  const down = rise * 0.12
  const discs = [
    [r + HORIZON.rim, 'dark', 0],
    [r, 'light', 0],
    [r, 'base', down],
    [r - rise * 0.4, 'band', down],
    [r - rise * 0.62, 'base', down],
    [r - rise * 0.8, 'dark', down],
  ] as const
  return (
    <svg aria-hidden="true" data-junior-ground={body} width={width} height={height} className="block">
      {discs.map(([radius, tone, drop], i) => (
        <circle key={i} cx={cx} cy={cy + drop} r={radius} style={{ fill: `var(--planet-${body}-${tone})` }} />
      ))}
    </svg>
  )
}
