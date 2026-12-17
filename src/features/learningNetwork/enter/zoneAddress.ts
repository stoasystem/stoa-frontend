/*
 * Where an entered zone lives in the address, and how the network's camera
 * survives a trip into a zone and a chapter (#831, ADR 0008 decision 1).
 *
 * Address: the network's own address plus `zone=<zoneId>`, for example
 * `/map/math?network=1&zone=math-functions`. It is shareable: opening it
 * draws the network with the zone's line over it. Leaving the zone drops the
 * parameter and keeps everything else.
 *
 * Camera: kept in the history entries, never in the address (a camera in a
 * shared link would be someone else's screen):
 *
 *   network entry   `{ networkCamera }`, written (replace) just before a zone
 *                   is entered, so going back to it puts the camera back;
 *   zone entry      `{ networkCamera, fromNetwork: true }`: its way out is
 *                   one step back; opened from a link it has no `fromNetwork`
 *                   and its way out is a new entry for the network;
 *   chapter entry   `{ networkBack: { to, name, networkCamera } }`, so the
 *                   chapter's own "back" link returns to the zone (#831), not
 *                   to the old star map's region.
 */
import type { Camera } from '@/features/learningNetwork/view/camera'

export const ZONE_PARAM = 'zone'

export type NetworkHistoryState = {
  networkCamera?: Camera
  fromNetwork?: boolean
}

/** What a chapter opened from a zone line needs to send its "back" link to that zone. */
export type NetworkBack = { to: string; name: string; networkCamera: Camera | null }

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

/** The entered zone's id, or null on the network itself. */
export function enteredZoneOf(search: URLSearchParams): string | null {
  const zoneId = search.get(ZONE_PARAM)
  return zoneId ? zoneId : null
}

function withSearch(pathname: string, search: URLSearchParams): string {
  const query = search.toString()
  return query ? `${pathname}?${query}` : pathname
}

/** The address of `zoneId` entered from the network at `pathname` + `search`. */
export function zoneHref(pathname: string, search: URLSearchParams, zoneId: string): string {
  const next = new URLSearchParams(search)
  next.set(ZONE_PARAM, zoneId)
  return withSearch(pathname, next)
}

/** The network's address, the zone left. */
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

export function networkStateOf(state: unknown): { networkCamera: Camera | null; fromNetwork: boolean } {
  if (!isRecord(state)) return { networkCamera: null, fromNetwork: false }
  return { networkCamera: cameraOf(state.networkCamera), fromNetwork: state.fromNetwork === true }
}

/** The chapter's way back to a zone line, when it was opened from one. */
export function networkBackOf(state: unknown): NetworkBack | null {
  if (!isRecord(state) || !isRecord(state.networkBack)) return null
  const { to, name, networkCamera } = state.networkBack
  // Only a path inside the app: a history entry is ours, but never follow it off site.
  if (typeof to !== 'string' || !to.startsWith('/') || to.startsWith('//') || typeof name !== 'string') return null
  return { to, name, networkCamera: cameraOf(networkCamera) }
}
