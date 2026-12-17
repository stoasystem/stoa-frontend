/*
 * Tapping a node of the learning network (#830, shared with #831).
 *
 * The frame captures the pointer to pan, so a node never gets its own click:
 * a tap is a pointer that goes down and up again within `TAP_SLOP` pixels,
 * with no second finger. It reports the node under where it went down -- a
 * `[data-zone]` glyph, a horizon chapter's `[data-horizon]`, or the node's
 * transparent button `[data-network-node]` (#831) -- or null for empty sky.
 * This is the one pointer hook of the network: selecting (#830) and entering
 * (#831: a second tap on the selected zone) both start from `onTap`.
 */
import { useRef, type PointerEvent } from 'react'

export const TAP_SLOP = 6

export function zoneIdAt(target: EventTarget | null): string | null {
  if (!(target instanceof Element)) return null
  const node = target.closest('[data-network-node], [data-zone], [data-horizon]')
  if (!node) return null
  return node.getAttribute('data-network-node') ?? node.getAttribute('data-zone') ?? node.getAttribute('data-horizon')
}

export function useZoneTap(onTap: (zoneId: string | null) => void) {
  const down = useRef(new Map<number, { x: number; y: number; zoneId: string | null }>())
  const spoiled = useRef(false)
  return {
    onDown(event: PointerEvent) {
      if (down.current.size > 0) spoiled.current = true
      else spoiled.current = false
      down.current.set(event.pointerId, { x: event.clientX, y: event.clientY, zoneId: zoneIdAt(event.target) })
    },
    onMove(event: PointerEvent) {
      const start = down.current.get(event.pointerId)
      if (start && Math.hypot(event.clientX - start.x, event.clientY - start.y) > TAP_SLOP) spoiled.current = true
    },
    onUp(event: PointerEvent, cancelled = false) {
      const start = down.current.get(event.pointerId)
      down.current.delete(event.pointerId)
      if (!start || cancelled || spoiled.current) return
      if (Math.hypot(event.clientX - start.x, event.clientY - start.y) > TAP_SLOP) return
      onTap(start.zoneId)
    },
  }
}
