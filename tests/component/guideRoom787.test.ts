/*
 * Murmi's guide on a phone (#787): in a constellation its bubble counts as one
 * of the page's top rows or bottom controls, and the route lays itself out in
 * what is left -- every constellation of every subject, at the three steps
 * that happen there, on a tall phone and a short one. It glides there, and
 * back once the bubble has gone. The page's own measures are written out here,
 * not read from the code that frames.
 */
import { describe, expect, it } from 'vitest'
import { demoKnowledgeMap } from '@/dev/preview/lighting'
import { REGIONS_137 } from '@/features/starmap/constellation/constellationSky.data'
import { StarMapEngine } from '@/features/starmap/engine/starMapEngine'
import { projectStarMap } from '@/features/starmap/readModelSource'
import { sheetBand, type LayerTarget } from '@/features/starmap/view/layers'
import { fakeClock, recordingRenderer, THEME } from './starmapHarness'

const DATA = demoKnowledgeMap(1000)
const SUBJECTS = ['math', 'physics', 'german', 'english'] as const
/** From the stage's top: the constellation's heading with its pill, and the one row left with a star chosen. From its bottom: Ask's bar, and the star's sheet over it. */
const HEADING = 242
const TRAIL = 100
const ASK = 74
const SHEET = 162
const BUBBLE = 10 + 138 + 10
/** Of a star, from its middle. */
const GLYPH = 12

const STEPS = [
  { step: 'light', chosen: false, guide: { top: HEADING, bottom: ASK + BUBBLE } },
  { step: 'star', chosen: true, guide: { top: TRAIL, bottom: SHEET + BUBBLE } },
  { step: 'back', chosen: true, guide: { top: TRAIL + BUBBLE, bottom: SHEET } },
] as const
/** The stage: the window less the page's header. */
const SIZES = [
  { width: 390, height: 788 },
  { width: 375, height: 611 },
] as const

const regions = SUBJECTS.flatMap((subjectId) => {
  const map = projectStarMap(DATA, { subjectId, language: 'en' })
  return REGIONS_137.filter((region) => region.subjectId === subjectId)
    .map(({ regionId }) => ({ map, regionId, stars: map.stars.filter((star) => star.nebulaId === regionId).map((star) => star.unitId) }))
    .filter(({ stars }) => stars.length > 0)
})

function phone(size: (typeof SIZES)[number], region: (typeof regions)[number], target: LayerTarget, reducedMotion: boolean) {
  const clock = fakeClock()
  const engine = new StarMapEngine({ renderer: recordingRenderer(), theme: THEME, reducedMotion, scheduler: clock, now: clock.now, foveate: false, galaxy: true })
  const look = (guide?: { top: number; bottom: number }) =>
    engine.setViewport(size.width, size.height, 1, { top: 112, bottom: 68 + ASK, sheet: sheetBand(ASK), panels: { card: 0, inset: ASK, head: HEADING, nav: ASK + 137, guide } })
  const settle = () => {
    for (let i = 0; i < 30; i += 1) clock.advance(100)
  }
  look()
  engine.setData(region.map, target)
  settle()
  return { engine, clock, look, settle, heights: () => region.stars.map((unitId) => engine.starOnScreen(unitId)!) }
}

describe.each(SIZES)('a phone’s stage of $width × $height', (size) => {
  it.each(STEPS)('every constellation is clear of the bubble at $step', ({ chosen, guide }) => {
    const under: string[] = []
    for (const region of regions) {
      const target: LayerTarget = chosen ? { layer: 'star', nebulaId: region.regionId, unitId: region.stars[region.stars.length - 1] } : { layer: 'nebula', nebulaId: region.regionId }
      const { look, settle, heights } = phone(size, region, target, true)
      look(guide)
      settle()
      if (heights().some(({ x, y }) => y - GLYPH < guide.top || y + GLYPH > size.height - guide.bottom || x < GLYPH || x > size.width - GLYPH)) under.push(region.regionId)
    }
    expect(under).toEqual([])
  })
})

it('the route glides to its new place and back, never in one frame', () => {
  const region = regions.find(({ stars }) => stars.length === 6)!
  const { clock, look, settle, heights } = phone(SIZES[0], region, { layer: 'star', nebulaId: region.regionId, unitId: region.stars[0] }, false)
  const before = heights()
  look(STEPS[2].guide)
  clock.advance(16)
  const soon = heights()
  before.forEach((star, i) => expect(Math.abs(soon[i].y - star.y)).toBeLessThan(24))
  settle()
  expect(heights()[0].y).toBeGreaterThan(before[0].y + 40)
  look()
  settle()
  before.forEach((star, i) => expect(Math.abs(heights()[i].y - star.y)).toBeLessThan(2))
})
