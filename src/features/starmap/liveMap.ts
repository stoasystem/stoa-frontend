/** The map on screen, for what waits until it is still (`features/guide`). */
export type LiveMap = {
  /** On a flight, or at another level already than the page around it shows. Only asked: it hurries nothing. */
  moving: () => boolean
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
