/*
 * Lessons for the islands of "Numbers to 1000" in the design preview
 * (stoa-frontend#859), so that a map opened with `mapNext=math-counting-to-1000`
 * can be walked end to end: into an island, through a lesson, back, and on to
 * the next island once all are done. Two small sums a lesson, in English and
 * German; kept for this page only. Any other point
 * has none here.
 */
import { demoLanguage } from '@/dev/preview/demoSource'
import type { LitEvent } from '@/features/starmap/lighting/lightingEvents'
import { regionById } from '@/features/starmap/constellation/regions'
import type { KnowledgeMapNeighbourhood, KnowledgeMapResponse, KnowledgeMapStar, PracticeAnswer, PracticeAnswerResult, PracticeChallenge, PracticeLesson, PracticeLessonResult, PracticeRoadmap } from '@/types/practice'

const REGION = 'math-counting-to-1000'
/** Of each island: its three lessons, and a sum whose numbers suit it (`a + b`). */
const ISLANDS: Record<string, { en: readonly string[]; de: readonly string[]; sums: readonly (readonly [number, number])[] }> = {
  'zahlen-zahlenraum-bis-20': { en: ['Count to 10', 'Count to 20', 'Bigger or smaller'], de: ['Zählen bis 10', 'Zählen bis 20', 'Grösser oder kleiner'], sums: [[5, 1], [12, 1], [18, 1]] },
  'zahlen-plus-und-minus-bis-10': { en: ['Put together', 'Take away', 'Number friends of 10'], de: ['Zusammenlegen', 'Wegnehmen', 'Zahlenfreunde bis 10'], sums: [[3, 4], [2, 6], [7, 3]] },
  'zahlen-stellenwerte-und-zahlensysteme': { en: ['Tens and ones', 'Read a number', 'Swap ten ones'], de: ['Zehner und Einer', 'Zahlen lesen', 'Zehn Einer tauschen'], sums: [[20, 4], [50, 7], [30, 10]] },
  'zahlen-addition-und-subtraktion-bis-20': { en: ['Make ten', 'Add past ten', 'Take away past ten'], de: ['Bis zum Zehner', 'Plus über den Zehner', 'Minus über den Zehner'], sums: [[8, 2], [8, 5], [9, 6]] },
  'zahlen-plus-und-minus-bis-100': { en: ['Add tens', 'Add in steps', 'Take away in steps'], de: ['Zehner addieren', 'Schrittweise plus', 'Schrittweise minus'], sums: [[30, 40], [36, 27], [45, 18]] },
  'zahlen-plus-und-minus-bis-1000': { en: ['Add hundreds', 'Column addition', 'Column subtraction'], de: ['Hunderter addieren', 'Schriftlich plus', 'Schriftlich minus'], sums: [[300, 200], [248, 135], [410, 190]] },
}
const SUBJECT = 'math'
const GRADE = '3'
const MINUTES = 5

/** Lessons done on this page, beyond those the sky already counts. */
const done = new Set<string>()
/** The sky as it was last asked for: which lessons it counts. */
let counted = new Map<string, KnowledgeMapStar>()

/** Islands lit on this page whose moment on the map has not been shown (`preview/lighting.tsx`). */
let waiting: LitEvent[] = []
const listeners = new Set<() => void>()
export const islandsLit = (): readonly LitEvent[] => waiting
export function islandsShown(unitIds: readonly string[]) {
  waiting = waiting.filter((event) => !unitIds.includes(event.unitId))
  for (const listener of listeners) listener()
}
export function onIslandLit(listener: () => void): () => void {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

const lessonId = (unitId: string, index: number) => `${unitId}--${index + 1}`
const placeOf = (id: string) => {
  const [unitId, number] = id.split('--')
  return ISLANDS[unitId] && Number(number) > 0 ? { unitId, index: Number(number) - 1 } : null
}
const german = () => demoLanguage() === 'de'
const titleOf = (unitId: string, index: number) => ISLANDS[unitId][german() ? 'de' : 'en'][index] ?? `${index + 1}`
const isDone = (star: KnowledgeMapStar, index: number) => index < star.chapter.lessonsDone || done.has(lessonId(star.unitId, index))

/** The sky with this page's lessons counted: an island with all of them is lit, and the next one is where to go on. */
export function withIslandLessons(sky: KnowledgeMapResponse): KnowledgeMapResponse {
  counted = new Map(sky.stars.filter((star) => ISLANDS[star.unitId]).map((star) => [star.unitId, star]))
  if (done.size === 0) return sky
  const lit = new Set<string>()
  const lessonsDone = new Map<string, number>()
  for (const [unitId, star] of counted) {
    const all = Array.from({ length: star.chapter.lessonCount }, (_, i) => isDone(star, i)).filter(Boolean).length
    lessonsDone.set(unitId, all)
    if (star.state === 'lit' || (all > 0 && all === star.chapter.lessonCount)) lit.add(unitId)
  }
  const next = regionById(REGION)?.units.find((unitId) => counted.has(unitId) && !lit.has(unitId))
  return {
    ...sky,
    stars: sky.stars.map((star) => {
      const all = lessonsDone.get(star.unitId)
      if (all === undefined) return star
      return {
        ...star,
        state: lit.has(star.unitId) ? ('lit' as const) : all > 0 ? ('in_progress' as const) : star.state,
        progress: star.chapter.lessonCount > 0 ? all / star.chapter.lessonCount : star.progress,
        chapter: { ...star.chapter, lessonsDone: all },
        recommendation: star.unitId === next ? { source: 'system' as const, reason: 'in_progress' as const, relatedUnitId: null } : null,
      }
    }),
  }
}

/** The stars around one, with these islands as the sky has them. */
export function withIslandsAround(around: KnowledgeMapNeighbourhood, sky: KnowledgeMapResponse): KnowledgeMapNeighbourhood {
  const now = new Map(sky.stars.map((star) => [star.unitId, star]))
  return {
    ...around,
    stars: around.stars.map((star) => {
      const island = ISLANDS[star.unitId] && now.get(star.unitId)
      return island ? { ...star, state: island.state, progress: island.progress, chapter: island.chapter, recommendation: island.recommendation } : star
    }),
  }
}

/** The topic's roadmap: these islands with their lessons, and the demo's own point where the sky has it in this topic. */
export function islandRoadmap(sky: KnowledgeMapResponse, subjectId: string, topicId: string, own: PracticeRoadmap): PracticeRoadmap | null {
  const stars = sky.stars.filter((star) => star.nebulaId === topicId)
  const units = stars.flatMap((star, order): PracticeRoadmap['units'] => {
    const known = own.units.find((unit) => unit.id === star.unitId)
    if (known) return [known]
    if (!ISLANDS[star.unitId]) return []
    const current = Array.from({ length: star.chapter.lessonCount }, (_, i) => i).find((i) => !isDone(star, i))
    return [
      {
        id: star.unitId,
        title: star.name,
        description: '',
        order,
        lessons: Array.from({ length: star.chapter.lessonCount }, (_, i) => ({
          id: lessonId(star.unitId, i),
          title: titleOf(star.unitId, i),
          order: i + 1,
          status: isDone(star, i) ? ('completed' as const) : i === current ? ('current' as const) : ('available' as const),
          estimatedMinutes: MINUTES,
          subjectId,
          gradeLevel: GRADE,
          topicId,
          unitId: star.unitId,
          challengeCount: 2,
        })),
      },
    ]
  })
  if (units.length === 0) return null
  return { ...own, subjectId, topicId, units }
}

function challengesOf(unitId: string, index: number): PracticeChallenge[] {
  const [a, b] = ISLANDS[unitId].sums[index % 3]
  const takesAway = index === 2 && !unitId.endsWith('bis-20') && !unitId.includes('stellenwerte')
  const sums = takesAway ? [[a + b, -b], [a + b, -a]] : [[a, b], [b, a]]
  return sums.map(([x, y], i) => {
    const right = x + y
    const sum = `${x} ${y < 0 ? '−' : '+'} ${Math.abs(y)}`
    return {
      challengeId: `${lessonId(unitId, index)}--${i + 1}`,
      lessonId: lessonId(unitId, index),
      unitId,
      subjectId: SUBJECT,
      gradeLevel: GRADE,
      topicId: REGION,
      topic: titleOf(unitId, index),
      type: 'multiple_choice',
      prompt: german() ? `Wie viel ist ${sum}?` : `What is ${sum}?`,
      options: (i === 0 ? [right - 1, right, right + 2] : [right, right + 1, right - 2]).map((n) => String(Math.max(0, n))),
      hintAvailable: false,
      correctAnswer: String(right),
      hint: german() ? 'Rechne in kleinen Schritten.' : 'Go in small steps.',
      explanation: `${sum} = ${right}`,
      correctFeedback: german() ? 'Richtig.' : 'Right.',
      incorrectFeedback: german() ? 'Noch nicht ganz.' : 'Not quite yet.',
    }
  })
}

export function islandLesson(id: string): PracticeLesson | null {
  const place = placeOf(id)
  if (!place) return null
  const { unitId, index } = place
  const star = counted.get(unitId)
  return {
    id,
    unitId,
    subjectId: SUBJECT,
    gradeLevel: GRADE,
    topicId: star?.nebulaId ?? REGION,
    title: titleOf(unitId, index),
    topic: star?.name ?? '',
    difficulty: 'practice',
    status: star && isDone(star, index) ? 'completed' : 'available',
    estimatedMinutes: MINUTES,
    challenges: challengesOf(unitId, index),
  }
}

export function checkIslandAnswer(challengeId: string, answer: PracticeAnswer | undefined): PracticeAnswerResult | null {
  const place = placeOf(challengeId)
  const challenge = place && challengesOf(place.unitId, place.index).find((one) => one.challengeId === challengeId)
  if (!challenge) return null
  const correct = answer === challenge.correctAnswer
  return {
    challengeId,
    correct,
    feedback: correct ? challenge.correctFeedback! : challenge.incorrectFeedback!,
    ...(correct ? { explanation: challenge.explanation } : { hint: challenge.hint }),
    attemptsRemaining: correct ? 0 : 2,
  }
}

export function completeIslandLesson(id: string): PracticeLessonResult | null {
  const place = placeOf(id)
  if (!place) return null
  done.add(id)
  const star = counted.get(place.unitId)
  if (star && star.state !== 'lit' && Array.from({ length: star.chapter.lessonCount }, (_, i) => isDone(star, i)).every(Boolean) && !waiting.some((event) => event.unitId === star.unitId)) {
    waiting = [...waiting, { unitId: star.unitId, litAt: new Date().toISOString(), litAtSource: 'observed', recommended: true }]
    for (const listener of listeners) listener()
  }
  const totalCount = challengesOf(place.unitId, place.index).length
  return { lessonId: id, subjectId: SUBJECT, gradeLevel: GRADE, topicId: counted.get(place.unitId)?.nebulaId ?? REGION, correctCount: totalCount, totalCount, progressPoints: 10 * totalCount, studyStreak: 5, timeSpentSeconds: 60 * MINUTES, mistakes: [] }
}
