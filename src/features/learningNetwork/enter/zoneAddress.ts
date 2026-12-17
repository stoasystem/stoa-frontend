/*
 * The learning network's address and history state around entering a zone
 * (#831, ADR 0008 decision 1; since 2026-12-17 a zone opens the star map's
 * constellation view, `useNetworkEntry.ts`).
 *
 * Address: `zone=<zoneId>` on the network's address (for example
 * `/map/math?network=1&zone=math-functions`) is a link to that zone; the
 * network opens it. Leaving the network for a zone drops the parameter and
 * keeps everything else.
 *
 * History state of the network's own entry, written (replace) just before a
 * zone opens: `{ networkCamera, selectedZone }`, so the browser's back puts
 * the camera back and the zone still selected. The camera is never in the
 * address: a camera in a shared link would be someone else's screen.
 */
import type { Camera } from '@/features/learningNetwork/view/camera'

export const ZONE_PARAM = 'zone'

export type NetworkHistoryState = {
  networkCamera?: Camera
  selectedZone?: string
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

/** The zone named in the address, or null on the network itself. */
export function enteredZoneOf(search: URLSearchParams): string | null {
  const zoneId = search.get(ZONE_PARAM)
  return zoneId ? zoneId : null
}

function withSearch(pathname: string, search: URLSearchParams): string {
  const query = search.toString()
  return query ? `${pathname}?${query}` : pathname
}

/** The network's address, without a zone named. */
export function networkHref(pathname: string, search: URLSearchParams): string {
  const next = new URLSearchParams(search)
  next.delete(ZONE_PARAM)
  return withSearch(pathname, next)
}

/** A camera read back from history, or null when there is none or it is not one. */
export function cameraOf(value: unknown): Camera | null {
  if (!isRecord(value)) return null
  const { x, y, scale } = value
  return [x, y, scale].every((n) => typeof n === 'number' && Number.isFinite(n)) && (scale as number) > 0
    ? { x: x as number, y: y as number, scale: scale as number }
    : null
}

export function networkStateOf(state: unknown): { networkCamera: Camera | null; selectedZone: string | null } {
  if (!isRecord(state)) return { networkCamera: null, selectedZone: null }
  const selected = state.selectedZone
  return { networkCamera: cameraOf(state.networkCamera), selectedZone: typeof selected === 'string' && selected ? selected : null }
}
