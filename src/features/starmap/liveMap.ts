import { HORIZON, horizonCircle, horizonReach } from '@/features/starmap/render/constellations'
import type { StarDrawn, StarOnScreen } from '@/features/starmap/engine/starMapEngine'

/** The map on screen, for what takes one of its stars on to another page (`features/chapter/flight`). */
export type LiveMap = {
  stage: HTMLElement
  /** Drawn, and nothing on its way any more. Asked while the map is not to be seen yet, it is brought there without its reveals. */
  settled: () => boolean
  /** On a flight, or at another level already than the page around it shows. Only asked: unlike `settled`, it hurries nothing. */
  moving: () => boolean
  where: (unitId: string) => StarOnScreen | null
  /** A picture of it as it is, with everything but this star; null if the star is not to be seen. */
  take: (unitId: string) => MapPicture | null
  /** Not to be seen for now: whole again in one more frame, and nothing moves on it until it is wanted. */
  rest: (resting: boolean) => void
}

/** The map's page, by the name a passage knows it (`usePassagePage`). */
export const MAP_PAGE = 'star-map'

/** A piece cut out of the picture, and where it was, CSS px of the stage. */
export type Piece = { canvas: HTMLCanvasElement; x: number; y: number; width: number; height: number }

/** What moves on its own is cut out of the picture as it was drawn: the star's name, and the planet it all stands over. */
export type MapPicture = {
  /** Of a constellation's ground, a copy of it instead (`regionSurface/RegionSurface.tsx`). */
  canvas: HTMLElement
  star: StarDrawn
  name: Piece | null
  planet: Piece | null
}

let live: LiveMap | null = null

export const liveMap = () => live

/** Returns the way to take it back. */
export function setLiveMap(map: LiveMap): () => void {
  live = map
  return () => {
    if (live === map) live = null
  }
}

/** Round a name's box: the outline of its letters, and the line under it that says how far the star is. */
const NAME_ROOM = { side: 4, above: 3, below: 7 }

/** The star is taken out of `source` and put back within the click, so neither is ever seen. */
export function takePicture(
  source: HTMLCanvasElement,
  stage: { width: number; height: number },
  sky: string,
  engine: { drawWithout: (unitId: string) => StarDrawn | null; redraw: () => void },
  unitId: string,
): MapPicture | null {
  if (!source.width || !source.height || !stage.width) return null
  const scale = source.width / stage.width
  const star = engine.drawWithout(unitId)
  if (!star) return null
  const canvas = document.createElement('canvas')
  canvas.width = source.width
  canvas.height = source.height
  const context = canvas.getContext('2d')
  engine.redraw()
  if (!context) return null
  context.drawImage(source, 0, 0)
  const cut = (x: number, y: number, width: number, height: number): Piece => {
    const piece = document.createElement('canvas')
    piece.width = Math.max(1, Math.round(width * scale))
    piece.height = Math.max(1, Math.round(height * scale))
    piece.getContext('2d')?.drawImage(canvas, x * scale, y * scale, piece.width, piece.height, 0, 0, piece.width, piece.height)
    return { canvas: piece, x, y, width, height }
  }
  let name: Piece | null = null
  if (star.name) {
    const x = star.name.x0 - NAME_ROOM.side
    const y = star.name.y0 - NAME_ROOM.above
    name = cut(x, y, star.name.x1 + NAME_ROOM.side - x, star.name.y1 + NAME_ROOM.below - y)
  }
  let planet: Piece | null = null
  context.fillStyle = sky
  if (star.horizon) {
    const reach = Math.ceil(horizonReach(stage.height)) + 1
    planet = cut(0, stage.height - reach, stage.width, reach)
    const { cx, cy, r } = horizonCircle(stage.width, stage.height)
    const within = (c: CanvasRenderingContext2D | null, top: number, room: number) => {
      if (!c) return
      c.beginPath()
      c.arc(cx * scale, (cy - top) * scale, (r + HORIZON.rim + room) * scale, 0, Math.PI * 2)
      c.fill()
    }
    const own = planet.canvas.getContext('2d')
    if (own) own.globalCompositeOperation = 'destination-in'
    within(own, planet.y, 0)
    within(context, 0, 1)
  }
  if (name) context.fillRect(name.x * scale, name.y * scale, name.canvas.width, name.canvas.height)
  return { canvas, star, name, planet }
}
