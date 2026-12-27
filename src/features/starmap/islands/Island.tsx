/*
 * A raised island (stoa-frontend#859): a hard shadow on the ground, a layered
 * wall whose far end is in the shade, and a top with a lit rim. Flat fills
 * and crisp edges, lit from the upper left, like the site's own planets.
 */
import { useId, useMemo, type ReactNode } from 'react'
import { band, frontEdge, moved, polygon, type Vertex } from '@/features/starmap/islands/shape'

/** CSS colours, tokens of the planet it stands on. `--isle-own-rim` and `--isle-own-layer` go before its rim and layers: gold on a learned one. */
export type IslandColours = { rim: string; top: string; wall: string; wallLayer: string; wallShade: string; shadow: string }

export type IslandProps = {
  top: readonly Vertex[]
  /** How far it rises above the ground. */
  depth: number
  colours: IslandColours
  /** On the wall, under its shade. */
  wall?: ReactNode
  /** On the top, cut off at its edge. */
  children?: ReactNode
}

export function Island({ top, depth, colours, wall, children }: IslandProps) {
  const id = useId()
  const shape = useMemo(() => {
    const edge = frontEdge(top)
    const wavy = edge.map(([x, y]): Vertex => [x, y + Math.sin(x / 19) * 2.4])
    const half = Math.max(...top.map(([x]) => x))
    const low = Math.max(...top.map(([, y]) => y)) + depth * 2
    return {
      outline: polygon(top),
      inner: polygon(moved(top, 0.975, 1, 5)),
      shadow: polygon(moved(top, 1.02, 16, depth + 13)),
      wall: band(edge, 0, depth),
      wallCut: band(edge, -2, depth),
      layers: [band(wavy, depth * 0.42, depth * 0.62), band(wavy, depth * 0.78, depth + 6)],
      shade: `M${half * 0.38} ${-low}L${half * 0.3} ${low * 0.4}L${half * 0.42} ${low * 0.65}L${half * 0.36} ${low}H${half * 2}V${-low}Z`,
    }
  }, [top, depth])
  return (
    <g>
      <defs>
        <clipPath id={`${id}top`}><path d={shape.outline} /></clipPath>
        <clipPath id={`${id}wall`}><path d={shape.wallCut} /></clipPath>
      </defs>
      <path d={shape.shadow} fill={colours.shadow} />
      <path d={shape.wall} fill={colours.wall} />
      <g clipPath={`url(#${id}wall)`}>
        {shape.layers.map((layer) => <path key={layer} d={layer} fill={`var(--isle-own-layer, ${colours.wallLayer})`} />)}
        {wall}
        <path d={shape.shade} fill={colours.wallShade} opacity={0.55} />
      </g>
      <path d={shape.outline} fill={`var(--isle-own-rim, ${colours.rim})`} />
      <g clipPath={`url(#${id}top)`}>
        <path d={shape.inner} fill={colours.top} />
        {children}
      </g>
    </g>
  )
}
