/*
 * The solar system home (card 136, boards Main and PhoneHome): `/` for a
 * student past the first landing. The sun is the progress of the subjects
 * taken and opens the collection on `/me`; each subject the switcher lists is
 * a planet, inner to outer as the real ones go, dimmed when not taken, its
 * share lit drawn as a gold arc round it; a planet opens its own sky
 * (`/map/:subjectId`). "Continue" leads to the star the student was last on.
 */
import { useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type RefObject } from 'react'
import { useTranslation } from 'react-i18next'
import { ChevronRight, Flame } from 'lucide-react'
import { Link, useLocation, useSearchParams } from 'react-router-dom'
import { useAskUsagePeriod } from '@/features/ask/useAskUsagePeriod'
import { chapterPath } from '@/features/chapter/useChapter'
import { usePrefersReducedMotion } from '@/features/starmap/motion/usePrefersReducedMotion'
import { useStarMapSource } from '@/features/starmap/starMapSource'
import { DEFAULT_SUBJECT_ID, DEMO_STAR_COUNT, fixtureSizeFrom, useStarMap } from '@/features/starmap/useStarMap'
import { subjectOfNebula } from '@/features/starmap/model/starMap'
import { pathForTarget } from '@/features/starmap/view/layers'
import { NOT_ENROLLED_DIM } from '@/features/starmap/view/sky'
import { PlanetGlyph } from '@/features/solarSystem/PlanetGlyph'
import type { ReviewReturnState } from '@/features/starmap/view/reviewReturn'
import { PHONE, SOLAR, placePhone, placeWide, slot, type Placed } from '@/features/solarSystem/layout'
import {
  CONSTELLATIONS_PATH,
  continueTarget,
  litShare,
  planetsOf,
  reviewDueBySubject,
  reviewTarget,
  takenOf,
  type ContinueTarget,
  type Planet,
} from '@/features/solarSystem/solarHome'
import { markLoginFirstScreenReady } from '@/lib/loginTiming'
import { useAuthStore } from '@/store/authStore'
import { useStarMapStore } from '@/store/starMapStore'
import '@/features/solarSystem/solarSystem.css'

/** Where the continue card stands beside the dock rather than above it. */
const CARD_BESIDE_FROM = 1360
const CARD_WIDTH = 336
const CARD_WIDE_ABOVE = 440

function useBoxSize() {
  const ref = useRef<HTMLDivElement>(null)
  const [size, setSize] = useState({ width: 0, height: 0 })
  useLayoutEffect(() => {
    const element = ref.current
    if (!element) return
    const measure = () => {
      const { width, height } = element.getBoundingClientRect()
      setSize((before) => (before.width === width && before.height === height ? before : { width, height }))
    }
    measure()
    if (typeof ResizeObserver === 'undefined') return
    const observer = new ResizeObserver(measure)
    observer.observe(element)
    return () => observer.disconnect()
  }, [])
  return { ref, ...size }
}

/** The height of an element that may come and go, kept up to date. */
function useHeight() {
  const [element, setElement] = useState<HTMLElement | null>(null)
  const [height, setHeight] = useState(0)
  useLayoutEffect(() => {
    if (!element) {
      setHeight(0)
      return
    }
    const measure = () => setHeight(element.getBoundingClientRect().height)
    measure()
    if (typeof ResizeObserver === 'undefined') return
    const observer = new ResizeObserver(measure)
    observer.observe(element)
    return () => observer.disconnect()
  }, [element])
  return { ref: setElement, height }
}

/**
 * The room the paused notice takes over Ask's dock (#615): the continue card
 * and the planets keep above it. Zero while asking is open.
 */
function useDockNotice(box: RefObject<HTMLDivElement | null>, paused: boolean) {
  const [room, setRoom] = useState(0)
  useLayoutEffect(() => {
    const notice = paused ? box.current?.closest('[data-ask-page]')?.querySelector<HTMLElement>('[data-ask-docked] [data-usage-period-paused]') : null
    if (!notice) {
      setRoom(0)
      return
    }
    const measure = () => setRoom(notice.getBoundingClientRect().height)
    measure()
    if (typeof ResizeObserver === 'undefined') return
    const observer = new ResizeObserver(measure)
    observer.observe(notice)
    return () => observer.disconnect()
  }, [box, paused])
  return room
}

/** Time for the planets' slow sway, advanced every few seconds; still with reduced motion or a hidden tab. */
function useDriftClock(active: boolean) {
  const [elapsed, setElapsed] = useState(0)
  useEffect(() => {
    if (!active) return
    const id = window.setInterval(() => {
      if (!document.hidden) setElapsed((before) => before + SOLAR.driftTick)
    }, SOLAR.driftTick)
    return () => window.clearInterval(id)
  }, [active])
  return elapsed
}

export function SolarSystemHome() {
  const [search] = useSearchParams()
  const location = useLocation()
  const map = useStarMap(DEFAULT_SUBJECT_ID, fixtureSizeFrom(search, DEMO_STAR_COUNT))
  const { arrive } = useStarMapSource()
  const ownerId = useAuthStore((state) => state.user?.id) ?? 'demo'
  const last = useStarMapStore((state) => state.lastSubjects[ownerId])
  const planets = useMemo(() => planetsOf(map.subjects), [map.subjects])
  // "Continue", the review link and the sun count the subjects taken, as the collection on /me does.
  const taken = useMemo(() => takenOf(planets), [planets])
  const next = useMemo(() => continueTarget(map, taken, last), [map, taken, last])
  const review = useMemo(() => reviewTarget(map, taken), [map, taken])
  const due = useMemo(() => reviewDueBySubject(map), [map])
  const lit = taken.reduce((sum, planet) => sum + planet.lit, 0)
  const total = taken.reduce((sum, planet) => sum + planet.total, 0)

  // Back here after practice, a sky gone stale is read again (#503).
  useEffect(() => arrive?.(), [arrive])
  // A student signing in lands here: this is their first screen (#45).
  const landedAt = useRef(location.pathname)
  useEffect(() => markLoginFirstScreenReady(landedAt.current), [])

  const box = useBoxSize()
  const phone = box.width > 0 && box.width < PHONE.below
  const still = usePrefersReducedMotion()
  const elapsed = useDriftClock(!still && !phone && box.width > 0)
  const orbits = planets.map((planet) => planet.orbit)
  const beside = !phone && box.width >= CARD_BESIDE_FROM
  const { paused } = useAskUsagePeriod()
  const notice = useDockNotice(box.ref, paused && box.width > 0)
  // Above the dock, the card stands over the paused notice too; beside it, the notice is clear of it.
  const lift = beside ? 0 : notice
  const card = Boolean(next || review)
  // A card taller than the one the room was set for (the review row, a caption on two lines): the planets keep clear of it.
  const cardBox = useHeight()
  const grown = card ? Math.min(SOLAR.card.growMax, Math.max(0, cardBox.height - (beside ? SOLAR.card.beside : SOLAR.card.above))) : 0
  const reserve = (card && !beside ? SOLAR.reserve.above : SOLAR.reserve.beside) + lift + grown
  const layout = phone ? placePhone(orbits, box.width, box.height, lift + grown) : placeWide(orbits, box.width, box.height, elapsed, reserve)
  const scale = 'scale' in layout ? layout.scale : 1
  const dense = 'dense' in layout && layout.dense
  const column = 'column' in layout && layout.column

  return (
    <section data-solar-home={phone ? 'phone' : 'wide'} aria-labelledby="solar-title">
      {/* Drawn unmeasured too: the heading must be there when focus arrives (#406). */}
      <div ref={box.ref} className="absolute inset-0">
        <Orbits phone={phone} sun={layout.sun} planets={layout.planets} orbits={orbits} scale={scale} />
        <SunTitle sun={layout.sun} lit={lit} total={total} streak={map.summary.streakDays} />
        {planets.map((planet, index) => (
          <PlanetLink
            key={planet.subjectId}
            planet={planet}
            placed={layout.planets[index]}
            phone={phone}
            side={column || index % 2 === 0 ? 'left' : 'right'}
            last={next?.subjectId === planet.subjectId}
            due={due.get(planet.subjectId) ?? 0}
            dense={dense}
            centreY={layout.sun.y}
          />
        ))}
        <div aria-hidden="true" className="solar-orbs" />
        {card && (
          <ContinueCard
            next={next}
            review={review}
            planet={next ? planets.find((planet) => planet.subjectId === next.subjectId) : undefined}
            sky={map}
            boxRef={cardBox.ref}
            phone={phone}
            beside={beside}
            lift={lift}
          />
        )}
      </div>
    </section>
  )
}

function Orbits({ phone, sun, planets, orbits, scale }: { phone: boolean; sun: Placed | { x: number; y: number; size: number }; planets: Placed[]; orbits: number[]; scale: number }) {
  if (phone) {
    return (
      <svg aria-hidden="true" className="pointer-events-none absolute inset-0 size-full">
        {planets.map((planet, index) => (
          <circle key={orbits[index]} className="solar-orbit-back" cx={sun.x} cy={sun.y} r={Math.hypot(planet.x - sun.x, planet.y - sun.y)} />
        ))}
      </svg>
    )
  }
  return (
    <svg aria-hidden="true" className="pointer-events-none absolute inset-0 size-full">
      <g transform={`translate(${sun.x} ${sun.y}) rotate(${SOLAR.tilt})`}>
        {[...new Set(orbits.map((orbit) => slot(orbit).rx))].map((radius) => {
          const rx = radius * scale
          const ry = rx * SOLAR.flat
          return (
            <g key={radius}>
              <path className="solar-orbit-back" d={`M ${-rx} 0 A ${rx} ${ry} 0 0 1 ${rx} 0`} />
              <path className="solar-orbit-front" d={`M ${-rx} 0 A ${rx} ${ry} 0 0 0 ${rx} 0`} />
            </g>
          )
        })}
      </g>
    </svg>
  )
}

/** A planet's glyph with its share lit as a gold arc round it. */
function Lit({ body, size, share }: { body: Planet['body'] | 'sun'; size: number; share: number }) {
  // Round the body, clear of the sun's rays.
  const r = body === 'sun' ? 62 : 48
  return (
    <span className="solar-planet-glyph" style={{ width: size, height: size }}>
      <PlanetGlyph body={body} size={`${size}px`} />
      <svg aria-hidden="true" viewBox="-72 -72 144 144" width={size} height={size} data-solar-ring={Math.round(share * 100)}>
        <circle className="solar-ring-track" r={r} />
        {share > 0 && <circle className="solar-ring-lit" r={r} pathLength={100} strokeDasharray={`${share * 100} 100`} transform="rotate(-90)" />}
      </svg>
    </span>
  )
}

function SunTitle({ sun, lit, total, streak }: { sun: { x: number; y: number; size: number }; lit: number; total: number; streak: number }) {
  const { t } = useTranslation('starmap')
  const title = t('solarSystem.title')
  const count = t('summary.lit', { lit, total })
  // One link, its foot at the sun's foot: the title over the sun; on a phone that is the top of the page.
  return (
    <Link
      to={CONSTELLATIONS_PATH}
      aria-label={`${title}, ${count}`}
      aria-describedby={streak > 0 ? 'solar-streak' : undefined}
      data-solar-sun-link
      className="solar-sun-link"
      style={{ left: sun.x, top: sun.y + sun.size / 2 }}
    >
      <span className="flex flex-col items-center text-center">
        <h1 id="solar-title" className="solar-title solar-label">{title}</h1>
        <span className="solar-tags">
          <span className="solar-caption solar-label" data-solar-total>{count}</span>
          {streak > 0 && (
            <span id="solar-streak" className="solar-streak" data-solar-streak={streak}>
              <Flame aria-hidden="true" className="solar-streak-icon" />
              {t('summary.streak', { count: streak })}
            </span>
          )}
        </span>
      </span>
      <span data-solar-sun>
        <Lit body="sun" size={sun.size} share={total > 0 ? lit / total : 0} />
      </span>
    </Link>
  )
}

function PlanetLink({
  planet,
  placed,
  phone,
  side,
  last,
  due,
  dense,
  centreY,
}: {
  planet: Planet
  placed: Placed
  phone: boolean
  side: 'left' | 'right'
  last: boolean
  due: number
  dense: boolean
  centreY: number
}) {
  const { t } = useTranslation('starmap')
  const name = t(`solarSystem.planet.${planet.body}`)
  const lit = t('solarSystem.planetLink', { subject: planet.name, lit: planet.lit, total: planet.total })
  const parts = [lit, planet.taken ? null : t('solarSystem.notTaken'), due > 0 ? t('marker.reviewDue', { count: due }) : null]
  const label = parts.filter(Boolean).join('. ')
  const lastTag = last ? <span className="solar-last">{t('solarSystem.lastHere')}</span> : null
  const dueTag =
    due > 0 ? (
      <span className="solar-due" data-solar-due={due}>
        <span aria-hidden="true" className="solar-due-dot" />
        {t('solarSystem.dueShort', { count: due })}
      </span>
    ) : null
  const beside = phone ? (side === 'left' ? 'row' : 'row-reverse') : 'column'
  // Wide: the glyph's centre on the orbit, the name under it. Phone: the glyph's centre on its arc, the name beside it.
  const offset = phone
    ? side === 'left'
      ? `translate(${-placed.size / 2}px, -50%)`
      : `translate(calc(-100% + ${placed.size / 2}px), -50%)`
    : `translate(-50%, ${-placed.size / 2}px)`
  return (
    <div className="solar-body" style={{ transform: `translate(${placed.x}px, ${placed.y}px)`, zIndex: placed.y >= centreY ? 3 : 1 }}>
      <Link
        to={pathForTarget(planet.subjectId, { layer: 'map' })}
        aria-label={label}
        data-solar-planet={planet.subjectId}
        data-planet-body={planet.body}
        data-solar-taken={planet.taken}
        className="solar-planet"
        style={{ flexDirection: beside, transform: offset, width: 'max-content', ...(planet.taken ? null : ({ '--solar-dim': NOT_ENROLLED_DIM } as CSSProperties)) }}
      >
        <Lit body={planet.body} size={placed.size} share={litShare(planet)} />
        {/* A --sky outline round the letters, so an orbit passing behind stops at the strokes. */}
        <span data-solar-dense={dense || undefined} className={`solar-label flex flex-col ${phone ? (side === 'left' ? 'items-start' : 'items-end text-right') : 'items-center text-center'}`}>
          {dense ? (
            <span className="solar-name-row">
              <h2 className="solar-name">{planet.name}</h2>
              {lastTag}
            </span>
          ) : (
            <h2 className="solar-name">{planet.name}</h2>
          )}
          <span className="solar-caption">
            {name} · {t('summary.lit', { lit: planet.lit, total: planet.total })}
            {/* Tight between planets: the count goes at the end of this line. */}
            {dense && dueTag}
          </span>
          {!dense && lastTag}
          {!dense && dueTag}
        </span>
      </Link>
    </div>
  )
}

type Sky = Parameters<typeof subjectOfNebula>[0]

function ContinueCard({
  next,
  review,
  planet,
  sky,
  boxRef,
  phone,
  beside,
  lift,
}: {
  next: ContinueTarget | null
  review: ContinueTarget | null
  planet: Planet | undefined
  sky: Sky
  boxRef: (element: HTMLElement | null) => void
  phone: boolean
  beside: boolean
  lift: number
}) {
  const { t } = useTranslation('starmap')
  const place = phone
    ? { left: 'var(--space-12)', right: 'var(--space-12)', bottom: `calc(var(--page-bottom-inset, 0px) + var(--space-12) + ${lift}px)` }
    : beside
      ? { left: 'var(--space-24)', bottom: 'var(--space-20)', width: CARD_WIDTH }
      : { left: 'var(--space-24)', bottom: `calc(var(--page-bottom-inset, 0px) + var(--space-16) + ${lift}px)`, width: CARD_WIDE_ABOVE }
  const reviewLink = review && <ReviewLink review={review} sky={sky} />
  if (!next) {
    return (
      <aside ref={boxRef} data-solar-continue className="solar-card" style={{ ...place, zIndex: 4 }}>
        {reviewLink}
      </aside>
    )
  }
  const { star } = next
  const { lessonCount, lessonsDone } = star.chapter
  const to = lessonCount > 0 ? chapterPath(star.unitId) : pathForTarget(next.subjectId, { layer: 'star', nebulaId: star.nebulaId, unitId: star.unitId })
  const started = lessonsDone > 0 || star.progress > 0 || star.state === 'in_progress'
  const button = (
    <Link to={to} className={beside ? 'solar-primary mt-[var(--space-8)]' : 'solar-primary'} data-solar-continue-link aria-describedby="solar-continue-title">
      {started ? t('star.continue') : t('star.start')}
    </Link>
  )
  // Beside the dock: the button under the words. Above it: one row, the button at its end. The review link under both.
  return (
    <aside ref={boxRef} data-solar-continue aria-labelledby="solar-continue-title" className="solar-card" style={{ ...place, zIndex: 4 }}>
      <div className="solar-card-row">
        {planet && <PlanetGlyph body={planet.body} size="var(--control-h-roomy)" className={beside ? 'shrink-0 self-start' : 'shrink-0'} />}
        <span className="flex min-w-0 flex-1 flex-col items-start gap-[var(--space-4)]">
          <span className="solar-card-kicker">{t('solarSystem.continueKicker')}</span>
          <h2 id="solar-continue-title" className="solar-card-title solar-clip">{star.name}</h2>
          <span className="solar-caption solar-wrap">
            {planet?.name}
            {lessonCount > 0 && ` · ${t('star.lessons', { done: lessonsDone, total: lessonCount })}`}
          </span>
          {beside && button}
        </span>
        {!beside && button}
      </div>
      {reviewLink}
    </aside>
  )
}

/** The secondary way in: the review of the star with the most cards due. */
function ReviewLink({ review, sky }: { review: ContinueTarget; sky: Sky }) {
  const { t } = useTranslation('starmap')
  const { star } = review
  // The review's way back is to this star, as from the star's card (#411).
  const reviewFrom: ReviewReturnState = { star: pathForTarget(subjectOfNebula(sky, star.nebulaId), { layer: 'star', nebulaId: star.nebulaId, unitId: star.unitId }) }
  return (
    <Link to={`/review/${encodeURIComponent(star.unitId)}`} state={reviewFrom} className="solar-review" data-solar-review={star.reviewDue}>
      <span aria-hidden="true" className="solar-due-dot" />
      <span className="solar-review-words">
        {t('solarSystem.reviewDue', { count: star.reviewDue })}
        <span className="solar-review-star"> · {star.name}</span>
      </span>
      <ChevronRight aria-hidden="true" className="solar-review-chevron" />
    </Link>
  )
}
