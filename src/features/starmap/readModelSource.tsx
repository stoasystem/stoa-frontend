/*
 * The production star map source (#48): the sky the backend read model returns.
 *
 * `starMapSource.ts` left the application on `emptyStarMapSource` so no demo
 * data could reach a production bundle (#131). This is what replaces it: the
 * same seam, fed by `GET /practice/knowledge-map` (stoa-backend#59).
 *
 * `StarMapSource.read` has to be pure and synchronous - a new source object is
 * how the view learns the states changed - so the request lives in a query
 * here and `read` only projects whatever that query has already resolved.
 * While it is loading, or if it fails, `read` gives the empty sky, and
 * `status` says which of the two it is (#329): the route draws a skeleton
 * while the sky is on the wire, an error with a retry when it could not be
 * read, and "your star map is on its way" only for a sky that came back empty.
 *
 * `demo` stays false. The Demo notice belongs to the design preview and the
 * bench; a student looking at their own knowledge points is not looking at a
 * demonstration.
 *
 * The sky comes in two layers (#503): a skeleton of every star without its
 * small stars, and the few stars around one in full
 * (`hooks/practice/useKnowledgeMapStars.ts`). The map says what it is on
 * (`focus`): the source reads the stars around that star, or around where the
 * student last practised in the galaxy in focus, always in that star's own
 * galaxy -- one read at a time, the one the map is on. A star it already has
 * in the language on screen is not read again. Their small stars are laid
 * onto the skeleton's stars; a star still without them says so
 * (`skillsKnown: false`, or `skillsFailed` with a retry) rather than drawn as
 * a star with none. A backend before stoa-backend#127 sends the sky in full
 * and is asked for nothing more.
 *
 * On a return visit the sky is drawn at once from the last one this browser
 * kept for the account (#757, `lib/skyCache.ts`) while the skeleton is read
 * again; the source says so (`provisional`) and the route decides nothing on
 * it. The cache never enters the query: the chapter (#368) and the lighting
 * moment read the query, so they only ever see the server's answer. When it
 * comes, every array that did not change is the cached one (`keepUnchanged`),
 * so the placement below is the same one and the engine keeps its scene: no
 * flight, no names fading in again; only what changed is drawn anew. The
 * stars around one are read at the same time as the skeleton when the galaxy
 * is known -- from the route, or from the cached sky -- not after it.
 */
import type { StarMapRequest } from '@/features/starmap/starMapSource'
import type { Nebula, Star, StarMap } from '@/features/starmap/model/starMap'
import { layoutConstellationSky } from '@/features/starmap/constellation/layoutConstellationSky'
import type { ConstellationFigure } from '@/features/starmap/constellation/constellationTypes'
import type { StarDetails } from '@/hooks/practice/useKnowledgeMapStars'
import { provideProjection } from '@/features/starmap/readModelSourceProvider'
import type { KnowledgeMapResponse } from '@/types/practice'
import type { SupportedLanguage } from '@/i18n/languages'

// The provider and the kept sky live beside this, light, so the router does not
// carry the constellations (#984); they are still imported from here.
export { KnowledgeMapSourceProvider, keepUnchanged } from '@/features/starmap/readModelSourceProvider'

/**
 * One seed for every sky, so a student's map keeps its arrangement between
 * visits and between devices.
 */
const LAYOUT_SEED = 116

/**
 * Place the sky as star clusters (#747, ADR 0007): each subject's topics
 * gathered into a few large clusters (`route/clusters.ts`), each cluster one
 * nebula on the map, its stars from left to right along its learning route
 * (`route/clusteredSky.ts`). Not the coordinates the read model sends.
 *
 * The backend derives `(x, y)` deterministically from identifiers as a
 * stand-in for the offline layout (stoa-backend#60). Passed straight through,
 * that put every nebula on one thin horizontal band and the student landed
 * zoomed into a single star with the rest of their subject off-screen -
 * measured on production: 1 of 10 knowledge points visible.
 *
 * The stars' `nebulaId` becomes their cluster's, and the nebulae are the
 * clusters, named in the language on screen; the layout does not look at the
 * learning state, so the same sky always gives the same picture.
 */
function placed(sky: KnowledgeMapResponse, language: SupportedLanguage): { nebulae: Nebula[]; stars: Star[]; figures: ConstellationFigure[] } {
  // 卡 136：天区仍是星团，坐标换成真实星座（constellation/layoutConstellationSky.ts）。
  return layoutConstellationSky(
    {
      subject: { subjectId: sky.subjectId, name: '' },
      subjects: sky.galaxies,
      nebulae: sky.nebulae,
      stars: sky.stars.map((star) => asStar(star, sky)),
      prerequisites: sky.prerequisites,
    },
    language,
    { seed: LAYOUT_SEED },
  )
}

/**
 * A star of the read model as the map reads it. In the gap between two
 * deploys a backend from before ADR 0004 still says `locked`, and leaves out
 * `unlitPrerequisiteIds` (stoa-backend#125): such a star is ready, with its
 * unlit prerequisites worked out from the edges, so it opens like any other
 * and nothing breaks.
 */
function asStar(star: KnowledgeMapResponse['stars'][number], sky: KnowledgeMapResponse): Star {
  return { ...star, state: star.state === 'locked' ? 'ready' : star.state, unlitPrerequisiteIds: unlitPrerequisiteIdsOf(star, sky) }
}

/** A star's prerequisites not lit yet: as the backend sends them, else worked out from the edges (see `asStar`). */
export function unlitPrerequisiteIdsOf(
  star: KnowledgeMapResponse['stars'][number],
  sky: Pick<KnowledgeMapResponse, 'stars' | 'prerequisites'>,
): string[] {
  if (star.unlitPrerequisiteIds) return star.unlitPrerequisiteIds
  if (star.state === 'lit') return []
  return sky.prerequisites
    .filter((edge) => edge.to === star.unitId)
    .map((edge) => edge.from)
    .filter((unitId) => sky.stars.some((candidate) => candidate.unitId === unitId && candidate.state !== 'lit'))
}

type Placement = {
  galaxies: KnowledgeMapResponse['galaxies']
  nebulae: KnowledgeMapResponse['nebulae']
  prerequisites: KnowledgeMapResponse['prerequisites']
  language: SupportedLanguage
  /** The star clusters, one nebula each (#747). */
  clusters: Nebula[]
  stars: Star[]
  figures: ConstellationFigure[]
  subjects: KnowledgeMapResponse['galaxies']
}

/**
 * One placement per sky (#329). `read` runs again for every galaxy in focus
 * and every acknowledged lighting, which hands over a new response with the
 * same arrays. Laid out afresh each time, the stars came back as new objects,
 * and the engine, which keeps its scene only while the arrays are the same
 * ones, rebuilt it: names blinked and a drag in progress was dropped. So the
 * placement is kept per stars array, and reused while the galaxies, nebulae
 * and prerequisites beside it are the ones it was made from.
 */
const placements = new WeakMap<KnowledgeMapResponse['stars'], Placement>()

function placement(sky: KnowledgeMapResponse, language: SupportedLanguage): Placement {
  const known = placements.get(sky.stars)
  if (known && known.galaxies === sky.galaxies && known.nebulae === sky.nebulae && known.prerequisites === sky.prerequisites && known.language === language) {
    return known
  }
  // A subject with no knowledge points has no galaxy to fly to: listed in
  // the switcher, a click on it flew to the first galaxy and the route was
  // put back there at rest (#329).
  const subjectOf = new Map(sky.nebulae.map((nebula) => [nebula.topicId, nebula.subjectId]))
  const withStars = new Set(sky.stars.map((star) => subjectOf.get(star.nebulaId)))
  const { nebulae: clusters, stars, figures } = placed(sky, language)
  const made = {
    galaxies: sky.galaxies,
    nebulae: sky.nebulae,
    prerequisites: sky.prerequisites,
    language,
    clusters,
    stars,
    figures,
    subjects: sky.galaxies.filter((galaxy) => withStars.has(galaxy.subjectId)),
  }
  placements.set(sky.stars, made)
  return made
}

/**
 * The placed stars with the small stars loaded so far laid on (#503). A star
 * whose small stars did not change is the same object, and when none changed
 * the array is the same one: a read that brought nothing new must not make
 * the engine build its scene again, which would drop a drag in progress and
 * fade every name anew.
 */
const detailed = new WeakMap<Star[], { details: StarDetails; failed: string | null; stars: StarMap['stars'] }>()

function withDetails(
  placedStars: Star[],
  skeleton: boolean,
  details: StarDetails,
  failed: string | null,
): StarMap['stars'] {
  if (!skeleton) return placedStars
  const known = detailed.get(placedStars)
  if (known && known.details === details && known.failed === failed) return known.stars
  let changed = !known
  const stars = placedStars.map((star, index) => {
    const full = details.get(star.unitId)
    const skillsFailed = !full && star.unitId === failed
    const before = known?.stars[index]
    const same = full
      ? before?.skillsKnown === true && before.skills === full.skills
      : before?.skillsKnown === false && Boolean(before.skillsFailed) === skillsFailed
    if (before && same) return before
    changed = true
    if (full) return { ...star, skills: full.skills, skillsKnown: true }
    return { ...star, skillsKnown: false, ...(skillsFailed ? { skillsFailed: true } : {}) }
  })
  const kept = changed ? stars : known!.stars
  detailed.set(placedStars, { details, failed, stars: kept })
  return kept
}

export function projectStarMap(
  response: KnowledgeMapResponse,
  { subjectId, language }: Pick<StarMapRequest, 'subjectId' | 'language'>,
  details: StarDetails = new Map(),
  failed: string | null = null,
): StarMap {
  const { stars: placed, subjects, clusters, figures } = placement(response, language)
  const placedStars = withDetails(placed, response.view === 'skeleton', details, failed)
  const sky = { ...response, nebulae: clusters, stars: placedStars }
  const focus = subjectId || sky.subjectId
  const nebulaeOfFocus = new Set(
    sky.nebulae.filter((nebula) => nebula.subjectId === focus).map((nebula) => nebula.topicId),
  )
  const named = sky.galaxies.find((galaxy) => galaxy.subjectId === focus)
  const stars = sky.stars.filter((star) => nebulaeOfFocus.has(star.nebulaId))
  const unitIds = new Set(stars.map((star) => star.unitId))
  return {
    subject: { subjectId: focus, name: named?.name ?? '' },
    subjects,
    nebulae: sky.nebulae,
    stars: sky.stars,
    prerequisites: sky.prerequisites,
    figures,
    summary: {
      // The galaxy in focus, not the whole sky: the counts under the title
      // belong to the subject the student is looking at.
      lit: stars.filter((star) => star.state === 'lit').length,
      total: unitIds.size,
      streakDays: sky.summary.streakDays,
      score: sky.summary.score,
    },
  }
}

provideProjection(projectStarMap)
