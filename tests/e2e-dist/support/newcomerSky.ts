import { readFileSync } from 'node:fs'
import type { MockBackend } from './backend'

type Region = { regionId: string; subjectId: string; topics: string[]; units: string[] }

// A constellation of the real regions' table, so the carousel's card has its "Start" (card 138 A).
const data = readFileSync(new URL('../../../src/features/starmap/constellation/constellationSky.data.ts', import.meta.url), 'utf8')
const REGIONS = JSON.parse(/export const REGIONS_137[^=]*=\s*(\[.*?\])\s*$/ms.exec(data)![1]) as Region[]
export const INTEGERS = REGIONS.find((region) => region.regionId === 'math-counting-to-1000')!
export const TOPIC = INTEGERS.topics[0]
export const [FIRST, SECOND] = INTEGERS.units
export const NAMES: Record<string, string> = { [FIRST]: 'Numbers to 20', [SECOND]: 'Adding to 10' }

/** That constellation's stars for a newcomer: nothing started, the first recommended; or (`firstLit`) the first just lit, the second next. */
export function integersSky(firstLit: boolean) {
  const stars = INTEGERS.units.map((unitId, order) => {
    const lit = firstLit && unitId === FIRST
    const recommended = firstLit ? unitId === SECOND : unitId === FIRST
    return {
      unitId,
      name: NAMES[unitId] ?? unitId,
      nebulaId: TOPIC,
      order,
      state: lit ? 'lit' : 'ready',
      progress: lit ? 1 : 0,
      unmetExercises: 0,
      reviewDue: 0,
      recommendation: recommended ? (firstLit ? { source: 'system', reason: 'after_lit', relatedUnitId: FIRST } : { source: 'system', reason: 'start', relatedUnitId: null }) : null,
      x: 0.5,
      y: 0.5,
      skills: [],
      chapter: { lessonCount: 2, lessonsDone: lit ? 2 : 0, nextLesson: null },
      ...(lit ? { litAt: '2026-12-10T10:00:00Z', litAtSource: 'observed' } : {}),
    }
  })
  const lit = firstLit ? 1 : 0
  return {
    view: 'skeleton',
    subjectId: 'math',
    galaxies: [{ subjectId: 'math', name: 'Mathematics', lit, total: stars.length, enrolled: true }],
    nebulae: [{ topicId: TOPIC, name: 'Numbers', order: 0, subjectId: 'math' }],
    stars,
    prerequisites: [],
    summary: { lit, total: stars.length, streakDays: 0, score: 0 },
  }
}

export function serveSky(backend: MockBackend, sky: () => ReturnType<typeof integersSky> & { unacknowledgedLit?: string[] }) {
  backend.on('GET', '/practice/knowledge-map', () => ({ status: 200, body: sky() }))
  backend.on('GET', '/practice/knowledge-map/stars', () => ({
    status: 200,
    body: { subjectId: 'math', focus: FIRST, stars: [{ ...sky().stars[0], relation: 'focus', prerequisiteUnitIds: [], practiceSets: [] }] },
  }))
}
