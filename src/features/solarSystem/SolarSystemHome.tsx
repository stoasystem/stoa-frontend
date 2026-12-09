/*
 * The solar system home (card 136, boards Main and PhoneHome): `/` for a
 * student past the first landing. The sun is the whole sky's progress; each
 * subject the student takes is a planet, inner to outer as the real ones go,
 * its share lit drawn as a gold arc round it; a planet opens its own sky
 * (`/map/:subjectId`). "Continue" leads to the star the student was last on.
 */
import { useEffect, useLayoutEffect, useMemo, useRef, useState, type RefObject } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, useLocation, useSearchParams } from 'react-router-dom'
import { useAskUsagePeriod } from '@/features/ask/useAskUsagePeriod'
import { chapterPath } from '@/features/chapter/useChapter'
import { usePrefersReducedMotion } from '@/features/starmap/motion/usePrefersReducedMotion'
import { useStarMapSource } from '@/features/starmap/starMapSource'
import { DEFAULT_SUBJECT_ID, DEMO_STAR_COUNT, fixtureSizeFrom, useStarMap } from '@/features/starmap/useStarMap'
import { pathForTarget } from '@/features/starmap/view/layers'
import { PlanetGlyph } from '@/features/solarSystem/PlanetGlyph'
import { PHONE, SOLAR, placePhone, placeWide, type Placed } from '@/features/solarSystem/layout'
import { continueTarget, litShare, planetsOf, type ContinueTarget, type Planet } from '@/features/solarSystem/solarHome'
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
  const next = useMemo(() => continueTarget(map, planets, last), [map, planets, last])
  const lit = planets.reduce((sum, planet) => sum + planet.lit, 0)
  const total = planets.reduce((sum, planet) => sum + planet.total, 0)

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
  const reserve = (next && !beside ? SOLAR.reserve.above : SOLAR.reserve.beside) + lift
  const layout = phone ? placePhone(orbits, box.width, box.height, lift) : placeWide(orbits, box.width, box.height, elapsed, reserve)
  const scale = 'scale' in layout ? layout.scale : 1

  return (
    <section data-solar-home={phone ? 'phone' : 'wide'} aria-labelledby="solar-title">
      {/* Drawn unmeasured too: the heading must be there when focus arrives (#406). */}
      <div ref={box.ref} className="absolute inset-0">
        <Orbits phone={phone} sun={layout.sun} planets={layout.planets} orbits={orbits} scale={scale} />
        <SunTitle phone={phone} sun={layout.sun} lit={lit} total={total} />
        {planets.map((planet, index) => (
          <PlanetLink key={planet.subjectId} planet={planet} placed={layout.planets[index]} phone={phone} side={index % 2 === 0 ? 'left' : 'right'} last={next?.subjectId === planet.subjectId} centreY={layout.sun.y} />
        ))}
        {next && <ContinueCard next={next} planet={planets.find((planet) => planet.subjectId === next.subjectId)} phone={phone} beside={beside} lift={lift} />}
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
        {orbits.map((orbit) => {
          const rx = SOLAR.orbitRx[orbit] * scale
          const ry = rx * SOLAR.flat
          return (
            <g key={orbit}>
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

function SunTitle({ phone, sun, lit, total }: { phone: boolean; sun: { x: number; y: number; size: number }; lit: number; total: number }) {
  const { t } = useTranslation('starmap')
  // Wide: the title over the sun. Phone: at the top of the page, the sun under it.
  const place = phone
    ? { left: sun.x, top: 'var(--space-12)', transform: 'translateX(-50%)' }
    : { left: sun.x, top: sun.y - sun.size / 2, transform: 'translate(-50%, -100%)' }
  return (
    <>
      <div aria-hidden="true" className="solar-body" data-solar-sun style={{ transform: `translate(${sun.x - sun.size / 2}px, ${sun.y - sun.size / 2}px)`, zIndex: 2 }}>
        <Lit body="sun" size={sun.size} share={total > 0 ? lit / total : 0} />
      </div>
      <div className="absolute flex flex-col items-center text-center" style={{ ...place, zIndex: 2 }}>
        <h1 id="solar-title" className="solar-title">{t('solarSystem.title')}</h1>
        <p className="solar-caption" data-solar-total>{t('summary.lit', { lit, total })}</p>
      </div>
    </>
  )
}

function PlanetLink({ planet, placed, phone, side, last, centreY }: { planet: Planet; placed: Placed; phone: boolean; side: 'left' | 'right'; last: boolean; centreY: number }) {
  const { t } = useTranslation('starmap')
  const name = t(`solarSystem.planet.${planet.body}`)
  const label = t('solarSystem.planetLink', { subject: planet.name, lit: planet.lit, total: planet.total })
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
        className="solar-planet"
        style={{ flexDirection: beside, transform: offset, width: 'max-content' }}
      >
        <Lit body={planet.body} size={placed.size} share={litShare(planet)} />
        <span className={`flex flex-col gap-[var(--space-4)] ${phone ? (side === 'left' ? 'items-start' : 'items-end text-right') : 'items-center text-center'}`}>
          <h2 className="solar-name">{planet.name}</h2>
          <span className="solar-caption">
            {name} · {t('summary.lit', { lit: planet.lit, total: planet.total })}
          </span>
          {last && <span className="solar-last">{t('solarSystem.lastHere')}</span>}
        </span>
      </Link>
    </div>
  )
}

function ContinueCard({ next, planet, phone, beside, lift }: { next: ContinueTarget; planet: Planet | undefined; phone: boolean; beside: boolean; lift: number }) {
  const { t } = useTranslation('starmap')
  const { star } = next
  const { lessonCount, lessonsDone } = star.chapter
  const to = lessonCount > 0 ? chapterPath(star.unitId) : pathForTarget(next.subjectId, { layer: 'star', nebulaId: star.nebulaId, unitId: star.unitId })
  const started = lessonsDone > 0 || star.progress > 0 || star.state === 'in_progress'
  const place = phone
    ? { left: 'var(--space-12)', right: 'var(--space-12)', bottom: `calc(var(--page-bottom-inset, 0px) + var(--space-12) + ${lift}px)` }
    : beside
      ? { left: 'var(--space-24)', bottom: 'var(--space-20)', width: CARD_WIDTH }
      : { left: 'var(--space-24)', bottom: `calc(var(--page-bottom-inset, 0px) + var(--space-16) + ${lift}px)`, width: CARD_WIDE_ABOVE }
  const button = (
    <Link to={to} className={beside ? 'solar-primary mt-[var(--space-8)]' : 'solar-primary'} data-solar-continue-link aria-describedby="solar-continue-title">
      {started ? t('star.continue') : t('star.start')}
    </Link>
  )
  // Beside the dock: the button under the words. Above it: one row, the button at its end.
  return (
    <aside data-solar-continue aria-labelledby="solar-continue-title" className="solar-card" style={{ ...place, zIndex: 4 }}>
      {planet && <PlanetGlyph body={planet.body} size="var(--control-h-roomy)" className={beside ? 'shrink-0 self-start' : 'shrink-0'} />}
      <span className="flex min-w-0 flex-1 flex-col items-start gap-[var(--space-4)]">
        <span className="solar-card-kicker">{t('solarSystem.continueKicker')}</span>
        <h2 id="solar-continue-title" className="solar-card-title solar-clip">{star.name}</h2>
        <span className="solar-caption solar-clip">
          {planet?.name}
          {lessonCount > 0 && ` · ${t('star.lessons', { done: lessonsDone, total: lessonCount })}`}
        </span>
        {beside && button}
      </span>
      {!beside && button}
    </aside>
  )
}
