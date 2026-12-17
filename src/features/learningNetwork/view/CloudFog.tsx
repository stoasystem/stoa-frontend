/*
 * The cloud as fog (ADR 0008; the user, 2026-12-17: zones clearly above the
 * student's year go into a fog, as the design sample drew them). One misty
 * nebula per lane over its cloud zones, painted by the star map's own nebula
 * painter (`paintNebulaCloud`) in the lane's subject colour, as if each cloud
 * zone were a star of one nebula: brightest where they crowd, thinning out,
 * broken by dust lanes, with fine grain. Painted once per layout into a tile
 * and laid in the world, so it moves and scales with the camera.
 *
 * Without a 2D canvas (tests) nothing is painted; the zones' dim hints stay.
 */
import { useMemo } from 'react'
import { COLUMN_WIDTH, type NetworkNode, type Point } from '@/features/learningNetwork/layout/layoutNetwork'
import { CLOUD_REACH, paintNebulaCloud } from '@/features/starmap/render/galaxy'
import type { SceneData, StarMapTheme } from '@/features/starmap/render/types'
import { GALAXY_COLOURS, type Rgb } from '@/features/starmap/view/semanticZoom'

const TILE_PX = 512
/** Fog on a subject without a colour of its own: the moon's grey. */
const NO_COLOUR: Rgb = [201, 199, 192]
/** The fog's strength over the sky. */
const FOG_OPACITY = 0.6

type Fog = { subjectId: string; centre: Point; reach: number; href: string }

function paintFog(subjectId: string, nodes: readonly NetworkNode[], theme: StarMapTheme): Fog | null {
  if (typeof document === 'undefined' || nodes.length === 0) return null
  const canvas = document.createElement('canvas')
  canvas.width = TILE_PX
  canvas.height = TILE_PX
  let ctx: CanvasRenderingContext2D | null = null
  try {
    ctx = canvas.getContext('2d')
  } catch {
    return null
  }
  if (!ctx) return null
  const xs = nodes.map((node) => node.position.x)
  const ys = nodes.map((node) => node.position.y)
  const centre = { x: (Math.min(...xs) + Math.max(...xs)) / 2, y: (Math.min(...ys) + Math.max(...ys)) / 2 }
  const r = Math.max(COLUMN_WIDTH, ...nodes.map((node) => Math.hypot(node.position.x - centre.x, node.position.y - centre.y))) + COLUMN_WIDTH * 0.6
  const colour = (GALAXY_COLOURS as Record<string, { base: Rgb }>)[subjectId]?.base ?? NO_COLOUR
  // The cloud zones as the stars of one nebula, none lit: the painter needs no more of a scene than this.
  // The world's y runs up, the tile's down.
  const scene = {
    count: nodes.length,
    nebula: nodes.map(() => 0),
    mapX: xs,
    mapY: ys.map((y) => -y),
    state: nodes.map(() => 3),
    nebulae: [{ x: centre.x, y: -centre.y, r, colour }],
  } as unknown as SceneData
  paintNebulaCloud(ctx, TILE_PX, scene, 0, theme, (width, height) => {
    const brush = document.createElement('canvas')
    brush.width = width
    brush.height = height
    return brush
  })
  return { subjectId, centre, reach: r * CLOUD_REACH, href: canvas.toDataURL() }
}

type Props = {
  nodes: readonly NetworkNode[]
  at: (point: Point) => Point
  scale: number
  theme: StarMapTheme | null
  opacityOf: (subjectId: string) => number
}

export function CloudFog({ nodes, at, scale, theme, opacityOf }: Props) {
  const fogs = useMemo(() => {
    if (!theme) return []
    const bySubject = new Map<string, NetworkNode[]>()
    for (const node of nodes) bySubject.set(node.subjectId, [...(bySubject.get(node.subjectId) ?? []), node])
    return [...bySubject].map(([subjectId, members]) => paintFog(subjectId, members, theme)).filter((fog): fog is Fog => fog !== null)
  }, [nodes, theme])
  return (
    <g data-cloud-fog aria-hidden="true">
      {fogs.map((fog) => {
        const p = at(fog.centre)
        const size = 2 * fog.reach * scale
        return (
          <image
            key={fog.subjectId}
            data-fog={fog.subjectId}
            href={fog.href}
            x={p.x - size / 2}
            y={p.y - size / 2}
            width={size}
            height={size}
            opacity={FOG_OPACITY * opacityOf(fog.subjectId)}
            preserveAspectRatio="none"
          />
        )
      })}
    </g>
  )
}
