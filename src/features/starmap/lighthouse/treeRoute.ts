/*
 * What a route on the subject's constellation tree is made of. The routes
 * themselves: `lighthouseRoute.ts` (to a lighthouse), `fold/dependencies.ts`
 * (to the constellation picked or pointed at).
 */

/** Where a route starts when nothing it needs is folded away or reached. */
export const PLANET = '@planet'

export type RouteStep = { from: string; to: string }
