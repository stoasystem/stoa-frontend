/*
 * The home in the primary tier (ADR 0009, #903): the same solar system with
 * less on it. The student's subjects as large planets, each with its progress
 * ring and its name and no counts; in place of the cards, Murmi says the one
 * thing that comes next, with one button there. What comes next is
 * "Continue learning"'s own answer (`continueTarget`), not a second one.
 *
 * Murmi also says what the full tier has bubbles for: what the galaxy is, to a
 * newcomer, and that it shines brighter after the first star lit -- one Murmi
 * at a time. With nothing next, it points at the cards due, else at the
 * collection. The collection also stays behind the sun, as in the full tier.
 */
import { useMemo, useRef, useState, type CSSProperties } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router-dom'
import { MurmiSays, type MurmiSaysAction } from '@/components/brand/MurmiSays'
import { useAskUsagePeriod } from '@/features/ask/useAskUsagePeriod'
import { continueWay, reviewWay } from '@/features/solarSystem/continueWay'
import { HomeCards } from '@/features/solarSystem/HomeFirstRun'
import { useBoxSize, useDockNotice } from '@/features/solarSystem/homeBox'
import { HomeSearch, Lit } from '@/features/solarSystem/homeParts'
import { juniorMinHeight, placeJunior, type JuniorPlaced } from '@/features/solarSystem/juniorLayout'
import { juniorPlanets } from '@/features/solarSystem/juniorPlanets'
import { PlanetGlyph } from '@/features/solarSystem/PlanetGlyph'
import { CONSTELLATIONS_PATH, continueTarget, homeStartOf, litShare, planetsOf, reviewTarget, startSubjectOf, takenOf, type Planet } from '@/features/solarSystem/solarHome'
import type { HomeFirstRun } from '@/features/solarSystem/useHomeFirstRun'
import { schoolYearOf } from '@/features/starmap/fold/schoolYear'
import { shortNameOf, type StarMap } from '@/features/starmap/model/starMap'
import { usePrefersReducedMotion } from '@/features/starmap/motion/usePrefersReducedMotion'
import { isNewcomer } from '@/features/starmap/onboarding/firstLanding'
import { useStarMapSource } from '@/features/starmap/starMapSource'
import { pathForTarget, type CarouselWish } from '@/features/starmap/view/layers'
import { NOT_ENROLLED_DIM } from '@/features/starmap/view/sky'
import { useStudentProfileQuery } from '@/hooks/student/useStudentProfileQuery'
import { useMotionPaused } from '@/lib/attention'
import { useAuthStore } from '@/store/authStore'
import { useStarMapStore } from '@/store/starMapStore'
import '@/features/solarSystem/solarSystem.css'

/** The planet's glyph box for a progress ring this wide: the ring runs at 48 of the box's 144, 6 thick. */
const GLYPH_OF_RING = 144 / 102

/** "Hi Lena!": the first word of the name on the account. */
function useHello(): string {
  const { t } = useTranslation('starmap')
  const name = useAuthStore((state) => state.user?.name)?.trim().split(/\s+/)[0]
  return name ? t('solarSystem.junior.hello', { name }) : t('solarSystem.junior.helloNoName')
}

export function JuniorHome({ map, run, ownerId }: { map: StarMap; run: HomeFirstRun; ownerId: string }) {
  const { t } = useTranslation('starmap')
  const hello = useHello()
  const last = useStarMapStore((state) => state.lastSubjects[ownerId])
  const student = useAuthStore((state) => state.user?.role === 'student')
  const year = schoolYearOf(useStudentProfileQuery({ enabled: student }).data?.grade)
  const planets = useMemo(() => juniorPlanets(planetsOf(map.subjects), map, year), [map, year])
  const taken = useMemo(() => takenOf(planets), [planets])
  const named = run.aboutYou.subjects
  const startSubject = useMemo(() => startSubjectOf(map, planets, named), [map, planets, named])
  const newcomer = isNewcomer(map)
  const next = useMemo(() => continueTarget(map, taken, last ?? (newcomer ? (startSubject ?? undefined) : undefined)), [map, taken, last, newcomer, startSubject])
  const review = useMemo(() => reviewTarget(map, taken), [map, taken])

  const section = useRef<HTMLElement>(null)
  const page = useRef<HTMLDivElement>(null)
  const sky = useBoxSize()
  const still = usePrefersReducedMotion()
  const paused = useMotionPaused(page)
  const { paused: askPaused } = useAskUsagePeriod()
  const notice = useDockNotice(page, askPaused && sky.width > 0)
  const layout = placeJunior(planets.map((planet) => planet.body), sky.width, sky.height)

  // The line after the first star lit stays while the home is up: Murmi's words do not change under the child's eyes.
  const [brighter, setBrighter] = useState(run.brighter)
  if (run.brighter && !brighter) setBrighter(true)
  const onChoose = run.revealing ? run.finishReveal : undefined

  const says = ((): { mood: 'waving' | 'pointing'; title: string; line: string; action: MurmiSaysAction } => {
    const way = next && continueWay(next)
    const go = way && { label: t(way.started ? 'solarSystem.junior.goOn' : 'solarSystem.junior.start'), to: way.to, onClick: onChoose }
    if (run.revealing) {
      const subject = planets.find((planet) => planet.subjectId === (next?.subjectId ?? startSubject))?.name
      return {
        mood: 'pointing',
        title: t('solarSystem.reveal.title'),
        line: subject ? t('solarSystem.junior.reveal', { subject }) : t('solarSystem.junior.pick'),
        action: go ?? { label: t('clusterGuide.gotIt'), onClick: run.finishReveal },
      }
    }
    const title = brighter ? t('solarSystem.junior.brighter') : hello
    if (next && go) {
      return { mood: 'waving', title, line: t(way.started ? 'solarSystem.junior.underWay' : 'solarSystem.junior.nextUp', { star: shortNameOf(next.star) }), action: go }
    }
    if (review) {
      const { to, state } = reviewWay(review, map)
      return { mood: 'waving', title, line: t('solarSystem.junior.again', { star: shortNameOf(review.star) }), action: { label: t('solarSystem.junior.repeat'), to, state } }
    }
    return { mood: 'waving', title, line: t('solarSystem.junior.look'), action: { label: t('solarSystem.junior.album'), to: CONSTELLATIONS_PATH } }
  })()

  return (
    <section
      ref={section}
      data-solar-home="junior"
      data-junior-home={layout.phone ? 'phone' : 'wide'}
      data-solar-first-run={run.stage ?? undefined}
      data-attn-paused={paused || undefined}
      aria-label={t('solarSystem.title')}
    >
      <div ref={page} data-solar-box className="absolute inset-0 overflow-y-auto overscroll-contain">
        {/* Rings that go out past a planet at the edge are cut at the screen's side: never a page to push sideways (#983). */}
        <div className="flex min-h-full flex-col overflow-x-clip" style={{ paddingBottom: `calc(var(--page-bottom-inset, 0px) + var(--space-12) + ${notice}px)` }}>
          {/* First to be read and reached with Tab, drawn last: what comes next, then the planets above it. */}
          <div data-junior-says className="relative z-4 order-last mx-auto w-full max-w-[640px] px-3">
            <MurmiSays {...says} titleAs="h1" />
          </div>
          <div ref={sky.ref} className="relative flex-1" style={{ minHeight: juniorMinHeight(planets.length, sky.width) }}>
            {sky.width > 0 && (
              <svg aria-hidden="true" className="pointer-events-none absolute inset-0 size-full">
                {layout.orbits.map((orbit) => (
                  <ellipse key={`${orbit.rx} ${orbit.ry}`} className="solar-orbit-front" cx={layout.sun.x} cy={layout.sun.y} rx={orbit.rx} ry={orbit.ry} />
                ))}
              </svg>
            )}
            <Link
              to={CONSTELLATIONS_PATH}
              aria-label={t('collection137.title')}
              title={t('collection137.title')}
              data-solar-sun-link
              className="solar-sun-link junior-sun"
              style={{ left: layout.sun.x, top: layout.sun.y }}
            >
              <PlanetGlyph body="sun" size={`${layout.sun.size}px`} />
            </Link>
            {planets.map((planet, index) => (
              <JuniorPlanet
                key={planet.subjectId}
                planet={planet}
                placed={layout.planets[index]}
                room={sky.width}
                still={still}
                beacon={run.revealing && startSubject === planet.subjectId}
                carouselTo={homeStartOf(map, planet.subjectId)?.regionId}
                onChoose={onChoose}
              />
            ))}
          </div>
        </div>
        <HomeSearch map={map} subjectId={next?.subjectId ?? taken[0]?.subjectId ?? map.subject.subjectId} width={sky.width} getContainer={() => section.current} />
      </div>
      <HomeCards run={run} galaxies={map.subjects} />
    </section>
  )
}

function JuniorPlanet({
  planet,
  placed,
  room,
  still,
  beacon,
  carouselTo,
  onChoose,
}: {
  planet: Planet
  placed: JuniorPlaced
  /** The home's width: the name stays inside it. */
  room: number
  still: boolean
  /** The planet a newcomer is pointed to. */
  beacon: boolean
  /** A subject not begun: the constellation its first star is in, for the subject's map to open on. */
  carouselTo: string | undefined
  onChoose?: () => void
}) {
  const { t } = useTranslation('starmap')
  const label = [t('solarSystem.planetLink', { subject: planet.name, lit: planet.lit, total: planet.total }), planet.taken ? null : t('solarSystem.notTaken')]
  const wish: CarouselWish | undefined = carouselTo ? { carouselTo } : undefined
  const { x, y, ring } = placed
  return (
    <div className="solar-body" style={{ transform: `translate(${x}px, ${y}px)`, zIndex: 3 }}>
      <Link
        to={pathForTarget(planet.subjectId, { layer: 'map' })}
        state={wish}
        aria-label={label.filter(Boolean).join('. ')}
        data-solar-planet={planet.subjectId}
        data-planet-body={planet.body}
        data-solar-taken={planet.taken}
        data-solar-recommended={beacon || undefined}
        onClick={onChoose}
        className="solar-planet junior-planet"
        style={{
          transform: `translate(-50%, ${-ring / 2}px)`,
          width: 'max-content',
          maxWidth: room > 0 ? 2 * Math.min(x, room - x) - 8 : undefined,
          ...(planet.taken ? null : ({ '--solar-dim': NOT_ENROLLED_DIM } as CSSProperties)),
        }}
      >
        {/* The glyph's box is wider than its ring: centred on it, taking the ring's room only. */}
        <span className="relative block shrink-0" style={{ width: ring, height: ring }}>
          <span className="absolute" style={{ inset: (ring * (1 - GLYPH_OF_RING)) / 2 }}>
            <Lit body={planet.body} size={ring * GLYPH_OF_RING} share={litShare(planet)} still={still} beacon={beacon} />
          </span>
        </span>
        <span className="solar-label text-center">
          <h2 className="solar-name">{planet.name}</h2>
        </span>
      </Link>
    </div>
  )
}

/** The primary tier's home without a sky: it could not be read, or came back with nothing in it. */
export function JuniorNoSky() {
  const { t } = useTranslation('starmap')
  const { status, retry } = useStarMapSource()
  const failed = status === 'error'
  return (
    <section
      data-junior-no-sky={failed ? 'failed' : 'empty'}
      role={failed ? 'alert' : undefined}
      className="flex h-full w-full items-center justify-center overflow-y-auto"
      style={{ paddingBottom: 'var(--page-bottom-inset, 0px)' }}
    >
      <div className="w-full max-w-[640px] px-3">
        <MurmiSays
          mood="waving"
          titleAs="h1"
          title={t(failed ? 'solarSystem.junior.failed.title' : 'solarSystem.junior.empty.title')}
          line={t(failed ? 'solarSystem.junior.failed.line' : 'solarSystem.junior.empty.line')}
          action={{ label: t('solarSystem.junior.retry'), onClick: retry ?? (() => window.location.reload()) }}
        />
      </div>
    </section>
  )
}
