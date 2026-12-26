/*
 * A constellation opened on the map (levels 2 and 3), as the surface of its
 * subject's planet (#859): the one place `PlanetSurface` is mounted in the
 * app, or on Saturn its map of islands (`planetMap/PlanetMap.tsx`), where a
 * place is a link into its chapter. It reads the constellation off the map, keeps the chosen place in
 * sight, and answers for the stage what the canvas answers elsewhere: where a
 * star is drawn, its light as it is lit, the focus.
 */
import { useCallback, useEffect, useImperativeHandle, useLayoutEffect, useMemo, useRef, type KeyboardEvent, type MouseEvent, type ReactNode, type Ref } from 'react'
import type { StarOnScreen } from '@/features/starmap/engine/starMapEngine'
import { usePlanetGlow } from '@/features/starmap/lighting/usePlanetGlow'
import { shortNameOf, subjectOfNebula, type StarMap } from '@/features/starmap/model/starMap'
import { PlanetMap } from '@/features/starmap/planetMap/PlanetMap'
import { useIslandLinks } from '@/features/starmap/planetMap/useIslandLinks'
import { currentPlace, regionPlaces, regionProgressById } from '@/features/starmap/regionSurface/regionPlaces'
import type { SurfaceInput } from '@/features/starmap/surface/geometry/types'
import { PlanetSurface, type PlanetSurfaceProps } from '@/features/starmap/surface/PlanetSurface'
import { surfacePlanetOf } from '@/features/starmap/surface/themes'
import { atRest, LEAVING, settleWithin } from '@/motion'
import '@/features/starmap/regionSurface/regionSurface.css'

/** Steps from place to place, by key: the way runs left to right and down. */
const STEPS: Record<string, 1 | -1 | undefined> = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }

/** The light over a place as it is lit, of the landform's height (`usePlanetGlow` reaches 1.9 of what it is given). */
const GLOW = 0.75
/** An island is broader than it is high: less of it. */
const ISLAND_GLOW = 0.45

export type RegionSurfaceHandle = {
  /** Where a star's landform is on the stage; `hidden` while it is scrolled away or under what lies over the foot. */
  locate: (unitId: string) => StarOnScreen | null
  ignite: (unitId: string, at: number | null) => void
  /** Puts the focus on a place, the current one if that is not there. False: on none. */
  focus: (unitId?: string | null) => boolean
  /** The ground as it is seen now, a still copy without the header. */
  picture: () => HTMLElement | null
}

export type RegionSurfaceProps = Pick<SurfaceInput, 'width' | 'height' | 'layout' | 'reserved'> & {
  map: StarMap
  nebulaId: string
  /** The subject's constellations in their order: which way one goes from this one to the next. */
  order?: readonly string[]
  /** The constellation's name. */
  name: string
  selectedId: string | null
  /** A place to bring into sight as the ground opens, with none selected (a star about to be lit). */
  showId?: string | null
  reducedMotion: boolean
  /** `byKey`: from the keyboard or a screen reader, so the focus goes along. */
  onSelect: (unitId: string, byKey: boolean) => void
  /** The selected place pressed again, or the ground beside the places. */
  onDeselect: () => void
  /** The places are somewhere else on the stage now. */
  onMoved?: () => void
  /** Landed on as it opens, and `onLanded` once that is over (`PlanetSurface`). */
  landing?: boolean
  onLanded?: () => void
  handle?: Ref<RegionSurfaceHandle>
  /** The header, over the sky. */
  children?: ReactNode
}

export function RegionSurface({ map, nebulaId, order, name, selectedId, showId = null, width, height, layout, reserved, reducedMotion, onSelect, onDeselect, onMoved, landing, onLanded, handle, children }: RegionSurfaceProps) {
  const rootRef = useRef<HTMLDivElement>(null)
  const glowRef = useRef<HTMLDivElement>(null)
  const places = useMemo(() => regionPlaces(map, nebulaId), [map, nebulaId])
  const progress = useMemo(() => regionProgressById(map, nebulaId), [map, nebulaId])
  const currentId = useMemo(() => currentPlace(map, nebulaId), [map, nebulaId])

  const subjectId = subjectOfNebula(map, nebulaId)
  const islands = surfacePlanetOf(subjectId) === 'saturn'

  // Not those of the constellation just left, still on their way out.
  const buttons = useCallback(() => [...(rootRef.current?.querySelectorAll<HTMLElement>('.planet-surface__place') ?? [])].filter((button) => !button.closest(LEAVING)), [])
  const buttonOf = useCallback((unitId: string) => buttons().find((button) => button.dataset.unit === unitId) ?? null, [buttons])
  // The buttons stand in the places' order; the rest of the page finds a star by its id.
  useLayoutEffect(() => {
    buttons().forEach((button, i) => {
      button.dataset.unit = places[i]?.id
    })
  })

  const now = useRef({ reserved, currentId, onMoved })
  useLayoutEffect(() => {
    now.current = { reserved, currentId, onMoved }
  })

  const locate = useCallback(
    (unitId: string): StarOnScreen | null => {
      const button = buttonOf(unitId)
      const stage = rootRef.current?.getBoundingClientRect()
      if (!button || !stage) return null
      // Where it will be, while the ground is still on its way there.
      const [foot, label, box] = atRest(button, () => [button.querySelector('svg'), button.querySelector('.planet-surface__name'), button].map((part) => part?.getBoundingClientRect()))
      if (!foot || !label || !box) return null
      const top = box.top - stage.top
      const tall = Math.max(0, label.top - stage.top - top)
      const y = top + tall / 2
      const name = { x0: label.left - stage.left, y0: label.top - stage.top, x1: label.right - stage.left, y1: label.bottom - stage.top }
      return {
        x: foot.left - stage.left,
        y,
        size: tall,
        // A word beside the place stays off its name, and off what lies over the foot.
        keepClear: [name, { x0: 0, y0: stage.height - now.current.reserved.bottom, x1: stage.width, y1: stage.height }],
        name,
        hidden: y < 0 || y > stage.height - now.current.reserved.bottom,
      }
    },
    [buttonOf],
  )
  const glowAt = useCallback(
    (unitId: string) => {
      const spot = locate(unitId)
      return spot && { x: spot.x, y: spot.y, size: spot.size * (islands ? ISLAND_GLOW : GLOW) }
    },
    [locate, islands],
  )
  const ignite = usePlanetGlow(glowRef, glowAt)

  useImperativeHandle(
    handle,
    () => ({
      locate,
      ignite,
      focus(unitId) {
        const button = (unitId && buttonOf(unitId)) || (now.current.currentId && buttonOf(now.current.currentId)) || buttons()[0]
        button?.focus({ preventScroll: true })
        return Boolean(button)
      },
      picture() {
        const surface = rootRef.current?.querySelector<HTMLElement>('.planet-surface')
        const scroller = surface?.querySelector<HTMLElement>('.planet-surface__scroll')
        if (!surface || !scroller) return null
        settleWithin(surface)
        const copy = surface.cloneNode(true) as HTMLElement
        const ground = copy.querySelector<HTMLElement>('.planet-surface__scroll > div')
        if (!ground) return null
        for (const child of [...ground.children]) if (!child.matches('.planet-surface__reach, .planet-landing')) child.remove()
        for (const left of copy.querySelectorAll(LEAVING)) left.remove()
        // Not on the page yet, it cannot be scrolled: moved up by as much.
        ground.style.transform = `translateY(${-scroller.scrollTop}px)`
        copy.setAttribute('aria-hidden', 'true')
        copy.inert = true
        return copy
      },
    }),
    [locate, ignite, buttonOf, buttons],
  )

  // The way in shows where to go on, a choice its place, clear of the card and the sheet. Letting go of one moves nothing.
  const shownRegion = useRef<string | null>(null)
  // Whether where to go on stood clear when last looked: it does so still where something new lies over the foot (on Saturn's map it is low down).
  const currentClear = useRef(false)
  const lookAtCurrent = useCallback(() => {
    const spot = now.current.currentId ? locate(now.current.currentId) : null
    currentClear.current = spot !== null && !spot.hidden
  }, [locate])
  const sight = selectedId ?? showId
  useLayoutEffect(() => {
    const scroller = rootRef.current?.querySelector('.planet-surface__scroll')
    if (!scroller) return
    const arriving = shownRegion.current !== nebulaId
    shownRegion.current = nebulaId
    if (arriving) scroller.scrollTop = 0
    const id = sight ?? (arriving || (islands && currentClear.current) ? now.current.currentId : null)
    const button = id ? buttonOf(id) : null
    if (button) atRest(button, () => button.scrollIntoView?.({ block: 'nearest', behavior: arriving || sight === null || reducedMotion ? 'auto' : 'smooth' }))
    lookAtCurrent()
  }, [nebulaId, sight, width, height, reserved.top, reserved.bottom, reducedMotion, buttonOf, islands, lookAtCurrent])

  // Bubbles and the lighting moment ask again where their star is whenever the ground moved.
  useEffect(() => {
    now.current.onMoved?.()
  }, [nebulaId, width, height, reserved.top, reserved.right, reserved.bottom])
  useEffect(() => {
    const scroller = rootRef.current?.querySelector('.planet-surface__scroll')
    const moved = () => {
      lookAtCurrent()
      now.current.onMoved?.()
    }
    scroller?.addEventListener('scroll', moved, { passive: true })
    return () => scroller?.removeEventListener('scroll', moved)
  }, [lookAtCurrent])

  // A press by key or by a screen reader has no pointer clicks to count; the second of a double click is not a second wish.
  const byKey = useRef(false)
  const again = useRef(false)
  const onClickCapture = (event: MouseEvent) => {
    byKey.current = event.detail === 0
    again.current = event.detail > 1
  }
  const onClick = (event: MouseEvent) => {
    if (selectedId && event.target instanceof Element && !event.target.closest('button, a, [data-starmap-overlay]')) onDeselect()
  }
  const onKeyDown = (event: KeyboardEvent) => {
    const step = STEPS[event.key]
    if (!step || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return
    const all = buttons()
    const from = all.indexOf(event.target as HTMLElement)
    if (from < 0) return
    event.preventDefault()
    all[from + step]?.focus()
  }

  const nebula = map.nebulae.find(({ topicId }) => topicId === nebulaId)
  const linkOf = useIslandLinks(map, nebulaId, rootRef)
  const ground: PlanetSurfaceProps = {
    subjectId,
    id: nebulaId,
    order,
    name,
    places,
    progress,
    selectedId,
    currentId,
    onSelect: (unitId) => {
      if (unitId !== selectedId) onSelect(unitId, byKey.current)
      else if (!again.current) onDeselect()
    },
    width,
    height,
    layout,
    reserved,
    landing,
    onLanded,
    children,
  }
  return (
    <div ref={rootRef} data-region-surface={nebulaId} className="region-surface" onClickCapture={onClickCapture} onClick={onClick} onKeyDown={onKeyDown}>
      {islands ? <PlanetMap {...ground} heading={nebula ? shortNameOf(nebula) : name} linkOf={linkOf} /> : <PlanetSurface {...ground} />}
      <div ref={glowRef} aria-hidden="true" className="planet-glow region-surface__glow" />
    </div>
  )
}
