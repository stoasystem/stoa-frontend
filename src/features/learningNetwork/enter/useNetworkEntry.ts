/*
 * Entering a zone of the learning network (#831), for the page.
 *
 * Entering opens the star map's own constellation view of that zone (the
 * user, 2026-12-17): the backend's zones are the map's constellation regions,
 * one for one (same ids, same stars in the same order), so the zone is the
 * region at `/map/:subjectId/cluster/:zoneId`, drawn by the star map
 * unchanged. The address keeps the network's own parameters (`network=1`),
 * so the constellation view's links back to the subject's map lead to the
 * network again.
 *
 * Coming back puts the network where it was, the zone still selected:
 *   - by the browser's back, from the network's history entry, which gets
 *     `{ networkCamera, selectedZone }` (replace) just before the zone opens;
 *   - by a link (the constellation view's way back), from the return kept in
 *     memory for the tab (`networkReturnStore`), read once.
 *
 * An address with `zone=<id>` (a link shared before) opens that zone the same
 * way. A horizon chapter cannot be entered: selecting it on the network shows
 * its card (#830).
 */
import { useCallback, useMemo, useState } from 'react'
import { useLocation, useNavigate, useSearchParams } from 'react-router-dom'
import { ZONE_PARAM, enteredZoneOf, networkHref, networkStateOf, type NetworkHistoryState } from '@/features/learningNetwork/enter/zoneAddress'
import type { Camera } from '@/features/learningNetwork/view/camera'
import { clusterPath } from '@/features/starmap/view/layers'
import { useNetworkReturnStore } from '@/store/networkReturnStore'

/** The constellation view of `zoneId`, keeping the network's parameters (not `zone=`). */
export function zoneSceneHref(subjectId: string, zoneId: string, search: URLSearchParams): string {
  const next = new URLSearchParams(search)
  next.delete(ZONE_PARAM)
  const query = next.toString()
  return query ? `${clusterPath(subjectId, zoneId)}?${query}` : clusterPath(subjectId, zoneId)
}

export function useNetworkEntry(subjectId: string) {
  const location = useLocation()
  const navigate = useNavigate()
  const [search] = useSearchParams()
  const sharedZone = enteredZoneOf(search)
  const save = useNetworkReturnStore((state) => state.save)
  const take = useNetworkReturnStore((state) => state.take)
  // Read once per mount: a return kept in memory is used up whether or not this entry had its own.
  const [kept] = useState(() => take(subjectId))
  // Once per history entry: the camera must keep its identity, or the view would put it back on every render.
  const fromHistory = useMemo(() => networkStateOf(location.state), [location.state])
  const savedCamera = fromHistory.networkCamera ?? kept?.camera ?? null
  const selectedZone = fromHistory.selectedZone ?? kept?.zoneId ?? null

  const enterZone = useCallback(
    (id: string, camera: Camera | null) => {
      save(subjectId, { camera, zoneId: id })
      const here: NetworkHistoryState = { selectedZone: id, ...(camera ? { networkCamera: camera } : {}) }
      navigate(networkHref(location.pathname, search), { replace: true, state: here })
      navigate(zoneSceneHref(subjectId, id, search))
    },
    [save, subjectId, navigate, location.pathname, search],
  )

  return {
    /** A zone named in the address (`zone=`): open it. */
    sharedZone,
    /** The camera to put back, when the network comes back from a zone. */
    savedCamera,
    /** The zone to select again, when the network comes back from it. */
    selectedZone,
    enterZone,
  }
}
