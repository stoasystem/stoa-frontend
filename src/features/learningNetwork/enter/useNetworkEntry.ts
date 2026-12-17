/*
 * Entering and leaving a node of the learning network (#831), for the page.
 *
 * - A zone is entered by a new history entry with `zone=<id>` in the address
 *   (`zoneAddress.ts`) and the camera of the moment in its state. The network
 *   stays mounted under the zone, so going back simply uncovers it; if it was
 *   unmounted on the way (zone -> chapter -> back), it is mounted again with
 *   the camera the zone entry carries.
 * - Leaving: one step back when the zone was entered from the network here;
 *   opened from a link (shared, or the chapter's "back"), a new entry for the
 *   network, with the camera if the entry has one.
 * - A horizon chapter cannot be entered; clicking it opens its card, held
 *   here and not in the address (it is a glance, not a place).
 */
import { useCallback, useMemo, useState } from 'react'
import { useLocation, useNavigate, useSearchParams } from 'react-router-dom'
import {
  enteredZoneOf,
  networkHref,
  networkStateOf,
  zoneHref,
  type NetworkHistoryState,
} from '@/features/learningNetwork/enter/zoneAddress'
import type { Camera } from '@/features/learningNetwork/view/camera'

export function useNetworkEntry() {
  const location = useLocation()
  const navigate = useNavigate()
  const [search] = useSearchParams()
  const zoneId = enteredZoneOf(search)
  // Once per history entry: the camera must keep its identity, or the view would put it back on every render.
  const { networkCamera, fromNetwork } = useMemo(() => networkStateOf(location.state), [location.state])
  const [horizonId, setHorizonId] = useState<string | null>(null)

  const enterZone = useCallback(
    (id: string, camera: Camera | null) => {
      setHorizonId(null)
      const state: NetworkHistoryState = { fromNetwork: true, ...(camera ? { networkCamera: camera } : {}) }
      navigate(zoneHref(location.pathname, search, id), { state })
    },
    [navigate, location.pathname, search],
  )

  const leaveZone = useCallback(() => {
    if (fromNetwork) {
      navigate(-1)
      return
    }
    const state: NetworkHistoryState = networkCamera ? { networkCamera } : {}
    navigate(networkHref(location.pathname, search), { state })
  }, [fromNetwork, networkCamera, navigate, location.pathname, search])

  return {
    zoneId,
    /** The camera to put back, when this history entry carries one. */
    savedCamera: networkCamera,
    enterZone,
    leaveZone,
    horizonId: zoneId ? null : horizonId,
    openHorizon: setHorizonId,
    closeHorizon: useCallback(() => setHorizonId(null), []),
  }
}
