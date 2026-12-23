/*
 * The solar system home (card 136, boards Main and PhoneHome): `/` for a
 * student past the first landing. The sun is the progress of the subjects
 * taken and opens the collection on `/me`; each subject the switcher lists is
 * a planet, inner to outer as the real ones go, dimmed when not taken, its
 * share lit drawn as a gold arc round it; a planet opens its own sky
 * (`/map/:subjectId`). "Continue" leads to the star the student was last on.
 */
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode, type RefObject } from 'react'
import { createPortal } from 'react-dom'
import { useTranslation } from 'react-i18next'
import { ChevronRight, Flame } from 'lucide-react'
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router-dom'
import { useAskUsagePeriod } from '@/features/ask/useAskUsagePeriod'
import { chapterPath } from '@/features/chapter/useChapter'
import { usePrefersReducedMotion } from '@/features/starmap/motion/usePrefersReducedMotion'
import { useStarMapSource } from '@/features/starmap/starMapSource'
import { DEFAULT_SUBJECT_ID, DEMO_STAR_COUNT, fixtureSizeFrom, useStarMap } from '@/features/starmap/useStarMap'
import { subjectOfNebula } from '@/features/starmap/model/starMap'
import { isWide, pathForTarget, type CarouselWish } from '@/features/starmap/view/layers'
import { useTopBarSlot } from '@/layouts/topBarSlot'
import { NOT_ENROLLED_DIM } from '@/features/starmap/view/sky'
import { PlanetGlyph } from '@/features/solarSystem/PlanetGlyph'
import { Fraction } from '@/components/common/Numerals'
import { TOUCH_REACH } from '@/components/base/Button'
import { M3_COMMON_BUTTON } from '@/components/base/sizes'
import type { ReviewReturnState } from '@/features/starmap/view/reviewReturn'
import { PHONE, SOLAR, keepInside, placePhone, placeWide, slot, swayEnds, type Placed } from '@/features/solarSystem/layout'
import { ConstellationSearch, FIND_BUTTON } from '@/features/starmap/components/ConstellationSearch'
import { jumpRoute, type JumpTarget } from '@/features/starmap/search/searchIndex'
import {
  CONSTELLATIONS_PATH,
  continueTarget,
  homeStartOf,
  litShare,
  planetsOf,
  reviewDueBySubject,
  reviewTarget,
  startSubjectOf,
  takenOf,
  type ContinueTarget,
  type HomeStart,
  type Planet,
} from '@/features/solarSystem/solarHome'
import { BrighterLine, GalaxyRevealBubble, HomeCards } from '@/features/solarSystem/HomeFirstRun'
import { useHomeFirstRun } from '@/features/solarSystem/useHomeFirstRun'
import { isNewcomer } from '@/features/starmap/onboarding/firstLanding'
import { swayPeriod, useMotionPaused, useOnceInSession } from '@/lib/attention'
import { collectionOf } from '@/features/collection/collection'
import { HomeCollectionCard } from '@/features/collection/HomeCollectionCard'
import { useNewlyCollected } from '@/features/collection/useNewlyCollected'
import { markLoginFirstScreenReady } from '@/lib/loginTiming'
import { useAuthStore } from '@/store/authStore'
import { useStarMapStore } from '@/store/starMapStore'
import '@/features/solarSystem/solarSystem.css'

/** Where the continue card stands beside the dock rather than above it. */
const CARD_BESIDE_FROM = 1360
const CARD_WIDTH = 336
const CARD_WIDE_ABOVE = 440
/** 卡 137：收藏卡在右下，宽的时候与继续卡对称；放不下这么宽就不放，比这宽才写徽章下的星座名。 */
const ALBUM = { wide: 420, min: 300, named: 400 }
/** 「继续」按钮：与星图上的按钮同一 M3 常用按钮，40 高、14/500、两侧 24；触屏点击区伸到 44。 */
const PRIMARY_SIZE: CSSProperties = {
  height: M3_COMMON_BUTTON.height,
  paddingLeft: M3_COMMON_BUTTON.filledPaddingX,
  paddingRight: M3_COMMON_BUTTON.filledPaddingX,
  fontSize: M3_COMMON_BUTTON.fontSize,
  lineHeight: `${M3_COMMON_BUTTON.lineHeight}px`,
  fontWeight: M3_COMMON_BUTTON.fontWeight,
  ['--touch-reach' as string]: `${(44 - M3_COMMON_BUTTON.height) / 2}px`,
}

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

/** 卡 137：首页到期复习点闪三下，同一会话只闪一次。 */
const REVIEW_BLINK_KEY = 'home-review-due'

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
  // A new student's first steps (the cards, the galaxy shown, and after the first star lit).
  const run = useHomeFirstRun(map, ownerId)
  const named = run.aboutYou.subjects
  const startSubject = useMemo(() => startSubjectOf(map, planets, named), [map, planets, named])
  // A newcomer has no subject last opened: "Continue learning" starts where the galaxy points to.
  const newcomer = isNewcomer(map)
  const next = useMemo(() => continueTarget(map, taken, last ?? (newcomer ? (startSubject ?? undefined) : undefined)), [map, taken, last, newcomer, startSubject])
  const review = useMemo(() => reviewTarget(map, taken), [map, taken])
  const due = useMemo(() => reviewDueBySubject(map), [map])
  const starts = useMemo(() => new Map(planets.map((planet) => [planet.subjectId, homeStartOf(map, planet.subjectId)])), [map, planets])
  const collection = useMemo(() => collectionOf(map, map.subjects), [map])
  const collectedIds = useMemo(() => collection.regions.filter((r) => r.state === 'done').map((r) => r.region.regionId), [collection])
  const fresh = useNewlyCollected('home', ownerId, collection.total > 0 ? collectedIds : null)
  const blink = useOnceInSession(REVIEW_BLINK_KEY, due.size > 0)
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
  const paused = useMotionPaused(box.ref)
  const [hot, setHot] = useState<number | null>(null)
  const orbits = planets.map((planet) => planet.orbit)
  const beside = !phone && box.width >= CARD_BESIDE_FROM
  const { paused: askPaused } = useAskUsagePeriod()
  const notice = useDockNotice(box.ref, askPaused && box.width > 0)
  // Above the dock, the card stands over the paused notice too; beside it, the notice is clear of it.
  const lift = beside ? 0 : notice
  const card = Boolean(next || review)
  // A card taller than the one the room was set for (the review row, a caption on two lines): the planets keep clear of it.
  const cardBox = useHeight()
  const albumBox = useHeight()
  const gutter = SOLAR_GUTTER
  // 收藏卡：宽屏在右下，与继续卡对称；右边放不下时（平板竖屏一档）叠在继续卡下面。手机上不放（卡 139 补）：
  // 行星一列需要那块地方；收藏册仍从标题「我的星空」和「我」页进得去。
  const sideRoom = box.width - CARD_WIDE_ABOVE - 3 * gutter
  const stacked = !phone && !beside && sideRoom < ALBUM.min
  const albumWidth = beside ? CARD_WIDTH : stacked ? Math.min(CARD_WIDE_ABOVE, box.width - 2 * gutter) : Math.min(ALBUM.wide, sideRoom)
  const album = !phone && collection.total > 0 && box.width > 0 && albumWidth >= ALBUM.min
  const albumRoom = stacked && album && albumBox.height > 0 ? albumBox.height + gutter / 2 : 0
  // Side by side on a wide screen: the continue card and the collection share one row.
  const paired = !phone && !stacked && (card || album)
  const tallest = Math.max(card ? cardBox.height : 0, album && !phone && !stacked ? albumBox.height : 0)
  const grown = card || (album && !phone && !stacked) ? Math.min(SOLAR.card.growMax, Math.max(0, tallest - (beside ? SOLAR.card.beside : SOLAR.card.above))) : 0
  const reserve = ((card || album) && !beside ? SOLAR.reserve.above : SOLAR.reserve.beside) + lift + grown + (stacked && card ? albumRoom : 0)
  // 卡 139：手机上量每颗行星名字块的高度，一列放不下就往下排、页面滚动。
  const [rows, setRows] = useState<number[]>([])
  const onRow = useCallback((index: number, height: number) => {
    setRows((before) => {
      if (before[index] === height) return before
      const after = [...before]
      after[index] = height
      return after
    })
  }, [])
  const sectionRef = useRef<HTMLElement>(null)
  const layout = phone ? placePhone(orbits, box.width, box.height, lift + grown, rows) : placeWide(orbits, box.width, box.height, reserve)
  const scale = 'scale' in layout ? layout.scale : 1
  const dense = 'dense' in layout && layout.dense
  const column = 'column' in layout && layout.column
  // While the galaxy is shown to a newcomer, the start beacon is the one call on it: no "last time here";
  // nor for a newcomer who has opened no subject yet, as there was no last time.
  const lastSubject = run.revealing || (newcomer && !last) ? null : (next?.subjectId ?? null)
  const lastOrbit = planets.find((planet) => planet.subjectId === lastSubject)?.orbit ?? null
  const finishReveal = run.revealing ? run.finishReveal : undefined

  return (
    <section ref={sectionRef} data-solar-home={phone ? 'phone' : 'wide'} data-solar-first-run={run.stage ?? undefined} data-attn-paused={paused || undefined} aria-labelledby="solar-title">
      {/* Drawn unmeasured too: the heading must be there when focus arrives (#406). */}
      <div ref={box.ref} data-solar-box className={phone ? 'absolute inset-0 overflow-y-auto overscroll-contain' : 'absolute inset-0'} data-solar-scroll={phone || undefined}>
        <div className="relative w-full" style={{ height: 'height' in layout ? layout.height : '100%' }}>
          <Orbits phone={phone} sun={layout.sun} planets={layout.planets} orbits={orbits} scale={scale} hot={hot} last={lastOrbit} />
          <SunTitle sun={layout.sun} lit={lit} total={total} streak={map.summary.streakDays} grow={run.brighter} />
          {planets.map((planet, index) => (
            <PlanetLink
              key={planet.subjectId}
              planet={planet}
              placed={layout.planets[index]}
              phone={phone}
              side={column || index % 2 === 0 ? 'left' : 'right'}
              last={lastSubject === planet.subjectId}
              beacon={run.revealing && startSubject === planet.subjectId}
              onChoose={finishReveal}
              due={due.get(planet.subjectId) ?? 0}
              dense={dense}
              centreY={layout.sun.y}
              sway={phone || still ? null : swayEnds(planet.orbit, scale)}
              still={still}
              blink={blink}
              start={starts.get(planet.subjectId) ?? null}
              room={box.width}
              onHot={setHot}
              onRow={(height) => onRow(index, height)}
            />
          ))}
          <div aria-hidden="true" className="solar-orbs" />
          <HomeSearch map={map} subjectId={next?.subjectId ?? taken[0]?.subjectId ?? map.subject.subjectId} width={box.width} getContainer={() => sectionRef.current} />
          {(() => {
            const continueCard = card && (
              <ContinueCard
                next={next}
                review={review}
                planet={next ? planets.find((planet) => planet.subjectId === next.subjectId) : undefined}
                sky={map}
                boxRef={cardBox.ref}
                blink={blink}
                phone={phone}
                beside={beside}
                lift={lift + (stacked ? albumRoom : 0)}
                inRow={paired}
                onChoose={finishReveal}
                brighter={run.brighter ? run.dismissBrighter : undefined}
              />
            )
            const albumCard = album && (
              <HomeCollectionCard
                collection={collection}
                sky={map}
                fresh={fresh}
                compact={albumWidth < ALBUM.named}
                boxRef={albumBox.ref}
                style={paired ? { width: albumWidth, marginLeft: 'auto' } : { position: 'absolute', zIndex: 4, ...albumPlace(beside, lift, albumWidth, stacked) }}
              />
            )
            // Side by side, the two cards are one row: the same top and foot, as tall as the taller.
            return paired ? (
              <div data-solar-cards className="solar-cards" style={{ bottom: beside ? 'var(--space-20)' : `calc(var(--page-bottom-inset, 0px) + var(--space-16) + ${lift}px)` }}>
                {continueCard}
                {albumCard}
              </div>
            ) : (
              <>
                {continueCard}
                {albumCard}
              </>
            )
          })()}
        </div>
      </div>
      <HomeCards run={run} galaxies={map.subjects} />
      {run.revealing && <GalaxyRevealBubble onDismiss={run.finishReveal} />}
    </section>
  )
}

/** 卡 137：卡片离屏幕边的距离，即 --space-24。 */
const SOLAR_GUTTER = 24

function albumPlace(beside: boolean, lift: number, width: number, stacked: boolean) {
  if (stacked) return { left: 'var(--space-24)', bottom: `calc(var(--page-bottom-inset, 0px) + var(--space-16) + ${lift}px)`, width }
  if (beside) return { right: 'var(--space-24)', bottom: 'var(--space-20)', width }
  return { right: 'var(--space-24)', bottom: `calc(var(--page-bottom-inset, 0px) + var(--space-16) + ${lift}px)`, width }
}

/** 卡 137：「上次学到」那颗行星所在轨道描金的一段，行星两侧各这么多度。 */
const LAST_ARC_DEG = { wide: 22, phone: 12 }

function Orbits({
  phone,
  sun,
  planets,
  orbits,
  scale,
  hot,
  last,
}: {
  phone: boolean
  sun: Placed | { x: number; y: number; size: number }
  planets: Placed[]
  orbits: number[]
  scale: number
  hot: number | null
  last: number | null
}) {
  if (phone) {
    return (
      <svg aria-hidden="true" className="pointer-events-none absolute inset-0 size-full">
        {planets.map((planet, index) => {
          const r = Math.hypot(planet.x - sun.x, planet.y - sun.y)
          const at = Math.atan2(planet.y - sun.y, planet.x - sun.x)
          const half = (LAST_ARC_DEG.phone * Math.PI) / 180
          const point = (a: number) => `${sun.x + r * Math.cos(a)} ${sun.y + r * Math.sin(a)}`
          return (
            <g key={orbits[index]}>
              <circle className="solar-orbit-back" data-solar-orbit-hot={hot === orbits[index] || undefined} cx={sun.x} cy={sun.y} r={r} />
              {last === orbits[index] && <path className="solar-orbit-last" data-solar-orbit-last d={`M ${point(at - half)} A ${r} ${r} 0 0 1 ${point(at + half)}`} />}
            </g>
          )
        })}
      </svg>
    )
  }
  const lastAngle = last === null ? null : slot(last).angle
  return (
    <svg aria-hidden="true" className="pointer-events-none absolute inset-0 size-full">
      <g transform={`translate(${sun.x} ${sun.y}) rotate(${SOLAR.tilt})`}>
        {[...new Set(orbits.map((orbit) => slot(orbit).rx))].map((radius) => {
          const rx = radius * scale
          const ry = rx * SOLAR.flat
          const lit = (orbit: number | null) => orbit !== null && slot(orbit).rx === radius
          const point = (deg: number) => `${rx * Math.cos((deg * Math.PI) / 180)} ${ry * Math.sin((deg * Math.PI) / 180)}`
          return (
            <g key={radius} data-solar-orbit-hot={lit(hot) || undefined}>
              <path className="solar-orbit-back" d={`M ${-rx} 0 A ${rx} ${ry} 0 0 1 ${rx} 0`} />
              <path className="solar-orbit-front" d={`M ${-rx} 0 A ${rx} ${ry} 0 0 0 ${rx} 0`} />
              {lit(last) && lastAngle !== null && (
                <path
                  className="solar-orbit-last"
                  data-solar-orbit-last
                  d={`M ${point(lastAngle - LAST_ARC_DEG.wide)} A ${rx} ${ry} 0 0 1 ${point(lastAngle + LAST_ARC_DEG.wide)}`}
                />
              )}
            </g>
          )
        })}
      </g>
    </svg>
  )
}

/** 卡 137：「上次学到」的金环比进度环再外一圈；静止时两圈。 */
const LAST_RING = { r: 56, still: 63 }

/** A planet's glyph with its share lit as a gold arc round it; the planet last studied ripples a gold ring (card 137). */
function Lit({ body, size, share, last, still, badge, beacon, grow }: { body: Planet['body'] | 'sun'; size: number; share: number; last?: boolean; still?: boolean; badge?: ReactNode; beacon?: boolean; grow?: boolean }) {
  // Round the body, clear of the sun's rays.
  const r = body === 'sun' ? 62 : 48
  return (
    <span className="solar-planet-glyph" style={{ width: size, height: size }}>
      <PlanetGlyph body={body} size={`${size}px`} />
      <svg aria-hidden="true" viewBox="-72 -72 144 144" width={size} height={size} data-solar-ring={Math.round(share * 100)}>
        <circle className="solar-ring-track" r={r} />
        {share > 0 && (
          <circle className={grow ? 'solar-ring-lit solar-ring-grow' : 'solar-ring-lit'} data-solar-ring-grow={grow || undefined} r={r} pathLength={100} strokeDasharray={`${share * 100} 100`} transform="rotate(-90)" />
        )}
        {last && (
          <g data-solar-last-ring={still ? 'still' : 'ripple'}>
            <circle className="solar-last-ring" r={LAST_RING.r} />
            {still ? <circle className="solar-last-ring" r={LAST_RING.still} /> : <circle className="solar-last-ring attn-ripple" r={LAST_RING.r} />}
          </g>
        )}
        {/* The start beacon of the motion library (卡 137): two thin rings going out; reduced motion keeps one, still. */}
        {beacon && (
          <g data-solar-beacon>
            <circle className="solar-last-ring attn-beacon" data-attn-ring="1" r={LAST_RING.r} />
            <circle className="solar-last-ring attn-beacon" data-attn-ring="2" r={LAST_RING.r} />
          </g>
        )}
      </svg>
      {badge && (
        // On the progress ring at its top right (45°), whatever the planet's size.
        <span className="solar-due-anchor" style={{ left: size / 2 + (size * r * Math.SQRT1_2) / 144, top: size / 2 - (size * r * Math.SQRT1_2) / 144 }}>
          {badge}
        </span>
      )}
    </span>
  )
}

function SunTitle({ sun, lit, total, streak, grow = false }: { sun: { x: number; y: number; size: number }; lit: number; total: number; streak: number; grow?: boolean }) {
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
          <span className={grow ? 'solar-caption solar-label attn-pop' : 'solar-caption solar-label'} data-solar-total>{count}</span>
          {streak > 0 && (
            <span id="solar-streak" className="solar-streak" data-solar-streak={streak}>
              <Flame aria-hidden="true" className="solar-streak-icon" />
              {t('summary.streak', { count: streak })}
            </span>
          )}
        </span>
      </span>
      <span data-solar-sun>
        <Lit body="sun" size={sun.size} share={total > 0 ? lit / total : 0} grow={grow} />
      </span>
    </Link>
  )
}

/**
 * 卡 139：首页的搜索，与星图同一个组件、同一个索引、同一个 / 快捷键；选中跳到那一科的星座或知识点。
 * 在应用外壳里，按钮与星图一样在顶栏那一行（铃铛左边，`TopBarSlotContext`），宽窄也按星图的 `isWide`；
 * 面板开在首页里、按钮下方。没有外壳时（测试、预览台）画在首页右上角。
 */
function HomeSearch({ map, subjectId, width, getContainer }: { map: Parameters<typeof ConstellationSearch>[0]['map']; subjectId: string; width: number; getContainer: () => HTMLElement | null }) {
  const slot = useTopBarSlot()
  const navigate = useNavigate()
  const { search } = useLocation()
  const onJump = useCallback(
    (target: JumpTarget) => {
      const { to, state } = jumpRoute(map, target, search)
      navigate(to, { state })
    },
    [map, navigate, search],
  )
  const wide = width === 0 || isWide({ width, height: 0 })
  const tool = <ConstellationSearch map={map} subjectId={subjectId} wide={wide} onJump={onJump} getContainer={getContainer} triggerClassName={FIND_BUTTON} place={slot ? 'topBar' : 'stage'} />
  if (slot) return createPortal(tool, slot)
  return (
    <div data-solar-search className="solar-search">
      {tool}
    </div>
  )
}

function PlanetLink({
  planet,
  placed,
  phone,
  side,
  last,
  beacon,
  onChoose,
  due,
  dense,
  centreY,
  sway,
  still,
  blink,
  start,
  room,
  onHot,
  onRow,
}: {
  planet: Planet
  placed: Placed
  phone: boolean
  side: 'left' | 'right'
  last: boolean
  /** The planet a new student is pointed to while the galaxy is shown to them. */
  beacon: boolean
  /** Chosen while the galaxy is shown to a new student: that step is over. */
  onChoose?: () => void
  due: number
  dense: boolean
  centreY: number
  sway: ReturnType<typeof swayEnds> | null
  still: boolean
  blink: boolean
  start: HomeStart | null
  /** 首页的宽度，px：宽屏时名字不伸出它。 */
  room: number
  onHot: (orbit: number | null) => void
  /** 卡 139：名字块的高度，px。 */
  onRow: (height: number) => void
}) {
  const { t } = useTranslation('starmap')
  // 卡 137：宽屏的名字居中在行星下，伸出屏幕边时整块横移回来，行星不动。
  const labelRef = useRef<HTMLSpanElement>(null)
  const [shift, setShift] = useState(0)
  useLayoutEffect(() => {
    const width = labelRef.current?.offsetWidth ?? 0
    const next = phone ? 0 : keepInside(placed.x, width, room, SOLAR_GUTTER / 2)
    if (Math.abs(next - shift) > 0.5) setShift(next)
    if (phone) onRow(labelRef.current?.offsetHeight ?? 0)
  })
  const lit = t('solarSystem.planetLink', { subject: planet.name, lit: planet.lit, total: planet.total })
  const startWith = start ? t('solarSystem.startFrom', { region: t(start.regionNameKey) }) : null
  const parts = [lit, planet.taken ? null : t('solarSystem.notTaken'), startWith, due > 0 ? t('marker.reviewDue', { count: due }) : null]
  const label = parts.filter(Boolean).join('. ')
  // 卡 140：「从哪开始」由行星的光环表达，不再写字（链接的名字里仍说）。
  // Cards due: a count on the planet's top right (the link's name says it in words); the gold ring marks the planet last studied.
  const dueBadge =
    due > 0 ? (
      <span aria-hidden="true" className={blink ? 'solar-due-badge attn-blink3' : 'solar-due-badge'} data-solar-due={due}>
        {due}
      </span>
    ) : null
  // 卡 139：进学科第 1 级转盘；0 进度的学科转盘停在起点星所在的星座。
  const to = pathForTarget(planet.subjectId, { layer: 'map' })
  const wish: CarouselWish | undefined = start ? { carouselTo: start.regionId } : undefined
  const hot = {
    onPointerEnter: () => onHot(planet.orbit),
    onPointerLeave: () => onHot(null),
    onFocus: () => onHot(planet.orbit),
    onBlur: () => onHot(null),
  }
  const swayStyle = sway
    ? ({
        '--solar-sway-ax': `${sway.from.x}px`,
        '--solar-sway-ay': `${sway.from.y}px`,
        '--solar-sway-bx': `${sway.to.x}px`,
        '--solar-sway-by': `${sway.to.y}px`,
        '--solar-sway-period': `${swayPeriod(planet.orbit)}ms`,
      } as CSSProperties)
    : undefined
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
        to={to}
        state={wish}
        {...hot}
        aria-label={label}
        data-solar-planet={planet.subjectId}
        data-planet-body={planet.body}
        data-solar-taken={planet.taken}
        data-solar-recommended={beacon || undefined}
        onClick={onChoose}
        className="solar-planet"
        style={{ flexDirection: beside, transform: offset, width: 'max-content', maxWidth: phone && dense ? room - 2 * PHONE.tight.left : undefined, ...swayStyle, ...(planet.taken ? null : ({ '--solar-dim': NOT_ENROLLED_DIM } as CSSProperties)) }}
      >
        {/* 卡 137：摆动的是链接里的图形与字，链接本身不动，点击目标保持稳定。 */}
        <span className={sway ? 'solar-planet-inner solar-sway' : 'solar-planet-inner'} data-solar-sway={sway ? true : undefined}>
          <Lit body={planet.body} size={placed.size} share={litShare(planet)} last={last} still={still} badge={dueBadge} beacon={beacon} />
          {/* A --sky outline round the letters, so an orbit passing behind stops at the strokes. */}
          <span ref={labelRef} data-solar-shift={shift ? Math.round(shift) : undefined} style={shift ? { transform: `translateX(${shift}px)` } : undefined} data-solar-dense={dense || undefined} className={`solar-label flex flex-col ${phone ? (side === 'left' ? 'items-start' : 'items-end text-right') : 'items-center text-center'}`}>
            <h2 className="solar-name">{planet.name}</h2>
            {/* Its progress as on the star map, "9 / 36"; the words are in the link's name. */}
            <span className="solar-caption" data-solar-progress>
              <Fraction done={planet.lit} total={planet.total} />
            </span>
          </span>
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
  blink,
  phone,
  beside,
  lift,
  inRow,
  onChoose,
  brighter,
}: {
  next: ContinueTarget | null
  review: ContinueTarget | null
  planet: Planet | undefined
  sky: Sky
  boxRef: (element: HTMLElement | null) => void
  blink: boolean
  phone: boolean
  beside: boolean
  lift: number
  /** In the wide row beside the collection card: the row places it. */
  inRow: boolean
  /** Chosen while the galaxy is shown to a new student: that step is over. */
  onChoose?: () => void
  /** Back after the first star lit: the line over the card, and how it goes. */
  brighter?: () => void
}) {
  const { t } = useTranslation('starmap')
  const place: CSSProperties = inRow
    ? { position: 'relative', width: beside ? CARD_WIDTH : CARD_WIDE_ABOVE }
    : phone
    ? { left: 'var(--space-12)', right: 'var(--space-12)', bottom: `calc(var(--page-bottom-inset, 0px) + var(--space-12) + ${lift}px)` }
    : beside
      ? { left: 'var(--space-24)', bottom: 'var(--space-20)', width: CARD_WIDTH }
      : { left: 'var(--space-24)', bottom: `calc(var(--page-bottom-inset, 0px) + var(--space-16) + ${lift}px)`, width: CARD_WIDE_ABOVE }
  const reviewLink = review && <ReviewLink review={review} sky={sky} blink={blink} />
  const line = brighter && <BrighterLine onDismiss={brighter} />
  if (!next) {
    return (
      <aside ref={boxRef} data-solar-continue className="solar-card" style={{ ...place, zIndex: 4 }} onClickCapture={brighter}>
        {line}
        {reviewLink}
      </aside>
    )
  }
  const { star } = next
  const { lessonCount, lessonsDone } = star.chapter
  const to = lessonCount > 0 ? chapterPath(star.unitId) : pathForTarget(next.subjectId, { layer: 'star', nebulaId: star.nebulaId, unitId: star.unitId })
  const started = lessonsDone > 0 || star.progress > 0 || star.state === 'in_progress'
  const button = (
    <Link to={to} onClick={onChoose} className={beside ? `solar-primary ${TOUCH_REACH} mt-[var(--space-8)]` : `solar-primary ${TOUCH_REACH}`} style={PRIMARY_SIZE} data-solar-continue-link aria-describedby="solar-continue-title">
      {started ? t('star.continue') : t('star.start')}
    </Link>
  )
  // Beside the dock: the button under the words. Above it: one row, the button at its end. The review link under both.
  return (
    <aside ref={boxRef} data-solar-continue aria-labelledby="solar-continue-title" className="solar-card" style={{ ...place, zIndex: 4 }} onClickCapture={brighter}>
      {line}
      {/* The eyebrow on the card's first line, as the collection card's beside it. */}
      <span className="t-eyebrow solar-card-kicker">{t('solarSystem.continueKicker')}</span>
      <div className="solar-card-row">
        {planet && <PlanetGlyph body={planet.body} size="var(--control-h-roomy)" className={beside ? 'shrink-0 self-start' : 'shrink-0'} />}
        <span className="flex min-w-0 flex-1 flex-col items-start gap-[var(--space-4)]">
          <h2 id="solar-continue-title" className="solar-card-title solar-clip">{star.name}</h2>
          {/* 卡 141：可见只写「4 of 6」，学科与完整说法留给读屏。 */}
          <span className="solar-caption solar-wrap">
            <span className="sr-only">
              {planet?.name}
              {lessonCount > 0 && ` · ${t('star.lessons', { done: lessonsDone, total: lessonCount })}`}
            </span>
            {lessonCount > 0 && <span aria-hidden="true">{t('star.lessonsShort', { done: lessonsDone, total: lessonCount })}</span>}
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
function ReviewLink({ review, sky, blink }: { review: ContinueTarget; sky: Sky; blink: boolean }) {
  const { t } = useTranslation('starmap')
  const { star } = review
  // The review's way back is to this star, as from the star's card (#411).
  const reviewFrom: ReviewReturnState = { star: pathForTarget(subjectOfNebula(sky, star.nebulaId), { layer: 'star', nebulaId: star.nebulaId, unitId: star.unitId }) }
  return (
    <Link to={`/review/${encodeURIComponent(star.unitId)}`} state={reviewFrom} className="solar-review mt-auto" data-solar-review={star.reviewDue}>
      <span aria-hidden="true" className={blink ? 'solar-due-dot attn-blink3' : 'solar-due-dot'} />
      <span className="solar-review-words">
        {t('solarSystem.reviewDue', { count: star.reviewDue })}
        <span className="solar-review-star"> · {star.name}</span>
      </span>
      <ChevronRight aria-hidden="true" className="solar-review-chevron" />
    </Link>
  )
}
