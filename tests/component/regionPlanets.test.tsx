/*
 * Every constellation has a planet of its own, by its id: none missing, no two
 * alike, moons clear of the progress ring, and the same one on both maps.
 */
import { render } from '@testing-library/react'
import { renderToStaticMarkup } from 'react-dom/server'
import { I18nextProvider } from 'react-i18next'
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest'
import { demoKnowledgeMap } from '@/dev/preview/lighting'
import { ConstellationTree, TREE } from '@/features/starmap/components/ConstellationTree'
import { allRegions, regionsInOrder, SUBJECT_CYCLE } from '@/features/starmap/constellation/regions'
import { projectStarMap } from '@/features/starmap/readModelSource'
import { bodyShare, ringStroke } from '@/features/starmap/junior/juniorBody'
import { ENGLISH_PLANETS } from '@/features/starmap/regionPlanet/englishPlanets'
import { GERMAN_PLANETS } from '@/features/starmap/regionPlanet/germanPlanets'
import { MATH_PLANETS } from '@/features/starmap/regionPlanet/mathPlanets'
import { PHYSICS_PLANETS } from '@/features/starmap/regionPlanet/physicsPlanets'
import { MOON, regionPlanetArt, ringReach } from '@/features/starmap/regionPlanet/regionPlanetArt'
import { RegionPlanetGlyph } from '@/features/starmap/regionPlanet/RegionPlanetGlyph'
import i18n from '@/i18n'

const IDS = allRegions().map((region) => region.regionId)
const EDGE = 72

/** What is seen of it: without its name and the ids of its clips. */
const picture = (regionId: string) =>
  renderToStaticMarkup(<RegionPlanetGlyph regionId={regionId} size="48px" />)
    .replace(/ data-region-planet="[^"]*"/, '')
    .replace(/region-planet-\w+?-/g, '')

beforeAll(async () => {
  await i18n.changeLanguage('en')
})

afterEach(() => vi.restoreAllMocks())

describe('the constellations’ planets', () => {
  it('has a drawing for every constellation, and none for anything else', () => {
    const drawn = [MATH_PLANETS, ENGLISH_PLANETS, GERMAN_PLANETS, PHYSICS_PLANETS].flatMap((planets) => Object.keys(planets))
    expect(drawn.sort()).toEqual([...IDS].sort())
    expect(IDS.filter((id) => !regionPlanetArt(id))).toEqual([])
  })

  it('draws no two alike', () => {
    const seen = new Map<string, string>()
    const alike: string[] = []
    for (const id of IDS) {
      const drawn = picture(id)
      const twin = seen.get(drawn)
      if (twin) alike.push(`${twin} = ${id}`)
      seen.set(drawn, id)
    }
    expect(alike).toEqual([])
  })

  it('draws a plain moon where there is no drawing', () => {
    for (const id of ['math-not-drawn-yet', 'constructor']) {
      expect(regionPlanetArt(id)).toBeNull()
      const { container } = render(<RegionPlanetGlyph regionId={id} size="48px" />)
      expect(container.querySelector('svg')).toHaveAttribute('data-planet', 'moon')
    }
  })

  it('keeps free moons clear of the progress ring, the number and the tick, and everything in the picture', () => {
    // The progress ring's outer edge round the smallest planet, in the picture's units.
    const unit = TREE.phone.planet[0] / 40
    const progress = (TREE.phone.planet[0] + TREE.orbit + TREE.ring / 2) / unit
    let free = 0
    for (const id of IDS) {
      expect(ringReach(id), id).toBeLessThanOrEqual(EDGE)
      const { container, unmount } = render(<RegionPlanetGlyph regionId={id} size="48px" />)
      for (const moon of container.querySelectorAll('[data-planet-moon]')) {
        const [x, y] = /translate\((\S+) (\S+)\)/.exec(moon.getAttribute('transform')!)!.slice(1).map(Number)
        expect(Math.max(Math.abs(x), Math.abs(y)) + MOON.r, id).toBeLessThanOrEqual(EDGE)
        if (moon.getAttribute('data-planet-moon') !== 'free') continue
        free += 1
        expect(Math.hypot(x, y) - MOON.r, id).toBeGreaterThan(progress)
        // The number at the upper left, as `ConstellationTree` sets it on the smallest planet, in the fog.
        const r = TREE.phone.planet[0] * TREE.fogScale
        const [left, top] = [0.05, -0.2].map((over) => (-r - TREE.orbit - TREE.number * over) / (r / 40))
        expect(Math.hypot(x - left, y - top) - MOON.r, `${id}: the number`).toBeGreaterThan(TREE.number / 2 / (r / 40))
        // The tick on the upper right of the primary tier's ring, 24 px across, on the smallest learned planet.
        const least = 20.5
        const px = (least * bodyShare(id, 'learned', least, true)) / 40
        expect(Math.hypot(x - (least * Math.SQRT1_2) / px, y + (least * Math.SQRT1_2) / px) - MOON.r, `${id}: the tick`).toBeGreaterThan(12 / px)
      }
      unmount()
    }
    expect(free).toBeGreaterThan(0)
  })

  it('keeps rings, and a moon that rides one, inside the primary tier’s progress ring', () => {
    expect(ringReach('physics-throws-orbits')).toBe(63 + MOON.r)
    // The radii of the learned and the current one, on a wide screen and on a phone.
    for (const [role, r] of [['learned', 55], ['current', 117], ['learned', 28], ['current', 55]] as const) {
      for (const id of IDS) {
        const share = bodyShare(id, role, r, true)
        if (ringReach(id) > 40) expect((ringReach(id) * r * share) / 40, `${id}, ${role}, ${r}`).toBeLessThanOrEqual(r - ringStroke(role) + 1e-6)
        else expect(share, id).toBe(bodyShare('math-solids', role, r, true))
        // Not needlessly small: Saturn's rings took 0.78 before.
        if (r > 100 && id !== 'physics-throws-orbits') expect(share, id).toBeGreaterThanOrEqual(0.74 * 0.78)
      }
    }
  })

  it('keeps clip paths apart when two of the same planet share a page', () => {
    // Between them: a ring and a moon, a moon alone.
    for (const id of ['physics-throws-orbits', 'physics-forces']) {
      const { container, unmount } = render(<>{[1, 2].map((key) => <RegionPlanetGlyph key={key} regionId={id} size="48px" />)}</>)
      const ids = [...container.querySelectorAll('clipPath')].map((el) => el.id)
      expect(ids.length).toBeGreaterThan(2)
      expect(new Set(ids).size).toBe(ids.length)
      for (const el of container.querySelectorAll('[clip-path]')) expect(ids).toContain(/url\(#(.+)\)/.exec(el.getAttribute('clip-path')!)?.[1])
      unmount()
    }
  })

  // The path of the primary tier: `juniorMap904.test.tsx`.
  it.each(SUBJECT_CYCLE)('%s: each stands on the star map as its own planet', (subjectId) => {
    render(
      <I18nextProvider i18n={i18n}>
        <ConstellationTree map={projectStarMap(demoKnowledgeMap(1000), { subjectId, language: 'en' })} subjectId={subjectId} subjectName={subjectId} wide width={1280} top={0} bottom={600} reducedMotion onOpen={vi.fn()} />
      </I18nextProvider>,
    )
    for (const { regionId } of regionsInOrder(subjectId)) expect(document.querySelector(`[data-tree-node="${regionId}"] svg[data-region-planet]`)).toHaveAttribute('data-region-planet', regionId)
  })
})
