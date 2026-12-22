/*
 * The star map's read model (#72), shaped like the response of
 * `GET /practice/knowledge-map?subjectId=` (stoasystem/stoa-backend#59, being
 * rewritten for #72).
 *
 * Terms (#72 point 1): a subject is a star map, a topic is a nebula, a unit
 * is drawn as a star, and a skill is a small dot beside its star. The backend
 * decides every learning state and marker (#9); the map only draws them.
 *
 * Positions are laid out offline by the backend (stoa-backend#60) as
 * normalised 2D coordinates: `x` and `y` in [0, 1], y growing downwards, the
 * same every time the map opens. Until then the fixtures lay themselves out
 * the same way (`layout/layout.ts`).
 *
 * This front end's reading of the contract, to confirm when #48 wires the
 * endpoint in: the state strings (`lit`, `in_progress`, `ready`; nothing is
 * locked since ADR 0004);
 * `order` on nebulae and stars, which the keyboard order needs; one `name` per
 * nebula and star, already in the reader's language; `nebulaId` on each star;
 * unit-level `prerequisites`.
 *
 * One sky (ADR 0001, #117): the star map is one sky holding every subject.
 * A subject is drawn as a galaxy (`Galaxy`), its topics as that galaxy's
 * nebulae, and a prerequisite may cross subjects -- unit ids are global, so a
 * cross-subject prerequisite is an ordinary `Prerequisite` whose two stars
 * sit in different galaxies. `Sky` is that whole picture. Since #119 the
 * renderer draws the whole sky too: a `StarMap` holds every galaxy's nebulae
 * and stars, and `subject` is only the galaxy in focus (the route's
 * `/map/:subjectId`, the header, the switcher), not a cut. The backend read
 * model (stoa-backend#59) answers per subject today; how it will answer for
 * the whole sky is settled in #3, so `Sky` is this front end's reading too.
 *
 * Only knowledge points are `Star`s. Star dust (星尘, `render/galaxy.ts`) is
 * decoration painted from a seed: it has no id, no learning state, is never
 * a click target and is never in `stars`. The design preview's placeholder
 * stars (占位星) are `Star`s in shape only; `src/dev/demo/sky/demoSky.ts` says which
 * one star is the demo knowledge point and that all others are placeholders.
 */

/** The three learning states, in priority order (#9 point 7); nothing is locked (ADR 0004). */
import type { ConstellationFigure } from '@/features/starmap/constellation/constellationTypes'

export const LEARNING_STATES = ['lit', 'in_progress', 'ready'] as const
export type LearningState = (typeof LEARNING_STATES)[number]

/**
 * How a star is drawn: its learning state, or `waiting` for a ready star some
 * of whose prerequisites are not lit yet (前置未点亮, ADR 0004). That is a
 * marker over the state, not a state: the star opens like any other, and only
 * looks quieter, as a locked star used to. A star the student has started is
 * drawn as in progress whatever its prerequisites; its card still says which
 * to learn first.
 */
export const STAR_LOOKS = ['lit', 'in_progress', 'ready', 'waiting'] as const
export type StarLook = (typeof STAR_LOOKS)[number]

export function starLook(star: Pick<Star, 'state' | 'unlitPrerequisiteIds'>): StarLook {
  return star.state
}

/**
 * Why the system recommends a star (#474, stoa-backend#164): `grade` is a
 * subject not started yet, where the student's year group begins
 * (stoa-backend#310, #591).
 */
export type RecommendationReason = 'in_progress' | 'after_lit' | 'start' | 'grade'

/**
 * A suggestion laid over a learning state; at most one per subject (#9 point 8).
 * The system's says why (#485): the star in progress, the one after the star
 * lit last (`relatedUnitId`), or where to start. `reason` is missing from a
 * backend before stoa-backend#164, and from a teacher's recommendation.
 */
export type Recommendation = {
  source: 'system' | 'teacher'
  reason?: RecommendationReason
  relatedUnitId?: string | null
}

/** A star the student has not mastered what a small star's next practice needs from (#501). */
export type MissingPrerequisite = { unitId: string; name: string }

/**
 * A skill of the unit's exercises (#9 point 10), drawn as a small star. In a
 * knowledge-base star it is a question type (#501, `model/skillPractice.ts`):
 * `extension` only on one that deepens the star and does not count for
 * lighting it; `missingPrerequisites` only while its next practice needs
 * knowledge not mastered yet -- a hint, never a lock (ADR 0004).
 */
export type KnowledgeSkill = {
  skillId: string
  name: string
  lit: boolean
  extension?: boolean
  missingPrerequisites?: MissingPrerequisite[]
}

/**
 * A nebula: one topic. In a map of the whole sky (#119) it names the galaxy
 * (subject) it belongs to, and `order` runs across the sky: galaxy by galaxy
 * along the band, then by `topic.order` inside each galaxy.
 */
export type Nebula = {
  topicId: string
  name: string
  /** 卡 143：画在星图与星座树上的短名；没有时用 name。 */
  shortName?: string
  order: number
  subjectId?: string
}

export type ChapterSummary = {
  lessonCount: number
  lessonsDone: number
  nextLesson: { lessonId: string; title: string } | null
}

/** A star: one unit. Units with no active lesson are never sent. */
export type Star = {
  unitId: string
  name: string
  /**
   * The short form of `name` drawn as the star's label on the canvas and the learning-order strip
   * (`starLabel`, card 143); null or absent: none, the label is `name`. Everything else -- the card,
   * the search, a screen reader, the relation rows -- says the full `name`. The backend's short name,
   * replaced by the four-language one in `shortNames.data.ts` where that has one (card 143).
   */
  shortName?: string | null
  /** The topic this unit belongs to. */
  nebulaId: string
  order: number
  state: LearningState
  /** Completed active lessons / active lessons, 0..1. */
  progress: number
  /** Exercises not yet answered right, for "all lessons done but not lit". */
  unmetExercises: number
  /** Review cards due in this unit (#9 point 9). Does not change the state. */
  reviewDue: number
  recommendation: Recommendation | null
  /** Normalised position, [0, 1] each. */
  x: number
  y: number
  skills: KnowledgeSkill[]
  /**
   * False while the sky is a skeleton and this star's small stars have not
   * been loaded yet (#503): `skills` is empty because it is not known, not
   * because there are none. Absent: `skills` is what the star has.
   */
  skillsKnown?: boolean
  /** The read of this star's small stars failed (#503): the card says so and offers to read again. */
  skillsFailed?: boolean
  chapter: ChapterSummary
  /**
   * The prerequisites the curriculum states for it that are not lit yet, in
   * the order stated (stoa-backend#125); empty for a lit star. Only a
   * suggestion of what to learn first: the star opens all the same.
   */
  unlitPrerequisiteIds: string[]
  /** Lit by passing its star quiz rather than by its exercises (stoa-backend#165). */
  litAtSource?: 'observed' | 'backfilled' | 'quiz' | null
  /** When a lost star quiz can be taken again, ISO 8601; null or absent when it can now (stoa-backend#165). */
  starQuizRetryAt?: string | null
  /** Its HarmoS school year (stoa-backend#751/#760); absent or null when the curriculum does not say. */
  schoolYear?: number | null
  /** Questions of it answered wrong and not right since (stoa-backend#765); a gap's evidence. */
  wrongAnswers?: number
  /** Lost a star quiz and not lit since, cooldown over or not (stoa-backend#765); a gap's evidence. */
  starQuizLost?: boolean
  /**
   * The chapter of its star cluster's route this star sits in (#747, `route/chapters.ts`), set
   * where the sky is laid out as star clusters (`layoutClusteredSky`). Its presence marks such a
   * sky: the lines between chapters and between clusters are then drawn for a star in focus only.
   */
  routeChapterId?: string
  /** 卡 136：它所属的主题，即天区化之前的 nebulaId；星座布局才给。 */
  topicId?: string
}

/** `from` is best lit before `to` (stoa-backend#56); it does not lock `to` (ADR 0004). Units, not topics. */
export type Prerequisite = { from: string; to: string }

/**
 * A galaxy: one subject of the sky (ADR 0001), with its lit count.
 * `enrolled` is false for a subject the student does not take: it is still
 * in the sky, drawn dimmed (#117 C4), and has no student evidence.
 */
export type Galaxy = {
  subjectId: string
  name: string
  lit: number
  total: number
  enrolled: boolean
}

export type StarMap = {
  subject: { subjectId: string; name: string }
  nebulae: Nebula[]
  stars: Star[]
  prerequisites: Prerequisite[]
  /** The galaxy in focus: its lit and total stars (streak and score are the student's). */
  summary: { lit: number; total: number; streakDays: number; score: number }
  /** Every subject in the sky, this one included, for the switcher (#72 point 7). */
  subjects: Galaxy[]
  /** 卡 136：每个主题的星座图，坐标与星同一套；星座布局才给。 */
  figures?: readonly ConstellationFigure[]
}

/** A nebula of the sky, which names the galaxy (subject) it belongs to. */
export type SkyNebula = Nebula & { subjectId: string }

/**
 * The whole sky: every galaxy, every nebula and star, and every
 * prerequisite, those across subjects included.
 */
export type Sky = {
  galaxies: Galaxy[]
  nebulae: SkyNebula[]
  stars: Star[]
  prerequisites: Prerequisite[]
  summary: { lit: number; total: number; streakDays: number; score: number }
}

/** The prerequisites whose two stars are in different galaxies. */
export function crossSubjectPrerequisites(sky: Pick<Sky, 'nebulae' | 'stars' | 'prerequisites'>): Prerequisite[] {
  const subjectOf = new Map(sky.nebulae.map((nebula) => [nebula.topicId, nebula.subjectId]))
  const galaxyOf = new Map(sky.stars.map((star) => [star.unitId, subjectOf.get(star.nebulaId)]))
  return sky.prerequisites.filter(({ from, to }) => {
    const a = galaxyOf.get(from)
    const b = galaxyOf.get(to)
    return a !== undefined && b !== undefined && a !== b
  })
}

const byId = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0)

/**
 * The keyboard and reading order (#11 point 5, kept by #72): by nebula first,
 * then by `(topic.order, unit.order)`, with the unit id breaking ties the way
 * the backend's recommendation key does (#9 point 8).
 */
export function compareStars(nebulaOrder: ReadonlyMap<string, number>) {
  return (a: Star, b: Star) =>
    (nebulaOrder.get(a.nebulaId) ?? Number.MAX_SAFE_INTEGER) - (nebulaOrder.get(b.nebulaId) ?? Number.MAX_SAFE_INTEGER) ||
    a.order - b.order ||
    byId(a.unitId, b.unitId)
}

export function nebulaOrderOf(map: Pick<StarMap, 'nebulae'>): Map<string, number> {
  return new Map(map.nebulae.map((nebula) => [nebula.topicId, nebula.order]))
}

/** Nebulae sorted by `topic.order`, then id. */
export function orderedNebulae(map: Pick<StarMap, 'nebulae'>): Nebula[] {
  return [...map.nebulae].sort((a, b) => a.order - b.order || byId(a.topicId, b.topicId))
}

/** Every star, in the keyboard and reading order. */
export function orderedStars(map: Pick<StarMap, 'nebulae' | 'stars'>): Star[] {
  return [...map.stars].sort(compareStars(nebulaOrderOf(map)))
}

export function nebulaCounts(stars: readonly Star[], nebulaId: string): { lit: number; total: number } {
  let lit = 0
  let total = 0
  for (const star of stars) {
    if (star.nebulaId !== nebulaId) continue
    total += 1
    if (star.state === 'lit') lit += 1
  }
  return { lit, total }
}

/** The galaxy (subject) a nebula belongs to; the map's own subject when the nebula does not say. */
export function subjectOfNebula(map: Pick<StarMap, 'nebulae' | 'subject'>, nebulaId: string): string {
  return map.nebulae.find((nebula) => nebula.topicId === nebulaId)?.subjectId ?? map.subject.subjectId
}

/** 卡 143：星或星座区在图上写的名字：有短名写短名，否则写全名。 */
export function shortNameOf(item: { name: string; shortName?: string | null }): string {
  return item.shortName?.trim() || item.name
}

/** What the canvas writes beside a star: its short name where it has one, else its name. */
export function starLabel(star: Pick<Star, 'name' | 'shortName'>): string {
  return shortNameOf(star)
}
