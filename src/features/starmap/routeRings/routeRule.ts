/*
 * The gold ring as the star map's rule (#787, part 1): on the whole view of a
 * sky of clusters a ring round a cluster means "this opens its learning
 * route"; no ring means free exploration. With a mouse the cluster under it
 * is ringed (thicker, glowing, breathing gently), labelled "Open learning
 * route", and the cursor turns into the route cursor below; on touch every
 * cluster keeps a faint ring and a small "Learning route" label. Zoomed in
 * past the whole view the rings fade and stars are grabbed and opened as
 * before; zoomed back out they return. `RouteRings.tsx` draws them.
 *
 * The design preview's `hoverCluster=<cluster id>` holds one cluster's ring on
 * as if the mouse were over it, for a screenshot (`src/dev/preview/main.tsx`).
 * Nothing in the app sets it.
 */

/**
 * The mouse cursor where a click opens a cluster's learning route: a gold
 * route sign in a dark disc, unlike any cursor the browser has, centred on the
 * pointer. A custom cursor always names a fallback.
 */
export const ROUTE_CURSOR =
  `url("data:image/svg+xml,${encodeURIComponent(
    '<svg xmlns="http://www.w3.org/2000/svg" width="32" height="32" viewBox="0 0 32 32">' +
      '<circle cx="16" cy="16" r="13" fill="#0A1020" fill-opacity="0.82" stroke="#F2C572" stroke-width="2"/>' +
      '<circle cx="10.5" cy="20.5" r="2.4" fill="#F2C572"/><circle cx="21.5" cy="11.5" r="2.4" fill="#F2C572"/>' +
      '<path d="M12.5 20.5h5a3 3 0 0 0 0-6h-3a3 3 0 0 1 0-6h4.5" fill="none" stroke="#FFF8EA" stroke-width="1.8" stroke-linecap="round"/>' +
      '</svg>',
  )}") 16 16, pointer`

let heldCluster: string | null = null

/** The preview's `hoverCluster`, read before the app renders: a cluster ringed as if hovered; null, none. */
export function setPreviewHeldCluster(clusterId: string | null | undefined): void {
  heldCluster = clusterId ? clusterId : null
}

/** The cluster held ringed for a screenshot, or null (always, outside the design preview). */
export function previewHeldCluster(): string | null {
  return heldCluster
}

/**
 * Where a ring's label goes (its top, CSS px): on the ring's side away from
 * the cluster's name, so it never covers it -- above the ring when the name
 * is drawn below its centre, else below.
 */
export function labelTop(ring: { y: number; r: number }, nameMidY: number | null, labelHeight: number, gap = 6): number {
  const above = nameMidY !== null && nameMidY > ring.y
  return above ? ring.y - ring.r - gap - labelHeight : ring.y + ring.r + gap
}
