/*
 * An island from inside (stoa-frontend#859): one path over the land, one flat
 * stone per lesson with its button under it, the rocket at the end, Murmi
 * where the student is. Where everything is comes from `geometry.ts`; this
 * measures what it needs for that and draws the rest.
 *
 * A stone and its button are one link. Nothing is locked (ADR 0004).
 */
import { Check, ChevronRight, RotateCcw } from 'lucide-react'
import { useCallback, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router-dom'
import { Murmi, type MurmiMood } from '@/components/brand/Murmi'
import { buttonSize, type StopState } from '@/features/chapter/island/buttonSize'
import { buttonRoom, islandGeometry, type Size, type StopPlace } from '@/features/chapter/island/geometry'
import '@/features/chapter/island/island.css'
import '@/features/starmap/planetMap/planets/colours.css'
import { IslandLand, IslandSky } from '@/features/chapter/island/IslandGround'
import type { Land } from '@/features/chapter/island/lands'
import { useIslandMotion } from '@/features/chapter/island/useIslandMotion'
import type { SurfacePlanet } from '@/features/starmap/surface/themes'

export type IslandStop = {
  id: string
  title: string
  to: string
  state: StopState
  /** Which lesson it is and how it stands, for a screen reader. */
  about: string
  extension?: boolean
}

export type IslandSceneProps = {
  /** Whose island and which: what has been seen of it is remembered under this. */
  id: string
  planet: SurfacePlanet
  land: Land
  /** The way back, the name and how far. */
  header: ReactNode
  stops: readonly IslandStop[]
  /** Where Murmi is: one of the stops, one past the last for the rocket, or nowhere. */
  at: number | null
  mood?: MurmiMood
  /** The rocket's button, once every lesson is done. */
  goal?: { to: string; label: string } | null
  /** Murmi's one line on a first visit, until `done`. */
  says?: { line: string; done: () => void } | null
  /** Instead of a path: what there is to say about an island that is not there yet. */
  children?: ReactNode
}

type Measured = { width: number; height: number; header: Size; foot: number; stops: Size[]; goal: Size | null; says: Size | null }

const sizeOf = (element: Element | null): Size | null => (element instanceof HTMLElement && element.offsetWidth > 0 ? { w: element.offsetWidth, h: element.offsetHeight } : null)

/** A title over two lines leaves its button as wide as it may be: this makes it as wide as its words. */
function hug(button: Element) {
  const words = button.querySelector<HTMLElement>('.isle-button__words')
  if (!words?.firstChild) return
  const before = Number.parseFloat(words.style.width)
  words.style.width = ''
  if (typeof document.createRange().getBoundingClientRect !== 'function' || words.offsetWidth === 0) return
  const drawn = words.getBoundingClientRect().width / words.offsetWidth
  const text = document.createRange()
  text.selectNodeContents(words.firstChild)
  const tag = words.querySelector<HTMLElement>('.isle-button__tag')
  const lines = tag ? document.createRange() : null
  if (tag && lines) lines.selectNodeContents(tag)
  const wide = Math.max(text.getBoundingClientRect().width, lines?.getBoundingClientRect().width ?? 0) / drawn
  if (wide <= 0 || wide + 4 >= words.offsetWidth) return
  // Where a button stands changes what is measured by a hair: the same words keep the width they had.
  words.style.width = `${Math.abs(before - wide) < 2.5 ? before : Math.ceil(wide) + 1}px`
}

export function IslandScene({ id, planet, land, header, stops, at, mood = 'calm', goal, says, children }: IslandSceneProps) {
  const { t } = useTranslation('chapter')
  const { t: sky } = useTranslation('starmap')
  const root = useRef<HTMLDivElement>(null)
  const scroller = useRef<HTMLDivElement>(null)
  const [measured, setMeasured] = useState<Measured | null>(null)
  const [scrolled, setScrolled] = useState(false)

  const width = measured?.width ?? window.innerWidth
  const height = measured?.height ?? window.innerHeight
  const line = says?.line
  const goalLabel = goal?.label
  // Other words, or another room for them; everything else that changes a size is seen by the observer.
  const measure = useCallback(() => {
    const page = root.current
    if (!page || page.clientWidth === 0) return
    page.querySelectorAll('[data-isle-stop], [data-isle-goal]').forEach(hug)
    const next: Measured = {
      width: page.clientWidth,
      height: page.clientHeight,
      header: sizeOf(page.querySelector('[data-isle-head]')) ?? { w: 0, h: 0 },
      foot: page.querySelector<HTMLElement>('.isle-foot')?.offsetHeight ?? 0,
      stops: [...page.querySelectorAll('[data-isle-stop]')].map((button) => sizeOf(button) ?? { w: 0, h: 0 }),
      goal: sizeOf(page.querySelector('[data-isle-goal]')),
      says: sizeOf(page.querySelector('[data-chapter-intro]')),
    }
    setMeasured((last) => (JSON.stringify(last) === JSON.stringify(next) ? last : next))
  }, [])
  useLayoutEffect(measure, [measure, stops, width, line, goalLabel])
  const watched = stops.map((stop) => stop.id).join('|')
  useLayoutEffect(() => {
    const page = root.current
    if (!page || typeof ResizeObserver === 'undefined') return
    // A font arriving, a bigger one asked for, the ask bar growing: all of it is a size.
    const observer = new ResizeObserver(measure)
    for (const element of [page, ...page.querySelectorAll('[data-isle-head], .isle-foot, [data-isle-stop]')]) observer.observe(element)
    return () => observer.disconnect()
  }, [watched, measure])

  const map = t('island859.backToMap')
  const states = useMemo(() => stops.map((stop) => stop.state), [stops])
  const speaks = says && at !== null && at < stops.length ? says : null
  const speaking = Boolean(speaks)
  const geometry = useMemo(() => {
    const sizes = measured?.stops.length === stops.length ? measured.stops : stops.map(({ title, state, extension }) => buttonSize(title, { state, tag: extension, width }))
    return islandGeometry({
      width,
      height,
      header: measured?.header ?? { w: Math.min(width, 540), h: 130 },
      foot: measured?.foot ?? 68,
      stops: sizes,
      goal: measured?.goal ?? buttonSize(map, { state: 'now', width }),
      says: speaking && at !== null ? { at, ...(measured?.says ?? { w: 210, h: 66 }) } : null,
    })
  }, [measured, width, height, stops, map, speaking, at])

  const here: StopPlace | null = at === null ? null : (geometry.stops[at] ?? geometry.rocket)
  const middle = here && geometry.height > height ? Math.max(0, Math.min(here.y - height * 0.52, geometry.height - height)) : 0
  // Opens at the stone to go on from; after that the page stays where the student put it.
  const ready = measured !== null
  const opened = useRef<string | null>(null)
  useLayoutEffect(() => {
    if (!ready || !scroller.current || !here || opened.current === id) return
    opened.current = id
    scroller.current.scrollTop = middle
  }, [ready, here, middle, id])

  useIslandMotion(root, { id, stops: useMemo(() => stops.map((stop) => ({ id: stop.id, done: stop.state === 'done' })), [stops]), at, geometry, ready: ready && stops.length > 0 })

  const headHeight = measured?.header.h ?? 0
  return (
    <div ref={root} className="isle" data-planet={planet} data-land={land} data-isle-size={geometry.phone ? 'phone' : 'wide'}>
      <div className="isle-head" data-scrolled={scrolled ? '' : undefined}>
        <div className="isle-head__words" data-isle-head>
          {header}
        </div>
      </div>
      <div
        ref={scroller}
        className="isle-scroll"
        style={{ scrollPaddingTop: headHeight + 16, scrollPaddingBottom: (measured?.foot ?? 0) + 16 }}
        onScroll={(event) => setScrolled(event.currentTarget.scrollTop > 4)}
      >
        <div style={{ position: 'relative', height: geometry.height }}>
          <IslandSky planet={planet} width={width} height={geometry.height} horizon={geometry.horizon} />
          <div className="isle-land" data-isle-land style={{ transformOrigin: `50% ${middle + height / 2}px` }}>
            <IslandLand planet={planet} land={land} width={width} geometry={geometry} states={states} />
            {stops.length > 0 && (
              <ol className="isle-stops" aria-label={t('chapter.listLabel')}>
                {stops.map((stop, i) => {
                  const place = geometry.stops[i]
                  const now = stop.state === 'now'
                  return (
                    <li key={stop.id}>
                      {speaks && i === at && geometry.says && (
                        <p className="isle-says" data-chapter-intro style={{ left: geometry.says.x, top: geometry.says.y }}>
                          {speaks.line}
                        </p>
                      )}
                      <Link
                        to={stop.to}
                        className="isle-button"
                        data-isle-stop={i}
                        data-state={stop.state}
                        aria-current={now ? 'step' : undefined}
                        onClick={now ? speaks?.done : undefined}
                        style={{ left: place.button.x, top: place.button.y, maxWidth: buttonRoom(width, now) }}
                      >
                        <span
                          className="isle-button__stone"
                          aria-hidden="true"
                          style={{
                            left: `calc(50% + ${place.x - place.button.x - 62 * place.scale}px)`,
                            top: place.y - place.button.y - 18 * place.scale,
                            width: 124 * place.scale,
                            height: 64 * place.scale,
                          }}
                        />
                        {stop.state === 'done' && <Check size={geometry.phone ? 14 : 18} strokeWidth={3} color="var(--isle-gold)" aria-hidden="true" />}
                        {stop.state === 'review' && <RotateCcw size={geometry.phone ? 13 : 17} strokeWidth={2.4} aria-hidden="true" />}
                        <span className="isle-button__words">
                          {stop.title}
                          <span className="sr-only">, {stop.about}</span>
                          {stop.extension && (
                            <span className="isle-button__tag" aria-hidden="true">
                              {sky('star.extension')}
                            </span>
                          )}
                        </span>
                        {now && <ChevronRight size={geometry.phone ? 15 : 19} strokeWidth={3} aria-hidden="true" />}
                      </Link>
                    </li>
                  )
                })}
              </ol>
            )}
            {goal && (
              <Link to={goal.to} className="isle-button" data-isle-goal data-state="now" style={{ left: geometry.rocket.button.x, top: geometry.rocket.button.y, maxWidth: buttonRoom(width, true) }}>
                <span className="isle-button__words">{goal.label}</span>
                <ChevronRight size={geometry.phone ? 15 : 19} strokeWidth={3} aria-hidden="true" />
              </Link>
            )}
            {here && (
              <div className="isle-murmi" data-isle-murmi={at} data-on={at! < stops.length ? 'stone' : 'ground'} style={{ left: here.murmi.x, top: here.murmi.y }}>
                <div data-isle-bob={at! < stops.length ? '' : undefined}>
                  <div className="isle-murmi__figure" style={{ width: here.murmi.height, height: here.murmi.height }}>
                    <span className="isle-murmi__shade" />
                    <Murmi mood={mood} size={Math.round(here.murmi.height * 1.12)} animated={mood === 'cheering'} />
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
      <div className="isle-foot" aria-hidden="true" />
      {children && <div className="isle-status">{children}</div>}
    </div>
  )
}
