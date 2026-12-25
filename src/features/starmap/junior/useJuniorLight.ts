/*
 * The light along the primary tier's path (#904): the same light as on the
 * star map's routes (`motion/lightFlow.ts`), once along the whole path, then
 * now and then on to the constellation being learned. Under reduced motion
 * nothing runs: a small arrow stands on each stretch.
 */
import { useEffect, useRef, type RefObject } from 'react'
import type { JuniorMapPlan } from '@/features/starmap/junior/juniorMapLayout'
import { createLightFlow, drawRouteArrows, type LightFlow } from '@/motion'

export function useJuniorLight(
  canvas: RefObject<HTMLCanvasElement | null>,
  plan: JuniorMapPlan,
  /** `current`: the stop the light goes to; -1 for none. `held`: it waits (out of sight, or something else is playing). */
  { width, height, current, still, held }: { width: number; height: number; current: number; still: boolean; held: boolean },
): void {
  const light = useRef<LightFlow | null>(null)
  const laid = useRef(plan)
  useEffect(() => {
    laid.current = plan
  }, [plan])
  useEffect(() => {
    const element = canvas.current
    const ctx = element?.getContext('2d')
    if (!element || !ctx || width === 0 || height === 0) return
    const ratio = Math.min(2, window.devicePixelRatio || 1)
    element.width = Math.round(width * ratio)
    element.height = Math.round(height * ratio)
    const style = getComputedStyle(element)
    const ink = { core: style.getPropertyValue('--starmap-flow').trim(), glow: style.getPropertyValue('--starmap-ice').trim() }
    const clear = () => {
      ctx.setTransform(ratio, 0, 0, ratio, 0, 0)
      ctx.clearRect(0, 0, width, height)
    }
    clear()
    if (still) {
      drawRouteArrows(ctx, plan.legs, () => ink.core, { scale: 1.6 })
      return
    }
    const flow = (light.current ??= createLightFlow('guide'))
    let handle: number | null = null
    const frame = (now: number) => {
      const { legs, stops } = laid.current
      const more = flow.step(now, !held)
      flow.lay({ legs, current, stops: stops.map(({ x, y, r }) => ({ x, y, r, ring: true })) })
      clear()
      flow.draw(ctx, { ink, scale: 1.3 })
      handle = more ? requestAnimationFrame(frame) : null
    }
    handle = requestAnimationFrame(frame)
    return () => {
      if (handle !== null) cancelAnimationFrame(handle)
    }
  }, [canvas, plan, width, height, current, still, held])
}
