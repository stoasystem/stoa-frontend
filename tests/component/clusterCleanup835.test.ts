/*
 * #835: the old cluster code goes, nothing a student sees changes. Written before anything moved, so each step of the
 * clean-up is checked against what the map did before it:
 *
 *   - the sky the read model places (`layoutConstellationSky`: its planets, where each star is, which planet and stretch
 *     of the route it is on, the figures), as a fingerprint for every subject in two languages;
 *   - `/map/:subjectId/cluster/:clusterId`: every region is focused, every old cluster id goes where it went, `?star=`
 *     goes along, an id the sky does not have goes to the subject;
 *   - saved lighthouses: a lighthouse is a region id, shown where the sky has that planet, so every region with stars is
 *     a planet of the sky under its own id;
 *   - the chapter page's way back and a link made from a topic, for every topic.
 */
import { createHash } from 'node:crypto'
import { describe, expect, it } from 'vitest'
import { wayBackOf } from '@/features/chapter/wayBack'
import { demoClusterMap, type DemoClusterSubject } from '@/dev/demo/clusters/demoClusterMap'
import { REGIONS_137 } from '@/features/starmap/constellation/constellationSky.data'
import { layoutConstellationSky } from '@/features/starmap/constellation/layoutConstellationSky'
import { clusterFocus } from '@/features/starmap/route/clusterFocus'
import { clusterPath, pathForTarget, resolveTarget } from '@/features/starmap/view/layers'
import type { StarMap } from '@/features/starmap/model/starMap'
import type { SupportedLanguage } from '@/i18n/languages'

const SUBJECTS: DemoClusterSubject[] = ['math', 'physics', 'german', 'english']

/** The same value, numbers to nine places (a refactor may add in another order), as a short hash. */
const fingerprint = (value: unknown) =>
  createHash('sha256')
    .update(JSON.stringify(value, (_, v) => (typeof v === 'number' ? Number(v.toFixed(9)) : v)))
    .digest('hex')
    .slice(0, 16)

/** The sky as the read model gives it to the map, with the map's other fields, as the read model passes them. */
function placedSky(map: StarMap, language: SupportedLanguage) {
  const sky = layoutConstellationSky(map, language, { seed: 116 })
  return { ...map, nebulae: sky.nebulae, stars: sky.stars, figures: sky.figures }
}

/** What each sky's fingerprint was before the clean-up began (818c5c17). */
const BEFORE: Record<string, { input: string; sky: string }> = {
  'math-en': { input: 'a367402bb753c1fb', sky: '99e0c1d2270338d9' },
  'math-de': { input: 'c5bbff3eb8285522', sky: '9306334f8929cabf' },
  'physics-en': { input: 'e24b0ee7457f3926', sky: '543d2e5a249224d5' },
  'physics-de': { input: '6eddb05759bc28e4', sky: '07662a4ad2077658' },
  'german-en': { input: '004da87d159b0739', sky: '5f141517695af5e9' },
  'german-de': { input: '430a8455d0728d02', sky: 'b6720d71191137f1' },
  'english-en': { input: '2d85ad03468fafe0', sky: 'df42fbc319c750b3' },
  'english-de': { input: '4061a21a6751cd7f', sky: 'e848de1b536f650d' },
}

describe('the placed sky is what it was (#835)', () => {
  for (const subject of SUBJECTS)
    for (const language of ['en', 'de'] as const)
      it(`${subject}, ${language}`, () => {
        const map = demoClusterMap(language, subject)
        const sky = layoutConstellationSky(map, language, { seed: 116 })
        const seen = { input: fingerprint(map), sky: fingerprint({ nebulae: sky.nebulae, stars: sky.stars, figures: sky.figures }) }
        expect(seen).toEqual(BEFORE[`${subject}-${language}`])
      })
})

describe('saved lighthouses: every region with stars is a planet under its own id (#835)', () => {
  for (const subject of SUBJECTS)
    it(subject, () => {
      const map = placedSky(demoClusterMap('en', subject), 'en')
      const units = new Set(map.stars.map((star) => star.unitId))
      const withStars = REGIONS_137.filter((region) => region.units.some((unitId) => units.has(unitId))).map((region) => region.regionId)
      expect(withStars.length).toBeGreaterThan(0)
      const planets = new Set(map.nebulae.map((nebula) => nebula.topicId))
      for (const regionId of withStars) expect(planets.has(regionId), regionId).toBe(true)
      // And each listed star is on its own region's planet.
      for (const region of REGIONS_137)
        for (const unitId of region.units) if (units.has(unitId)) expect(map.stars.find((star) => star.unitId === unitId)!.nebulaId).toBe(region.regionId)
    })
})

/** Where the old cluster ids (before card 137 and #753) went before the clean-up: copied here, so moving the table cannot change it. */
const OLD_IDS: Record<string, string> = {
  numbers: 'math-counting-to-1000',
  geometry: 'math-plane-shapes',
  algebra: 'math-linear-equations',
  data: 'math-data-chance',
  'math-integers': 'math-counting-to-1000',
  'math-counting': 'math-patterns-logic',
  'math-measures': 'math-quantities',
  'math-shapes': 'math-plane-shapes',
  'math-fractions': 'math-fractions-decimals',
  'math-number-systems': 'math-rational-powers',
  'math-equations': 'math-linear-equations',
  'math-plane-geometry': 'math-plane-shapes',
  'math-lines-circles': 'math-analytic-geometry',
  'math-functions': 'math-functions-basics',
  'physics-mechanics': 'physics-forces',
  'physics-electricity': 'physics-circuits-magnetism',
  'physics-waves': 'physics-waves-sound-light',
  'german-words': 'german-word-classes',
  'german-language': 'german-vocabulary-language',
  'english-grammar': 'english-verbs',
  'english-me': 'english-me-health',
  'english-out': 'english-daily-school',
  'english-world': 'english-nature-science',
}

describe('/map/:subjectId/cluster/:clusterId (#835)', () => {
  const skies = Object.fromEntries(SUBJECTS.map((subject) => [subject, placedSky(demoClusterMap('en', subject), 'en')]))
  const subjectOf = (id: string) => SUBJECTS.find((subject) => id.startsWith(`${subject}-`)) ?? 'math'

  it('focuses every region the sky has, and the star ?star= names in it', () => {
    for (const subject of SUBJECTS) {
      const map = skies[subject]
      for (const nebula of map.nebulae) {
        expect(clusterFocus(map, nebula.topicId, null, 'en')).toEqual({ kind: 'focus', regionId: nebula.topicId, target: { layer: 'nebula', nebulaId: nebula.topicId } })
        const star = map.stars.find((s) => s.nebulaId === nebula.topicId)!
        expect(clusterFocus(map, nebula.topicId, star.unitId, 'en')).toEqual({ kind: 'focus', regionId: nebula.topicId, target: { layer: 'star', nebulaId: nebula.topicId, unitId: star.unitId } })
      }
    }
  })

  it('sends every old cluster id where it went, with ?star= to the region holding that star', () => {
    for (const [old, region] of Object.entries(OLD_IDS)) {
      const map = skies[subjectOf(region)]
      const subjectId = map.subject.subjectId
      expect(clusterFocus(map, old, null, 'en'), old).toEqual({ kind: 'redirect', to: clusterPath(subjectId, region) })
      const elsewhere = map.stars.find((s) => s.nebulaId !== region)!
      expect(clusterFocus(map, old, elsewhere.unitId, 'en'), old).toEqual({ kind: 'redirect', to: clusterPath(subjectId, elsewhere.nebulaId, elsewhere.unitId) })
    }
  })

  it('sends an id the sky does not have to the subject seen whole', () => {
    const map = skies.math
    expect(clusterFocus(map, 'no-such-region', null, 'en')).toEqual({ kind: 'redirect', to: pathForTarget(map.subject.subjectId, { layer: 'map' }) })
    expect(clusterFocus(map, 'no-such-region', map.stars[0].unitId, 'en')).toEqual({ kind: 'redirect', to: pathForTarget(map.subject.subjectId, { layer: 'map' }) })
  })
})

describe('the way back from a chapter, and a link made from a topic, for every topic (#835)', () => {
  it('is what it was', () => {
    const seen: unknown[] = []
    for (const subject of SUBJECTS)
      for (const language of ['en', 'de'] as const) {
        const map = placedSky(demoClusterMap(language, subject), language)
        // The chapter page's sky: every planet with its subject (the placed sky names it on each).
        const sky = { stars: map.stars, nebulae: map.nebulae.map((nebula) => ({ ...nebula, subjectId: nebula.subjectId ?? subject })) }
        const topics = [...new Set([...REGIONS_137.filter((r) => r.subjectId === subject).flatMap((r) => r.topics), ...map.stars.map((s) => s.topicId ?? s.nebulaId)])]
        for (const star of map.stars) seen.push(wayBackOf({ unitId: star.unitId, subjectId: subject, topicId: star.topicId ?? star.nebulaId }, sky, language))
        for (const topicId of topics) {
          seen.push(wayBackOf({ unitId: 'not-a-star', subjectId: subject, topicId }, sky, language))
          seen.push(resolveTarget(map, topicId, undefined))
        }
        seen.push(resolveTarget(map, map.stars[0].topicId ?? map.stars[0].nebulaId, map.stars[0].unitId))
      }
    expect(fingerprint(seen)).toBe(WAYS_BEFORE)
  })
})

const WAYS_BEFORE = '27eae9f8ccaff103'
