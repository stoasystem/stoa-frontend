/*
 * The learning network's camera (#829): which world point is at the middle of
 * the screen, and how many screen pixels one world unit is. Panning and
 * zooming change only this; the layout's world coordinates never move, so no
 * line can jump while zooming (ADR 0008 lesson 2).
 *
 * World `y` grows upwards (the tip of the pyramid is at the bottom); screen
 * `y` grows downwards, so `project` flips it.
 */
import type { Point } from '@/features/learningNetwork/layout/layoutNetwork'

export type Camera = { x: number; y: number; scale: number }
export type Viewport = { width: number; height: number }
export type Bounds = { minX: number; maxX: number; minY: number; maxY: number }

export const MIN_SCALE = 0.15
export const MAX_SCALE = 3
/** Screen pixels kept free around what is fitted. */
export const FIT_MARGIN = 48
/** One arrow key press, in screen pixels. */
export const KEY_PAN = 80
/** One zoom step (key or wheel notch). */
export const ZOOM_STEP = 1.25

export function clampScale(scale: number): number {
  return Math.min(MAX_SCALE, Math.max(MIN_SCALE, scale))
}

export function project(camera: Camera, viewport: Viewport, point: Point): Point {
  return {
    x: (point.x - camera.x) * camera.scale + viewport.width / 2,
    y: (camera.y - point.y) * camera.scale + viewport.height / 2,
  }
}

export function unproject(camera: Camera, viewport: Viewport, screen: Point): Point {
  return {
    x: (screen.x - viewport.width / 2) / camera.scale + camera.x,
    y: camera.y - (screen.y - viewport.height / 2) / camera.scale,
  }
}

export function boundsOf(points: readonly Point[]): Bounds | null {
  if (points.length === 0) return null
  return {
    minX: Math.min(...points.map((p) => p.x)),
    maxX: Math.max(...points.map((p) => p.x)),
    minY: Math.min(...points.map((p) => p.y)),
    maxY: Math.max(...points.map((p) => p.y)),
  }
}

export type Insets = { top: number; right: number; bottom: number; left: number }

const NO_INSETS: Insets = { top: 0, right: 0, bottom: 0, left: 0 }

/**
 * The camera that shows `bounds` whole within the scale limits, centred in
 * the viewport less `insets` (screen pixels kept free, e.g. under a toolbar).
 */
export function fitCamera(bounds: Bounds, viewport: Viewport, insets: Insets = NO_INSETS): Camera {
  const width = Math.max(1, viewport.width - insets.left - insets.right - 2 * FIT_MARGIN)
  const height = Math.max(1, viewport.height - insets.top - insets.bottom - 2 * FIT_MARGIN)
  const spanX = Math.max(1, bounds.maxX - bounds.minX)
  const spanY = Math.max(1, bounds.maxY - bounds.minY)
  const scale = clampScale(Math.min(width / spanX, height / spanY))
  // The free area's centre, as an offset from the viewport's centre.
  const offsetX = (insets.left - insets.right) / 2
  const offsetY = (insets.top - insets.bottom) / 2
  return {
    x: (bounds.minX + bounds.maxX) / 2 - offsetX / scale,
    y: (bounds.minY + bounds.maxY) / 2 + offsetY / scale,
    scale,
  }
}

/** Move the picture by a screen-pixel offset (drag right: the picture moves right). */
export function panBy(camera: Camera, dx: number, dy: number): Camera {
  return { ...camera, x: camera.x - dx / camera.scale, y: camera.y + dy / camera.scale }
}

/** Zoom by `factor`, keeping the world point under `anchor` (screen) where it is. */
export function zoomAt(camera: Camera, viewport: Viewport, factor: number, anchor: Point): Camera {
  const scale = clampScale(camera.scale * factor)
  const world = unproject(camera, viewport, anchor)
  return {
    scale,
    x: world.x - (anchor.x - viewport.width / 2) / scale,
    y: world.y + (anchor.y - viewport.height / 2) / scale,
  }
}
