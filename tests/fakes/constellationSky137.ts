/*
 * 卡 137 测试用的星空：41 个星座区的真实知识点，状态按需给。
 * 星的 nebulaId 是星座区 id（已布局的地图），四科都在，在修学科可选。
 */
import { allRegions } from '@/features/starmap/constellation/regions'
import type { LearningState, Star, StarMap } from '@/features/starmap/model/starMap'

export type StarPatch = Partial<Pick<Star, 'state' | 'progress' | 'unlitPrerequisiteIds' | 'recommendation'>>

const NAMES: Record<string, string> = { math: 'Mathematics', english: 'English', physics: 'Physics', german: 'German' }

export function sky137(patch: Record<string, StarPatch | LearningState> = {}, enrolled: readonly string[] = ['math', 'physics']): StarMap {
  const regions = allRegions()
  const stars: Star[] = regions.flatMap((region) =>
    region.units.map((unitId, i) => {
      const p = patch[unitId]
      const own: StarPatch = typeof p === 'string' ? { state: p } : (p ?? {})
      return {
        unitId,
        name: `Star ${unitId}`,
        nebulaId: region.regionId,
        order: i,
        state: 'ready',
        progress: 0,
        unmetExercises: 0,
        reviewDue: 0,
        recommendation: null,
        x: 0.5,
        y: 0.5,
        skills: [],
        chapter: { lessonCount: 0, lessonsDone: 0, nextLesson: null },
        unlitPrerequisiteIds: [],
        ...own,
      } as Star
    }),
  )
  const subjects = Object.keys(NAMES).map((subjectId) => {
    const own = stars.filter((s) => regions.find((r) => r.regionId === s.nebulaId)?.subjectId === subjectId)
    return { subjectId, name: NAMES[subjectId], lit: own.filter((s) => s.state === 'lit').length, total: own.length, enrolled: enrolled.includes(subjectId) }
  })
  return {
    subject: { subjectId: 'math', name: NAMES.math },
    nebulae: regions.map((r, i) => ({ topicId: r.regionId, name: r.regionId, order: i, subjectId: r.subjectId })),
    stars,
    prerequisites: [],
    summary: { lit: stars.filter((s) => s.state === 'lit').length, total: stars.length, streakDays: 0, score: 0 },
    subjects,
  } as unknown as StarMap
}

/** 把一个星座区的前 n 颗点亮。 */
export function lightFirst(regionId: string, n: number): Record<string, LearningState> {
  const region = allRegions().find((r) => r.regionId === regionId)!
  return Object.fromEntries(region.units.slice(0, n).map((u) => [u, 'lit' as const]))
}

export function unitsOf(regionId: string): string[] {
  return [...allRegions().find((r) => r.regionId === regionId)!.units]
}
