/*
 * Draws the learning network's layout (#828) read only (#829, ADR 0008).
 *
 * Everything is placed by projecting the layout's world coordinates through
 * one camera (`camera.ts`); dragging, the wheel, a pinch, the keys and the
 * zoom buttons change the camera and nothing else. Lines get their screen
 * position from the same projection, so a root trunk keeps its shape at every
 * zoom (ADR 0008 lesson 2). Glyphs and names keep their screen size.
 *
 * What is drawn, bottom to top:
 *   lanes      a faint column per subject, its planet and name underneath;
 *   cloud      zones too far ahead: a dim dot under a soft haze, no name;
 *   lines      root trunks, then the skeleton's dependency lines, then its
 *              anchors (dashed) -- neutral colour, gold only for what is lit;
 *   root fold  one cluster per lane under it, with its count; a button on it
 *              opens it, showing its zones in place as presumed (#832);
 *   nodes      view zones and root gaps with the product's star glyphs, a
 *              gap inside a broken ring (`rootGlyphs.tsx`); names within the
 *              budget (#828).
 *
 * Selecting a zone (#830, `route/`): a tap (`useZoneTap`) selects it, its
 * route and names are drawn over the network, its card avoids the route;
 * empty sky, the card's close button or Escape ends the selection. A root gap
 * and a zone of an opened root fold (#832) are selected the same way.
 *
 * Entering a zone (#831, `enter/`) comes after selecting it: the card's
 * "enter" button, a second tap on the selected zone, or Enter (on a focused
 * node, or on the frame while a zone is selected) ask the page to enter it
 * (`onEnter`). A horizon chapter is selected like a zone, its card in the
 * zone card's place; it is never entered. Every pointer goes through the one
 * tap hook; the nodes' own buttons answer only the keys (`NodeButtons`).
 *
 * The only thing that moves by itself is the light on a math <-> physics
 * line, and it holds still under reduced motion.
 */
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type KeyboardEvent, type PointerEvent, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import type { NetworkLayout, NetworkNode, Point } from '@/features/learningNetwork/layout/layoutNetwork'
import { COLUMN_WIDTH, ROW_HEIGHT } from '@/features/learningNetwork/layout/layoutNetwork'
import type { NetworkZone } from '@/features/learningNetwork/layout/networkInput'
import { HorizonCard } from '@/features/learningNetwork/enter/HorizonCard'
import { HorizonLayer } from '@/features/learningNetwork/enter/HorizonLayer'
import { NodeButtons } from '@/features/learningNetwork/enter/NodeButtons'
import { zoneProgress } from '@/features/learningNetwork/networkSource'
import { fitName } from '@/features/learningNetwork/view/names'
import { cameraForSelection, HORIZON_CARD_HEIGHT, PHONE_WIDTH, routeScene, type Dock } from '@/features/learningNetwork/route/routeScene'
import { RouteEdgeLabels, RouteLines, RouteMarks } from '@/features/learningNetwork/route/RouteLayer'
import { routeOf, selectableIds } from '@/features/learningNetwork/route/selectionRoute'
import { ZoneCard } from '@/features/learningNetwork/route/ZoneCard'
import { useZoneTap } from '@/features/learningNetwork/view/useZoneTap'
import { GapRing, PresumedGlyph, zoneRootStanding } from '@/features/learningNetwork/view/rootGlyphs'
import type { RootStarStanding } from '@/features/learningNetwork/rootFold'
import {
  boundsOf,
  fitCamera,
  KEY_PAN,
  panBy,
  project,
  ZOOM_STEP,
  zoomAt,
  type Bounds,
  type Camera,
  type Viewport,
} from '@/features/learningNetwork/view/camera'
import { PLANET_ART } from '@/features/solarSystem/planetArt'
import { planetOrMoon } from '@/features/solarSystem/subjectPlanet'
import { StarGlyph } from '@/features/starmap/components/StarGlyph'
import { usePrefersReducedMotion } from '@/features/starmap/motion/usePrefersReducedMotion'
import type { StarLook } from '@/features/starmap/model/starMap'
import type { SupportedLanguage } from '@/i18n/languages'
import type { KnowledgeMapStar } from '@/types/practice'

const GLYPH_SIZE = 22
const PLANET_RADIUS = 14
/** Where a lane's planet sits, below its root fold, in world units. */
const PLANET_Y = -1.9 * ROW_HEIGHT
/** A cloud zone's haze radius, in world units. */
const HAZE_RADIUS = 80
/** Lanes other than the subject's are drawn quieter. */
const OTHER_LANE_OPACITY = 0.55
/** Names get a dark halo so a line under them does not cut through. */
const LABEL = { stroke: 'var(--line-halo)', strokeWidth: 3, strokeLinejoin: 'round' as const, style: { paintOrder: 'stroke' as const }, fontFamily: 'var(--font-body)' }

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
  /** Drawn over the network (#831: an entered zone, a horizon card). */
  overlay?: ReactNode
  /** The overlay covers the whole network: keys and screen readers skip what is under it. */
  covered?: boolean
  /** Each root star's standing (#832); none means no root is a gap. */
  rootStars?: ReadonlyMap<string, RootStarStanding>
  /**
   * Where to open instead of the subject's lane (#835: a star's zone,
   * `landing/zoneLanding.ts`). Keep it stable (memoised): another value frames again.
   * A saved camera (`savedCamera`) still wins.
   */
  landing?: Bounds | null
}

const NO_ROOT_STARS: ReadonlyMap<string, RootStarStanding> = new Map()

/**
 * Screen pixels kept free when fitting: room under the network for the Ask
 * composer that floats over the bottom of the map, and for the zoom buttons.
 */
const FIT_INSETS = { top: 32, right: 64, bottom: 96, left: 32 }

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

/** The world points the first view fits: the subject's lane, without what is under the nebula. */
function focusPoints(layout: NetworkLayout, subjectId: string): Point[] {
  const lane = layout.nodes.filter((node) => node.subjectId === subjectId)
  const seen = lane.filter((node) => node.band !== 'cloud' && !node.folded)
  const points = (seen.length > 0 ? seen : lane).map((node) => node.position)
  const fold = layout.folds.find((candidate) => candidate.subjectId === subjectId)
  if (fold) points.push(fold.position)
  const laneInfo = layout.lanes.find((candidate) => candidate.subjectId === subjectId)
  if (laneInfo) points.push({ x: laneInfo.centerX, y: PLANET_Y })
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
  overlay,
  covered = false,
  landing = null,
}: Props) {
  const { t } = useTranslation('starmap')
  const frame = useRef<HTMLDivElement>(null)
  const [viewport, setViewport] = useState<Viewport | null>(null)
  const [camera, setCamera] = useState<Camera | null>(null)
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

  const fitLane = useCallback(
    (size: Viewport) => {
      const bounds = boundsOf(focusPoints(layout, subjectId))
      return bounds ? fitCamera(bounds, size, FIT_INSETS) : { x: 0, y: 0, scale: 1 }
    },
    [layout, subjectId],
  )
  // The first view: where the network lands, else the lane. The fit button always shows the lane.
  const fit = useCallback((size: Viewport) => (landing ? fitCamera(landing, size, FIT_INSETS) : fitLane(size)), [landing, fitLane])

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
  // Somewhere else to land (#835): fit again; the selection stays.
  useEffect(() => {
    setCamera(null)
  }, [landing])
  // Back from a zone (#831): the camera the history entry kept.
  useEffect(() => {
    if (savedCamera) setCamera(savedCamera)
  }, [savedCamera])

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
    if (viewport) setCamera(fitLane(viewport))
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
  const topY = Math.max(0, ...layout.nodes.map((node) => node.position.y)) + ROW_HEIGHT / 2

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
    return (
      <g transform={`translate(${(point.x - GLYPH_SIZE / 2).toFixed(1)},${(point.y - GLYPH_SIZE / 2).toFixed(1)})`}>
        <StarGlyph state={look} size={GLYPH_SIZE} progress={progress} />
      </g>
    )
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
        {camera && viewport && (
          <svg width={viewport.width} height={viewport.height} aria-hidden="true" focusable="false" className="block" data-learning-network-svg>
            <defs>
              <radialGradient id="learning-network-haze">
                <stop offset="0%" stopColor="var(--planet-glint)" stopOpacity="0.09" />
                <stop offset="60%" stopColor="var(--planet-glint)" stopOpacity="0.04" />
                <stop offset="100%" stopColor="var(--planet-glint)" stopOpacity="0" />
              </radialGradient>
            </defs>

            {/* lanes */}
            {layout.lanes.map((lane) => {
              const left = at({ x: lane.centerX - lane.width / 2, y: topY })
              const right = at({ x: lane.centerX + lane.width / 2, y: PLANET_Y })
              const planet = at({ x: lane.centerX, y: PLANET_Y })
              const body = planetOrMoon(lane.subjectId)
              return (
                <g key={lane.subjectId} data-lane={lane.subjectId} opacity={laneOpacity(lane.subjectId)}>
                  <rect
                    x={left.x}
                    y={left.y}
                    width={Math.max(0, right.x - left.x)}
                    height={Math.max(0, right.y - left.y)}
                    rx={12}
                    fill="var(--on-sky-selected)"
                    opacity={lane.subjectId === subjectId ? 0.7 : 0.35}
                  />
                  <g transform={`translate(${planet.x.toFixed(1)},${planet.y.toFixed(1)}) scale(${PLANET_RADIUS / 40})`}>
                    {PLANET_ART[body](`learning-network-planet-${lane.subjectId}`)}
                  </g>
                  <text
                    x={planet.x}
                    y={planet.y + PLANET_RADIUS + 18}
                    textAnchor="middle"
                    {...LABEL}
                    fontSize={13}
                    fontWeight={700}
                    fill="var(--on-sky-text)"
                  >
                    {subjectName(lane.subjectId)}
                  </text>
                </g>
              )
            })}

            {/* cloud: zones too far ahead */}
            <g data-band="cloud">
              {cloudNodes.map((node) => {
                const p = at(node.position)
                return (
                  <g key={node.id} data-zone={node.id} opacity={laneOpacity(node.subjectId)}>
                    <circle cx={p.x} cy={p.y} r={HAZE_RADIUS * camera.scale} fill="url(#learning-network-haze)" />
                    <circle cx={p.x} cy={p.y} r={2} fill="var(--starmap-star-locked)" opacity={0.7} />
                  </g>
                )
              })}
            </g>

            {/* lines */}
            <g data-lines fill="none" strokeLinecap="round" strokeLinejoin="round" opacity={route ? 0.5 : 1}>
              {layout.trunks.map((trunk) => (
                <g key={`${trunk.foldId}->${trunk.targetSubjectId}`} data-trunk={trunk.foldId} opacity={laneOpacity(trunk.targetSubjectId)}>
                  <polyline points={polyline(trunk.path.map(at))} stroke="var(--line-ready)" strokeWidth={2} opacity={0.55} />
                  {trunk.branches.map((branch) => (
                    <polyline key={branch.to} points={polyline(branch.path.map(at))} stroke="var(--line-ready)" strokeWidth={1.25} opacity={0.45} />
                  ))}
                </g>
              ))}
              {layout.skeleton
                .filter((edge) => edge.kind !== 'trunk')
                .map((edge) => {
                  const fromPoint = nodeById.get(edge.from)?.position ?? foldById.get(edge.from)?.position
                  const toNode = nodeById.get(edge.to)
                  if (!fromPoint || !toNode) return null
                  const a = at(fromPoint)
                  const b = at(toNode.position)
                  return (
                    <line
                      key={`${edge.kind}:${edge.from}->${edge.to}`}
                      data-edge={edge.kind}
                      x1={a.x}
                      y1={a.y}
                      x2={b.x}
                      y2={b.y}
                      stroke="var(--line-ready)"
                      strokeWidth={edge.kind === 'anchor' ? 1 : 1.25}
                      strokeDasharray={edge.kind === 'anchor' ? '3 5' : undefined}
                      opacity={(edge.kind === 'anchor' ? 0.35 : 0.5) * laneOpacity(toNode.subjectId)}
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
              return (
                <g key={fold.id} data-fold={fold.id} data-fold-open={openFolds.has(fold.id)} opacity={laneOpacity(fold.subjectId)}>
                  <circle cx={p.x} cy={p.y} r={17} fill="var(--starmap-star-fill)" stroke="var(--line-progress)" strokeWidth={1.5} />
                  {Array.from({ length: dots }, (_, index) => {
                    const angle = (index / dots) * 2 * Math.PI - Math.PI / 2
                    const reach = dots === 1 ? 0 : 9
                    return <circle key={index} cx={p.x + reach * Math.cos(angle)} cy={p.y + reach * Math.sin(angle)} r={2.4} fill="var(--lit)" opacity={0.85} />
                  })}
                  {named.has(fold.id) && (
                    <text x={p.x + 24} y={p.y + 4} {...LABEL} fontSize={12} fill="var(--starmap-constellation-name)">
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
                const half = GLYPH_SIZE / 2
                return (
                  <g key={node.id} data-zone={node.id} data-zone-band="root" data-zone-root={lit ? 'lit' : 'presumed'} opacity={laneOpacity(node.subjectId)}>
                    {lit ? (
                      <g transform={`translate(${(p.x - half).toFixed(1)},${(p.y - half).toFixed(1)})`}>
                        <StarGlyph state="lit" size={GLYPH_SIZE} progress={1} />
                      </g>
                    ) : (
                      <PresumedGlyph x={p.x} y={p.y} size={GLYPH_SIZE} />
                    )}
                    <text x={p.x} y={p.y + half + 12} textAnchor="middle" {...LABEL} fontSize={11} fill="var(--on-sky-text-body)">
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
                const half = GLYPH_SIZE / 2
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
                        <GapRing x={p.x} y={p.y} radius={half + 5} />
                        <title>{t('learningNetwork.rootGap', { name: nodeName(node), evidence: gap })}</title>
                      </>
                    )}
                    <g transform={`translate(${(p.x - half).toFixed(1)},${(p.y - half).toFixed(1)})`}>
                      <StarGlyph state={look} size={GLYPH_SIZE} progress={progress} />
                    </g>
                    {named.has(node.id) && (
                      <text x={p.x} y={p.y + half + 14} textAnchor="middle" {...LABEL} fontSize={12} fill="var(--starmap-constellation-name)">
                        {fitName(nodeName(node), COLUMN_WIDTH * camera.scale)}
                        <title>{nodeName(node)}</title>
                      </text>
                    )}
                  </g>
                )
              })}
            </g>

            <HorizonLayer nodes={layout.nodes} at={at} named={named} language={language} scale={camera.scale} opacityOf={laneOpacity} label={LABEL} />

            {route && scene && <RouteMarks route={route} scene={scene} glyph={glyphAt} />}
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
              <button
                type="button"
                data-zone-enter={selectedNode.id}
                onClick={() => enter(selectedNode.id)}
                className="mt-auto min-h-10 cursor-pointer rounded-full border-0 bg-[color:var(--accent-on-sky)] px-4 text-[14px] font-semibold text-[color:var(--sky)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
              >
                {t('learningNetwork.zone.open')}
              </button>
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
                <span aria-hidden="true" className="flex size-4 items-center justify-center rounded-full border border-[color:var(--sky-glass-border)] bg-[color:var(--sky-2)]">
                  {open ? '−' : '+'}
                </span>
              </button>
            )
          })}
      </div>

      <div className="pointer-events-none absolute right-3 bottom-[calc(0.75rem+var(--page-bottom-inset,0px))] flex flex-col gap-2 max-sm:bottom-[calc(6rem+var(--page-bottom-inset,0px))]" data-learning-network-zoom>
        {[
          { key: 'zoomIn', label: '+', onClick: () => zoomBy(ZOOM_STEP) },
          { key: 'zoomOut', label: '−', onClick: () => zoomBy(1 / ZOOM_STEP) },
          { key: 'fit', label: '⤢', onClick: refit },
        ].map((button) => (
          <button
            key={button.key}
            type="button"
            onClick={button.onClick}
            aria-label={t(`learningNetwork.${button.key}`)}
            title={t(`learningNetwork.${button.key}`)}
            className="pointer-events-auto flex size-10 items-center justify-center rounded-full border border-[color:var(--sky-glass-border)] bg-[color:var(--sky-2)] text-[18px] font-bold text-[color:var(--on-sky-text)]"
          >
            <span aria-hidden="true">{button.label}</span>
          </button>
        ))}
      </div>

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
