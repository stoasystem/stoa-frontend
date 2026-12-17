/*
 * Which targets Murmi may suggest, and the routes the set lighthouses keep
 * (#834).
 *
 * A route is fixed when its lighthouse is set (as in the design sample):
 * worked out from what is lit at that moment and kept in this browser, so as
 * the student lights zones along it those segments turn gold instead of the
 * route moving on ahead of them. A kept route that no longer fits the
 * network (zones renamed, relations changed), or none kept at all (set on
 * another device), is worked out again from now.
 */
import { useEffect, useMemo } from 'react'
import type { NetworkLayout } from '@/features/learningNetwork/layout/layoutNetwork'
import { isNodeLit, lighthouseRoute, routeFits } from '@/features/learningNetwork/lighthouse/lighthouseRoute'

/**
 * Zones and horizon chapters outside the student's view (under the nebula,
 * or on the horizon), not lit, not already lighthouses: the same list
 * stoa-backend#756 builds on the server.
 */
export function lighthouseCandidates(layout: NetworkLayout, lighthouses: readonly string[]): string[] {
  return layout.nodes
    .filter((node) => (node.band === 'cloud' || node.kind === 'horizon') && !node.folded && !isNodeLit(node) && !lighthouses.includes(node.id))
    .map((node) => node.id)
}

/**
 * Which recommended ids the panel accepts: any zone or horizon chapter drawn
 * on this network that is not already a lighthouse. Looser than
 * `lighthouseCandidates` on purpose: the server has already checked every id
 * against its own list, and its "outside the view" can differ from our bands
 * (a student with no school year sees every zone as a candidate there, while
 * the layout clouds only zones without years).
 */
export function lighthouseTargets(layout: NetworkLayout, lighthouses: readonly string[]): string[] {
  return layout.nodes.filter((node) => !node.folded && !lighthouses.includes(node.id)).map((node) => node.id)
}

export const ROUTES_KEY = 'stoa:learning-network:lighthouse-routes'

type Kept = Record<string, string[]>

function readKept(): Kept {
  try {
    const raw = window.localStorage.getItem(ROUTES_KEY)
    const parsed: unknown = raw ? JSON.parse(raw) : {}
    if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) return {}
    const out: Kept = {}
    for (const [id, route] of Object.entries(parsed)) {
      if (Array.isArray(route) && route.every((step) => typeof step === 'string')) out[id] = route as string[]
    }
    return out
  } catch {
    return {}
  }
}

function writeKept(kept: Kept) {
  try {
    window.localStorage.setItem(ROUTES_KEY, JSON.stringify(kept))
  } catch {
    // Private mode or full: the routes are worked out again next time.
  }
}

/** Forget a lighthouse's kept route, so setting it again starts from where the student is then. */
export function forgetRoute(id: string) {
  const kept = readKept()
  delete kept[id]
  writeKept(kept)
}

/** Each lighthouse's route, kept or worked out now; lighthouses the network does not have get none. */
export function useLighthouseRoutes(layout: NetworkLayout, lighthouses: readonly string[]): Map<string, string[]> {
  const key = lighthouses.join('|')
  const routes = useMemo(() => {
    const kept = readKept()
    const out = new Map<string, string[]>()
    for (const id of key ? key.split('|') : []) {
      const route = kept[id] && routeFits(layout, id, kept[id]) ? kept[id] : lighthouseRoute(layout, id)
      if (route) out.set(id, route)
    }
    return out
  }, [layout, key])
  useEffect(() => {
    writeKept(Object.fromEntries(routes))
  }, [routes])
  return routes
}
