/*
 * The star map's own sky behind the network: the sky colour and its field of
 * faint stars, painted by the map's painter (`paintGalaxy`, the same seed), so
 * the two pages share one sky. It covers the page's sky surface, as the map's
 * canvas does. Painted again when the frame's size changes; it does not move
 * with the camera, like the map's.
 */
import { useLayoutEffect, useRef } from 'react'
import { readTheme } from '@/features/starmap/components/StarMapView'
import { flatInkOf } from '@/features/starmap/render/flatInk'
import { paintGalaxy } from '@/features/starmap/render/galaxy'

export function SkyField({ width, height }: { width: number; height: number }) {
  const canvas = useRef<HTMLCanvasElement>(null)
  useLayoutEffect(() => {
    const element = canvas.current
    const ctx = element?.getContext('2d')
    if (!element || !ctx || width <= 0 || height <= 0) return
    const dpr = typeof window === 'undefined' ? 1 : Math.max(1, Math.min(2, window.devicePixelRatio || 1))
    element.width = Math.round(width * dpr)
    element.height = Math.round(height * dpr)
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
    paintGalaxy(ctx, width, height, { ...readTheme(element), flat: flatInkOf(element) })
  }, [width, height])
  return <canvas ref={canvas} aria-hidden="true" data-learning-network-sky className="pointer-events-none absolute inset-0 block h-full w-full" />
}
