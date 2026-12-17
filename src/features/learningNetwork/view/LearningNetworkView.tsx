/*
 * Draws the learning network's layout (#828) read only (#829, ADR 0008).
 *
 * Everything is placed by projecting the layout's world coordinates through
 * one camera (`camera.ts`); dragging, the wheel, a pinch, the keys and the
 * zoom buttons change the camera and nothing else. Lines get their screen
 * position from the same projection, so a root trunk keeps its shape at every
 * zoom (ADR 0008 lesson 2). Glyphs and names keep their screen size.
 *
 * It wears the star map's look and shell (the user's restyle, 2026-12-17):
 * the map's top line round it (`NetworkShell`, given by the page), its planet
 * along the bottom (`PlanetHorizon`), and its own vocabulary on the sky.
 * What is drawn, bottom to top:
 *   lanes      no panel: each subject's name over its column, as the map
 *              heads a sector;
 *   cloud      zones clearly above the student's year: in fog (`CloudFog`,
 *              the map's own nebula painter), each a dim hint without a
 *              name until the camera is close or a route names it;
 *   lines      root trunks, then the skeleton's dependency lines, then its
 *              anchors (dashed) -- the map's faint line, its gold only where
 *              both ends are lit;
 *   root fold  one cluster per lane under it, with its count; a button on it
 *              opens it, showing its zones in place as presumed (#832);
 *   nodes      view zones and root gaps drawn as the map draws a
 *              constellation (`HubGlyph`), a gap inside a broken ring
 *              (`rootGlyphs.tsx`); names within the budget (#828).
 *
 * Selecting a zone (#830, `route/`): a tap (`useZoneTap`) selects it, its
 * route and names are drawn over the network, its card avoids the route;
 * empty sky, the card's close button or Escape ends the selection. A root gap
 * and a zone of an opened root fold (#832) are selected the same way.
 *
 * Entering a zone (#831, `enter/`) comes after selecting it: the card's
 * "enter" button, a second tap on the selected zone, or Enter (on a focused
 * node, or on the frame while a zone is selected) ask the page to enter it
 * (`onEnter`), which opens the star map's constellation view of it; back on
 * the network, the zone is selected again (`selectedZone`). A horizon chapter is selected like a zone, its card in the
 * zone card's place; it is never entered. Every pointer goes through the one
 * tap hook; the nodes' own buttons answer only the keys (`NodeButtons`).
 *
 * The only thing that moves by itself is the light on a math <-> physics
 * line, and it holds still under reduced motion.
 */
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type KeyboardEvent, type PointerEvent, type ReactNode } from 'react'
import { Button } from '@/components/base'
import { useTranslation } from 'react-i18next'
import type { NetworkLayout, NetworkNode, Point } from '@/features/learningNetwork/layout/layoutNetwork'
import { COLUMN_WIDTH, ROW_HEIGHT } from '@/features/learningNetwork/layout/layoutNetwork'
import type { NetworkZone } from '@/features/learningNetwork/layout/networkInput'
import { HorizonCard } from '@/features/learningNetwork/enter/HorizonCard'
import { HorizonLayer } from '@/features/learningNetwork/enter/HorizonLayer'
import { NodeButtons } from '@/features/learningNetwork/enter/NodeButtons'
import { zoneProgress } from '@/features/learningNetwork/networkSource'
import { fitName } from '@/features/learningNetwork/view/names'
import { cameraForSelection, HORIZON_CARD_HEIGHT, PHONE_WIDTH, routeScene, SHELL_BOTTOM, SHELL_TOP, type Dock } from '@/features/learningNetwork/route/routeScene'
import { RouteEdgeLabels, RouteLines, RouteMarks } from '@/features/learningNetwork/route/RouteLayer'
import { routeOf, selectableIds } from '@/features/learningNetwork/route/selectionRoute'
import { ZoneCard } from '@/features/learningNetwork/route/ZoneCard'
import { useZoneTap } from '@/features/learningNetwork/view/useZoneTap'
import { GapRing, PresumedGlyph, zoneRootStanding } from '@/features/learningNetwork/view/rootGlyphs'
import { HUB, HubGlyph, hubRadius } from '@/features/learningNetwork/view/HubGlyph'
import { PlanetHorizon } from '@/features/learningNetwork/view/PlanetHorizon'
import { SkyField } from '@/features/learningNetwork/view/SkyField'
import { CloudFog } from '@/features/learningNetwork/view/CloudFog'
import { readTheme } from '@/features/starmap/components/StarMapView'
import { flatInkOf } from '@/features/starmap/render/flatInk'
import type { StarMapTheme } from '@/features/starmap/render/types'
import type { RootStarStanding } from '@/features/learningNetwork/rootFold'
import {
  boundsOf,
  fitCamera,
  KEY_PAN,
  panBy,
  project,
  ZOOM_STEP,
  zoomAt,
  type Camera,
  type Viewport,
} from '@/features/learningNetwork/view/camera'
import '@/features/starmap/components/shell137.css'
import { usePrefersReducedMotion } from '@/features/starmap/motion/usePrefersReducedMotion'
import type { StarLook } from '@/features/starmap/model/starMap'
import type { SupportedLanguage } from '@/i18n/languages'
import type { KnowledgeMapStar } from '@/types/practice'

/** The largest first-view scale: where a hub reaches its largest radius (`HUB.max`). */
const FIT_SCALE_MAX = HUB.max / (HUB.share * ROW_HEIGHT)

/** Screen pixels a column must span before a zone in the fog shows its name. */
const CLOUD_NAME_COLUMN_PX = 240
/** Lanes other than the subject's are drawn quieter. */
const OTHER_LANE_OPACITY = 0.55
/** Names get a dark halo so a line under them does not cut through. */
const LABEL = { stroke: 'var(--line-halo)', strokeWidth: 3, strokeLinejoin: 'round' as const, style: { paintOrder: 'stroke' as const }, fontFamily: 'var(--font-body)' }

/** What the page's shell (`NetworkShell`) can do to the network. */
export type NetworkShellControls = {
  wide: boolean
  /** A zone is selected: on a phone the shell keeps only its first row (`SHELL_TOP.phoneSelected`). */
  selected: boolean
  zoom: { zoomIn: () => void; zoomOut: () => void; fit: () => void }
  /** Select a zone, as a tap does (a constellation or star chosen in the shell's list or search). */
  select: (zoneId: string) => void
}

type Props = {
  layout: NetworkLayout
  subjectId: string
  language: SupportedLanguage
  zones: readonly NetworkZone[]
  starStates: ReadonlyMap<string, KnowledgeMapStar['state']>
  subjectNames: ReadonlyMap<string, string>
  /** Enter a zone (#831), with the camera of the moment; without it nothing is entered. */
  onEnter?: (zoneId: string, camera: Camera | null) => void
  /** A camera to put back (#831: back from a zone), when the history entry has one. */
  savedCamera?: Camera | null
  /** The zone to select again (#831: back from a zone, still selected). */
  selectedZone?: string | null
  /** Drawn over the network (#831: an entered zone, a horizon card). */
  overlay?: ReactNode
  /** The overlay covers the whole network: keys and screen readers skip what is under it. */
  covered?: boolean
  /** Each root star's standing (#832); none means no root is a gap. */
  rootStars?: ReadonlyMap<string, RootStarStanding>
  /** The star map's top line round the network. */
  shell?: (controls: NetworkShellControls) => ReactNode
  /** A panel over the network, below the shell's top line (Murmi's lighthouse panel, #834). */
  aside?: ReactNode
}

const NO_ROOT_STARS: ReadonlyMap<string, RootStarStanding> = new Map()

/**
 * Screen pixels kept free when fitting: room over the network for the shell's
 * top line, and under it for the planet horizon with the Ask composer on it.
 */
function fitInsets(size: Viewport) {
  const phone = size.width < PHONE_WIDTH
  return { top: (phone ? SHELL_TOP.phone : SHELL_TOP.wide) + 16, right: 32, bottom: SHELL_BOTTOM + 24, left: 32 }
}

type ZoneLook = { look: StarLook; progress: number }

function zoneLook(zone: NetworkZone | undefined, states: Props['starStates']): ZoneLook {
  const { lit, inProgress, total } = zoneProgress(zone?.unitIds ?? [], states)
  if (total === 0) return { look: 'waiting', progress: 0 }
  if (lit === total) return { look: 'lit', progress: 1 }
  if (lit + inProgress > 0) return { look: 'in_progress', progress: lit / total }
  return { look: 'ready', progress: 0 }
}

function polyline(points: readonly Point[]): string {
  return points.map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' ')
}

/** Where a lane's name goes: over its highest node in view (a horizon chapter's included), in world units. */
function laneNameY(layout: NetworkLayout, laneId: string): number {
  const seen = layout.nodes.filter((node) => node.subjectId === laneId && node.band !== 'cloud' && !node.folded)
  const fold = layout.folds.find((candidate) => candidate.subjectId === laneId)
  return Math.max(fold?.position.y ?? 0, ...seen.map((node) => node.position.y)) + ROW_HEIGHT * 1.15
}

/** Room above a horizon chapter for its name, in rows: its ring, the gap and one line of text. */
const HORIZON_LABEL_ROOM = 0.6

/**
 * The world points the first view fits: the subject's view band (with any
 * root gap beside the fold) and its root fold under it, and above them the
 * lane's fog and horizon chapters with room for their names, so none of them
 * starts under the shell (the user, 2026-12-17). Not the other lanes, which
 * sit off to the sides. A subject with nothing in view fits its whole lane.
 */
function focusPoints(layout: NetworkLayout, subjectId: string): Point[] {
  const lane = layout.nodes.filter((node) => node.subjectId === subjectId)
  const seen = lane.filter((node) => node.kind === 'zone' && (node.band === 'view' || (node.band === 'root' && !node.folded)))
  const points = (seen.length > 0 ? seen : lane).map((node) => node.position)
  const fold = layout.folds.find((candidate) => candidate.subjectId === subjectId)
  if (fold) points.push(fold.position)
  if (seen.length > 0) {
    for (const node of lane) {
      if (node.band === 'cloud') points.push(node.position)
      if (node.band === 'horizon') points.push({ x: node.position.x, y: node.position.y + HORIZON_LABEL_ROOM * ROW_HEIGHT })
    }
  }
  return points.length > 0 ? points : layout.nodes.map((node) => node.position)
}

export function LearningNetworkView({
  layout,
  subjectId,
  language,
  zones,
  starStates,
  subjectNames,
  rootStars = NO_ROOT_STARS,
  onEnter,
  savedCamera,
  selectedZone,
  overlay,
  covered = false,
  shell,
  aside,
}: Props) {
  const { t } = useTranslation('starmap')
  const frame = useRef<HTMLDivElement>(null)
  const [viewport, setViewport] = useState<Viewport | null>(null)
  const [camera, setCamera] = useState<Camera | null>(null)
  /** The sky's tokens, for the fog's painter; read once the frame is there. */
  const [theme, setTheme] = useState<StarMapTheme | null>(null)
  useLayoutEffect(() => {
    if (frame.current) setTheme({ ...readTheme(frame.current), flat: flatInkOf(frame.current) })
  }, [])
  const pointers = useRef(new Map<number, Point>())
  const reducedMotion = usePrefersReducedMotion()
  /** The root folds the student has opened (#832), and the zones they show in place. */
  const [openFolds, setOpenFolds] = useState<ReadonlySet<string>>(() => new Set())
  const openZoneIds = useMemo(
    () => new Set(layout.folds.filter((fold) => openFolds.has(fold.id)).flatMap((fold) => fold.zoneIds)),
    [layout, openFolds],
  )
  // #830: the selected node, and the dock its card had last (so it does not jump about).
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const cardDock = useRef<Dock | null>(null)
  const route = useMemo(() => (selectedId ? routeOf(layout, selectedId, openZoneIds) : null), [layout, selectedId, openZoneIds])
  const toggleFold = (id: string) => {
    // Closing the fold the selected zone is in lets the selection go with it.
    const closing = openFolds.has(id)
    if (closing && selectedId && layout.folds.find((fold) => fold.id === id)?.zoneIds.includes(selectedId)) setSelectedId(null)
    setOpenFolds((current) => {
      const next = new Set(current)
      if (!next.delete(id)) next.add(id)
      return next
    })
  }

  const zoneById = useMemo(() => new Map(zones.map((zone) => [zone.zoneId, zone])), [zones])
  const nodeById = useMemo(() => new Map(layout.nodes.map((node) => [node.id, node])), [layout])
  const foldById = useMemo(() => new Map(layout.folds.map((fold) => [fold.id, fold])), [layout])

  const fit = useCallback(
    (size: Viewport) => {
      const bounds = boundsOf(focusPoints(layout, subjectId))
      if (!bounds) return { x: 0, y: 0, scale: 1 }
      // A phone fits the view band by its height only and is panned sideways
      // for the rest (the user, 2026-12-17), centred on the band.
      const centreX = (bounds.minX + bounds.maxX) / 2
      const fitted = fitCamera(size.width < PHONE_WIDTH ? { ...bounds, minX: centreX, maxX: centreX } : bounds, size, fitInsets(size))
      // Never larger than the star map's own constellations.
      return { ...fitted, scale: Math.min(fitted.scale, FIT_SCALE_MAX) }
    },
    [layout, subjectId],
  )

  // Follow the frame's size; the first size known fits the subject's lane.
  useLayoutEffect(() => {
    const element = frame.current
    if (!element) return
    const measure = () => {
      const rect = element.getBoundingClientRect()
      if (rect.width > 0 && rect.height > 0) setViewport({ width: rect.width, height: rect.height })
    }
    measure()
    const observer = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(measure)
    observer?.observe(element)
    return () => observer?.disconnect()
  }, [])
  useEffect(() => {
    if (viewport) setCamera((current) => current ?? fit(viewport))
  }, [viewport, fit])
  // Another subject: fit its lane again.
  useEffect(() => {
    setCamera(null)
    setSelectedId(null)
  }, [subjectId])
  // Back from a zone (#831): the camera the history entry kept.
  useEffect(() => {
    if (savedCamera) setCamera(savedCamera)
  }, [savedCamera])
  useEffect(() => {
    if (selectedZone && nodeById.get(selectedZone)?.kind === 'zone') setSelectedId(selectedZone)
  }, [selectedZone, nodeById])

  // The wheel zooms; registered by hand because React's wheel listener is passive.
  useEffect(() => {
    const element = frame.current
    if (!element || !viewport) return
    const onWheel = (event: WheelEvent) => {
      event.preventDefault()
      const rect = element.getBoundingClientRect()
      const factor = event.deltaY < 0 ? ZOOM_STEP : 1 / ZOOM_STEP
      setCamera((current) => current && zoomAt(current, viewport, factor, { x: event.clientX - rect.left, y: event.clientY - rect.top }))
    }
    element.addEventListener('wheel', onWheel, { passive: false })
    return () => element.removeEventListener('wheel', onWheel)
  }, [viewport])

  const localPoint = (event: PointerEvent): Point => {
    const rect = frame.current!.getBoundingClientRect()
    return { x: event.clientX - rect.left, y: event.clientY - rect.top }
  }
  const onPointerDown = (event: PointerEvent<HTMLDivElement>) => {
    // A node's own button is only for the keys: a press on it is a tap (or a drag) like any.
    if ((event.target as Element).closest('button:not([data-network-node]), [data-zone-card], [data-horizon-card]')) return
    tap.onDown(event)
    event.currentTarget.setPointerCapture?.(event.pointerId)
    pointers.current.set(event.pointerId, localPoint(event))
  }
  const onPointerMove = (event: PointerEvent<HTMLDivElement>) => {
    const before = pointers.current.get(event.pointerId)
    if (!before || !viewport) return
    tap.onMove(event)
    const now = localPoint(event)
    const others = [...pointers.current.entries()].filter(([id]) => id !== event.pointerId).map(([, point]) => point)
    pointers.current.set(event.pointerId, now)
    if (others.length === 0) {
      setCamera((current) => current && panBy(current, now.x - before.x, now.y - before.y))
    } else {
      // A pinch: zoom by how much the two fingers spread, about their middle.
      const other = others[0]
      const spreadBefore = Math.hypot(before.x - other.x, before.y - other.y)
      const spreadNow = Math.hypot(now.x - other.x, now.y - other.y)
      if (spreadBefore < 1) return
      const middle = { x: (now.x + other.x) / 2, y: (now.y + other.y) / 2 }
      setCamera((current) => current && zoomAt(current, viewport, spreadNow / spreadBefore, middle))
    }
  }
  const onPointerEnd = (event: PointerEvent<HTMLDivElement>) => {
    if (pointers.current.has(event.pointerId)) tap.onUp(event, event.type === 'pointercancel')
    pointers.current.delete(event.pointerId)
  }

  const zoomBy = (factor: number) => {
    if (!viewport) return
    setCamera((current) => current && zoomAt(current, viewport, factor, { x: viewport.width / 2, y: viewport.height / 2 }))
  }
  const refit = () => {
    if (viewport) setCamera(fit(viewport))
  }
  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.key === 'Escape' && selectedId) {
      event.preventDefault()
      selectZone(null)
      return
    }
    if (event.target !== event.currentTarget) return
    if (event.key === 'Enter' && selectedId) {
      event.preventDefault()
      enter(selectedId)
      return
    }
    const pans: Record<string, [number, number]> = {
      ArrowLeft: [KEY_PAN, 0],
      ArrowRight: [-KEY_PAN, 0],
      ArrowUp: [0, KEY_PAN],
      ArrowDown: [0, -KEY_PAN],
    }
    const pan = pans[event.key]
    if (pan) setCamera((current) => current && panBy(current, pan[0], pan[1]))
    else if (event.key === '+' || event.key === '=') zoomBy(ZOOM_STEP)
    else if (event.key === '-' || event.key === '_') zoomBy(1 / ZOOM_STEP)
    else if (event.key === '0') refit()
    else return
    event.preventDefault()
  }

  const subjectName = (id: string) => subjectNames.get(id) ?? id
  const phone = (viewport?.width ?? 1024) < PHONE_WIDTH
  const budget = phone ? layout.names.phone : layout.names.wide
  // While a zone is selected its route places every name (`route/routeScene.ts`).
  const named = new Set(route ? [] : budget)
  const shown = layout.nodes.filter((node) => !node.folded && node.kind === 'zone')
  const viewNodes = shown.filter((node) => node.band !== 'cloud')
  const cloudNodes = shown.filter((node) => node.band === 'cloud')
  const openRootNodes = layout.nodes.filter((node) => node.folded && openZoneIds.has(node.id))
  const rootStandingOf = (node: NetworkNode) => zoneRootStanding(zoneById.get(node.id)?.unitIds ?? [], rootStars)
  const evidenceText = (node: NetworkNode) => {
    const standing = rootStandingOf(node)
    return standing?.standing === 'gap' ? standing.evidence.map((kind) => t(`learningNetwork.evidence.${kind}`)).join(', ') : ''
  }
  const laneOpacity = (id: string) => (id === subjectId ? 1 : OTHER_LANE_OPACITY)
  const laneTop = (laneId: string) => laneNameY(layout, laneId)
  /** A hub's radius on screen, px: it grows with the zoom, within bounds. */
  const radius = hubRadius(ROW_HEIGHT * (camera?.scale ?? 1))
  const lookOf = (id: string): ZoneLook => {
    const fold = foldById.get(id)
    if (fold) {
      const lit = fold.zoneIds.every((zoneId) => zoneLook(zoneById.get(zoneId), starStates).look === 'lit')
      return { look: lit ? 'lit' : 'ready', progress: lit ? 1 : 0 }
    }
    return zoneLook(zoneById.get(id), starStates)
  }
  /** A line is the map's gold where both its ends are lit, else its faint line. */
  const litLine = (from: string, to: string) => lookOf(from).look === 'lit' && lookOf(to).look === 'lit'

  const at = (point: Point) => (camera && viewport ? project(camera, viewport, point) : point)
  const nodeName = (node: NetworkNode) => node.names[language]

  // ---- #830: selection ----
  const selectable = new Set(selectableIds(layout))
  const nameOfId = (id: string) => {
    const fold = foldById.get(id)
    if (fold) return t('learningNetwork.rootFold', { count: fold.zoneIds.length })
    const node = nodeById.get(id)
    return node ? nodeName(node) : id
  }
  const glyphIds = [...viewNodes, ...openRootNodes, ...layout.nodes.filter((node) => node.kind === 'horizon')].map((node) => node.id)
  /** A horizon chapter's card is taller than a zone's; the scene keeps either off the route. */
  const cardHeightOf = (id: string) => (nodeById.get(id)?.kind === 'horizon' ? HORIZON_CARD_HEIGHT[phone ? 'phone' : 'wide'] : undefined)
  const sceneInput =
    route && viewport ? { layout, route, viewport, nameOf: nameOfId, budget, glyphIds, cardHeight: cardHeightOf(route.selected) } : null
  const scene = sceneInput && camera ? routeScene({ ...sceneInput, camera, previousDock: cardDock.current }) : null
  useEffect(() => {
    cardDock.current = scene?.card.dock ?? null
  })
  function selectZone(id: string | null) {
    const next = id ? routeOf(layout, id, openZoneIds) : null
    setSelectedId(next ? id : null)
    if (!next || !viewport || !camera) return
    cardDock.current = null
    setCamera(cameraForSelection({ layout, route: next, viewport, camera, nameOf: nameOfId, budget, glyphIds, cardHeight: cardHeightOf(next.selected) }))
  }
  /** Ask the page to enter a zone (#831), with the camera of the moment; a horizon chapter is never entered. */
  function enter(id: string) {
    if (!onEnter || nodeById.get(id)?.kind !== 'zone') return
    onEnter(id, camera)
  }
  const canSelect = (id: string) => selectable.has(id) || openZoneIds.has(id) || Boolean(route?.throughCloud.includes(id))
  // The one pointer hook: the first tap selects, a second tap on the selected zone enters it.
  const tap = useZoneTap((zoneId) => {
    if (zoneId && zoneId === selectedId) enter(zoneId)
    else selectZone(zoneId && canSelect(zoneId) ? zoneId : null)
  })
  // The keys on a node's button: a zone is entered, a horizon chapter shows its card.
  const activate = (node: NetworkNode) => {
    if (node.kind === 'zone') enter(node.id)
    else if (node.id !== selectedId) selectZone(node.id)
  }
  const goTo = (id: string) => {
    const world = nodeById.get(id)?.position ?? foldById.get(id)?.position
    if (world) setCamera((current) => current && { ...current, x: world.x, y: world.y })
  }
  const glyphAt = (id: string, point: Point) => {
    const { look, progress } = zoneLook(zoneById.get(id), starStates)
    return <HubGlyph x={point.x} y={point.y} r={radius} look={look} progress={progress} />
  }
  const wide = !phone
  const shellControls: NetworkShellControls = {
    wide,
    selected: route !== null,
    zoom: { zoomIn: () => zoomBy(ZOOM_STEP), zoomOut: () => zoomBy(1 / ZOOM_STEP), fit: refit },
    select: (zoneId) => selectZone(canSelect(zoneId) || nodeById.has(zoneId) ? zoneId : null),
  }
  const selectedNode = selectedId ? nodeById.get(selectedId) : undefined
  const selectedProgress = selectedNode ? zoneProgress(zoneById.get(selectedNode.id)?.unitIds ?? [], starStates) : null
  /** What a horizon chapter builds on, by name, in the network's order. */
  const dependsOnNames = (id: string) => layout.relations.filter((relation) => relation.to === id).map((relation) => nameOfId(relation.from))

  return (
    <section
      data-learning-network
      data-subject={subjectId}
      aria-label={t('learningNetwork.label', { subject: subjectName(subjectId) })}
      className="relative flex h-full min-h-0 w-full flex-1 flex-col"
    >
      <div
        ref={frame}
        tabIndex={0}
        role="application"
        aria-roledescription={t('learningNetwork.roleDescription')}
        aria-describedby="learning-network-help"
        data-learning-network-frame
        className="relative min-h-0 flex-1 cursor-grab touch-none overflow-hidden select-none active:cursor-grabbing"
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerEnd}
        onPointerCancel={onPointerEnd}
        onKeyDown={onKeyDown}
        inert={covered}
      >
        {viewport && <SkyField width={viewport.width} height={viewport.height} />}
        {camera && viewport && (
          <svg width={viewport.width} height={viewport.height} aria-hidden="true" focusable="false" className="relative block" data-learning-network-svg>
            <CloudFog nodes={cloudNodes} at={at} scale={camera.scale} theme={theme} opacityOf={laneOpacity} />

            {/* lanes: no panel, the subject's name over its column, as the map heads a sector */}
            {layout.lanes.map((lane) => {
              const head = at({ x: lane.centerX, y: laneTop(lane.subjectId) })
              return (
                <g key={lane.subjectId} data-lane={lane.subjectId} opacity={laneOpacity(lane.subjectId)}>
                  <text
                    x={head.x}
                    y={head.y}
                    textAnchor="middle"
                    {...LABEL}
                    fontSize={11}
                    fontWeight={800}
                    letterSpacing="0.12em"
                    fill={lane.subjectId === subjectId ? 'var(--on-sky-text-body)' : 'var(--starmap-label-dim)'}
                  >
                    {subjectName(lane.subjectId).toLocaleUpperCase(language)}
                  </text>
                </g>
              )
            })}

            {/* cloud: zones clearly above the student's year, dim hints in the fog */}
            <g data-band="cloud">
              {cloudNodes.map((node) => {
                const p = at(node.position)
                const close = COLUMN_WIDTH * camera.scale >= CLOUD_NAME_COLUMN_PX
                return (
                  <g key={node.id} data-zone={node.id} opacity={laneOpacity(node.subjectId) * 0.8}>
                    <circle cx={p.x} cy={p.y} r={Math.max(2, radius * 0.22)} fill="var(--starmap-star-ring)" opacity={0.45} />
                    <circle cx={p.x} cy={p.y} r={radius * 0.7} fill="none" stroke="var(--starmap-line)" strokeWidth={0.8} strokeDasharray="1 3" opacity={0.6} />
                    {close && (
                      <text x={p.x} y={p.y + radius + 12} textAnchor="middle" {...LABEL} fontSize={11} fontStyle="italic" fill="var(--starmap-label-dim)">
                        {fitName(nodeName(node), COLUMN_WIDTH * camera.scale)}
                      </text>
                    )}
                  </g>
                )
              })}
            </g>

            {/* lines */}
            <g data-lines fill="none" strokeLinecap="round" strokeLinejoin="round" opacity={route ? 0.45 : 1}>
              {layout.trunks.map((trunk) => {
                const foldLit = lookOf(trunk.foldId).look === 'lit'
                return (
                  <g key={`${trunk.foldId}->${trunk.targetSubjectId}`} data-trunk={trunk.foldId} opacity={laneOpacity(trunk.targetSubjectId)}>
                    <polyline points={polyline(trunk.path.map(at))} stroke={foldLit ? 'var(--starmap-line-lit)' : 'var(--starmap-line)'} strokeWidth={foldLit ? 2 : 1.4} />
                    {trunk.branches.map((branch) => {
                      const lit = foldLit && lookOf(branch.to).look === 'lit'
                      return <polyline key={branch.to} points={polyline(branch.path.map(at))} stroke={lit ? 'var(--starmap-line-lit)' : 'var(--starmap-line)'} strokeWidth={lit ? 1.6 : 1.1} />
                    })}
                  </g>
                )
              })}
              {layout.skeleton
                .filter((edge) => edge.kind !== 'trunk')
                .map((edge) => {
                  const fromPoint = nodeById.get(edge.from)?.position ?? foldById.get(edge.from)?.position
                  const toNode = nodeById.get(edge.to)
                  if (!fromPoint || !toNode) return null
                  const a = at(fromPoint)
                  const b = at(toNode.position)
                  const lit = edge.kind !== 'anchor' && litLine(edge.from, edge.to)
                  if (Math.abs(a.y - b.y) < 1) {
                    // Two nodes on one height (gaps beside their fold): each line its own arc over the row, higher the
                    // farther it reaches, so lines between gaps side by side never merge into one straight line.
                    const rise = radius + Math.max(10, Math.abs(b.x - a.x) * 0.18)
                    const anchor = edge.kind === 'anchor'
                    return (
                      <path
                        key={`${edge.kind}:${edge.from}->${edge.to}`}
                        data-edge={edge.kind}
                        data-edge-arc
                        data-edge-lit={lit || undefined}
                        d={`M ${a.x} ${a.y - radius} Q ${(a.x + b.x) / 2} ${a.y - rise * 2 + radius} ${b.x} ${b.y - radius}`}
                        stroke={lit ? 'var(--starmap-line-lit)' : 'var(--starmap-line)'}
                        strokeWidth={lit ? 1.8 : anchor ? 1 : 1.2}
                        strokeDasharray={anchor ? '2 4' : edge.kind === 'inverted' ? '3 5' : undefined}
                        opacity={(anchor ? 0.7 : 1) * laneOpacity(toNode.subjectId)}
                      />
                    )
                  }
                  return (
                    <line
                      key={`${edge.kind}:${edge.from}->${edge.to}`}
                      data-edge={edge.kind}
                      x1={a.x}
                      y1={a.y}
                      x2={b.x}
                      y2={b.y}
                      data-edge-lit={lit || undefined}
                      stroke={lit ? 'var(--starmap-line-lit)' : 'var(--starmap-line)'}
                      strokeWidth={lit ? 1.8 : edge.kind === 'anchor' ? 1 : 1.2}
                      strokeDasharray={edge.kind === 'anchor' ? '2 4' : edge.kind === 'inverted' ? '3 5' : undefined}
                      opacity={(edge.kind === 'anchor' ? 0.7 : 1) * laneOpacity(toNode.subjectId)}
                    />
                  )
                })}
            </g>

            {route && <RouteLines layout={layout} route={route} at={at} reducedMotion={reducedMotion} />}

            {/* root folds */}
            {layout.folds.map((fold) => {
              const p = at(fold.position)
              const count = fold.zoneIds.length
              const dots = Math.min(count, 7)
              const foldR = radius * 1.15
              return (
                <g key={fold.id} data-fold={fold.id} data-fold-open={openFolds.has(fold.id)} opacity={laneOpacity(fold.subjectId)}>
                  {/* The map's hub ring: the dotted gold circle round a constellation it rests on. */}
                  <circle cx={p.x} cy={p.y} r={foldR * 1.45} fill="none" stroke="var(--line-lit)" strokeWidth={1.1} strokeDasharray="1.5 3" strokeLinecap="round" opacity={0.8} />
                  <circle cx={p.x} cy={p.y} r={foldR} fill="var(--starmap-star-fill)" stroke="var(--starmap-line-lit)" strokeWidth={1.2} />
                  {Array.from({ length: dots }, (_, index) => {
                    const angle = (index / dots) * 2 * Math.PI - Math.PI / 2
                    const reach = dots === 1 ? 0 : foldR * 0.52
                    return <circle key={index} cx={p.x + reach * Math.cos(angle)} cy={p.y + reach * Math.sin(angle)} r={Math.max(1.6, foldR * 0.14)} fill="var(--starmap-lit-core)" />
                  })}
                  {named.has(fold.id) && (
                    <text x={p.x + foldR * 1.45 + 8} y={p.y + 4} {...LABEL} fontSize={11} fontWeight={600} fill="var(--starmap-constellation-name)">
                      {t('learningNetwork.rootFold', { count })}
                    </text>
                  )}
                </g>
              )
            })}

            {/* an opened root fold's zones, in place: presumed, or lit when every star is */}
            <g data-band="root-open">
              {openRootNodes.map((node) => {
                const p = at(node.position)
                const lit = rootStandingOf(node)?.standing === 'lit'
                return (
                  <g key={node.id} data-zone={node.id} data-zone-band="root" data-zone-root={lit ? 'lit' : 'presumed'} opacity={laneOpacity(node.subjectId)}>
                    {lit ? <HubGlyph x={p.x} y={p.y} r={radius} look="lit" progress={1} /> : <PresumedGlyph x={p.x} y={p.y} size={radius * 2.2} />}
                    <text x={p.x} y={p.y + radius * 1.4 + 11} textAnchor="middle" {...LABEL} fontSize={11} fontWeight={500} fill="var(--starmap-constellation-name)">
                      {fitName(nodeName(node), COLUMN_WIDTH * camera.scale)}
                      <title>{nodeName(node)}</title>
                    </text>
                  </g>
                )
              })}
            </g>

            {/* zones in view (and root gaps) */}
            <g data-band="view">
              {viewNodes.map((node) => {
                const p = at(node.position)
                const { look, progress } = zoneLook(zoneById.get(node.id), starStates)
                const gap = node.band === 'root' ? evidenceText(node) : ''
                return (
                  <g
                    key={node.id}
                    data-zone={node.id}
                    data-zone-band={node.band}
                    data-zone-look={look}
                    data-zone-root={gap ? 'gap' : undefined}
                    opacity={laneOpacity(node.subjectId)}
                  >
                    {gap && (
                      <>
                        <GapRing x={p.x} y={p.y} radius={radius * 1.5} />
                        <title>{t('learningNetwork.rootGap', { name: nodeName(node), evidence: gap })}</title>
                      </>
                    )}
                    <HubGlyph x={p.x} y={p.y} r={radius} look={look} progress={progress} />
                    {named.has(node.id) && (
                      <text
                        x={p.x}
                        y={p.y + radius * (look === 'lit' ? 1.38 : 1) + 13}
                        textAnchor="middle"
                        {...LABEL}
                        fontSize={11}
                        fontWeight={500}
                        fill={look === 'lit' ? 'var(--shell136-gold)' : 'var(--starmap-constellation-name)'}
                      >
                        {fitName(nodeName(node), COLUMN_WIDTH * camera.scale)}
                        <title>{nodeName(node)}</title>
                      </text>
                    )}
                  </g>
                )
              })}
            </g>

            <HorizonLayer nodes={layout.nodes} at={at} named={named} language={language} scale={camera.scale} opacityOf={laneOpacity} label={LABEL} radius={radius} />

            {route && scene && <RouteMarks route={route} scene={scene} glyph={glyphAt} radius={radius} />}

            <PlanetHorizon subjectId={subjectId} width={viewport.width} height={viewport.height} />
          </svg>
        )}
        {camera && viewport && (
          <NodeButtons nodes={layout.nodes} opened={openZoneIds} at={at} viewport={viewport} language={language} onActivate={activate} />
        )}
        {scene && <RouteEdgeLabels scene={scene} onGo={goTo} />}
        {scene && selectedNode?.kind === 'horizon' && (
          <HorizonCard
            rect={scene.card.rect}
            chapterId={selectedNode.id}
            name={nodeName(selectedNode)}
            subjectName={subjectName(selectedNode.subjectId)}
            dependsOn={dependsOnNames(selectedNode.id)}
            onClose={() => selectZone(null)}
          />
        )}
        {scene && selectedNode?.kind === 'zone' && selectedProgress && route && (
          <ZoneCard
            rect={scene.card.rect}
            name={nodeName(selectedNode)}
            subject={subjectName(selectedNode.subjectId)}
            lit={selectedProgress.lit}
            total={selectedProgress.total}
            upCount={route.up.length}
            downCount={route.endpoints.length}
            onClose={() => selectZone(null)}
          >
            {onEnter && (
              <Button
                type="button"
                variant="onSky"
                size="regular"
                fullWidth
                data-zone-enter={selectedNode.id}
                onClick={() => enter(selectedNode.id)}
                className="starmap-gold mt-auto"
              >
                {t('learningNetwork.zone.open')}
              </Button>
            )}
          </ZoneCard>
        )}
        {/* Open and close a root fold (#832): a real button over each fold's cluster. */}
        {camera &&
          viewport &&
          layout.folds.map((fold) => {
            const p = at(fold.position)
            const open = openFolds.has(fold.id)
            const label = open
              ? t('learningNetwork.hideRoots', { subject: subjectName(fold.subjectId) })
              : t('learningNetwork.showRoots', { subject: subjectName(fold.subjectId), count: fold.zoneIds.length })
            return (
              <button
                key={fold.id}
                type="button"
                data-fold-toggle={fold.id}
                aria-expanded={open}
                aria-label={label}
                title={label}
                onClick={() => toggleFold(fold.id)}
                style={{ left: p.x - 20, top: p.y - 20, opacity: laneOpacity(fold.subjectId) }}
                className="absolute flex size-10 items-start justify-end rounded-full bg-transparent p-0 text-[13px] leading-none font-bold text-[color:var(--on-sky-text)] focus-visible:outline-2 focus-visible:outline-[color:var(--accent-on-sky)]"
              >
                <span aria-hidden="true" className="starmap-flat flex size-4 items-center justify-center rounded-full text-[12px]">
                  {open ? '−' : '+'}
                </span>
              </button>
            )
          })}
      </div>

      {/* The star map's top line, and a slot under it for a panel over the network (#834). */}
      {viewport && <div inert={covered}>{shell?.(shellControls)}</div>}
      {aside && (
        <div
          data-learning-network-aside
          className="pointer-events-none absolute inset-x-0 [&>*]:pointer-events-auto"
          style={{ top: phone ? SHELL_TOP.phone : SHELL_TOP.wide, bottom: SHELL_BOTTOM }}
        >
          {aside}
        </div>
      )}

      {overlay}
      <p id="learning-network-help" className="sr-only">
        {t('learningNetwork.help')}
      </p>
      {/* What the picture shows, for a screen reader: the zones in view, by subject. */}
      <div className="sr-only">
        {layout.lanes.map((lane) => {
          const inView = viewNodes.filter((node) => node.subjectId === lane.subjectId)
          const fold = layout.folds.find((candidate) => candidate.subjectId === lane.subjectId)
          return (
            <section key={lane.subjectId} aria-label={subjectName(lane.subjectId)}>
              {fold && <p>{t('learningNetwork.rootFold', { count: fold.zoneIds.length })}</p>}
              {fold && openFolds.has(fold.id) && (
                <ul>
                  {openRootNodes
                    .filter((node) => node.subjectId === lane.subjectId)
                    .map((node) => (
                      <li key={node.id}>{t(rootStandingOf(node)?.standing === 'lit' ? 'learningNetwork.rootLit' : 'learningNetwork.rootPresumed', { name: nodeName(node) })}</li>
                    ))}
                </ul>
              )}
              <ul>
                {inView.map((node) => {
                  const gap = node.band === 'root' ? evidenceText(node) : ''
                  return (
                    <li key={node.id}>
                      <button type="button" aria-pressed={selectedId === node.id} onClick={() => selectZone(selectedId === node.id ? null : node.id)}>
                        {t('learningNetwork.zoneProgress', { name: nodeName(node), lit: node.litCount, total: node.starCount })}
                      </button>
                      {gap && ` ${t('learningNetwork.rootGap', { name: nodeName(node), evidence: gap })}`}
                    </li>
                  )
                })}
              </ul>
            </section>
          )
        })}
      </div>
    </section>
  )
}
