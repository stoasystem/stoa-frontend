import { describe, expect, it } from 'vitest'
import { REGIONS_137 } from '@/features/starmap/constellation/constellationSky.data'
import { SHORT_NAMES } from '@/features/starmap/constellation/shortNames.data'

// 卡 143：星座区与知识点的短名，四种语言齐全、不超长、同一星座内不重名。
const LANGUAGES = ['en', 'de', 'fr', 'it'] as const
/** A constellation's name may break over two lines (its planet's name, 2026-12-22); the limit is for a line. */
const LIMIT = { region: 17, star: 22 }
/** The longer line of `name`, broken in two at the best space. */
const longerLine = (name: string) => {
  const words = name.split(' ')
  return Math.min(name.length, ...words.slice(1).map((_, i) => Math.max(words.slice(0, i + 1).join(' ').length, words.slice(i + 1).join(' ').length)))
}

describe('短名表', () => {
  it('每个星座区与它的每个知识点四种语言都有短名', () => {
    const missing: string[] = []
    for (const region of REGIONS_137) {
      for (const id of [region.regionId, ...region.units]) {
        for (const language of LANGUAGES) if (!SHORT_NAMES[id]?.[language]?.trim()) missing.push(`${id}:${language}`)
      }
    }
    expect(missing).toEqual([])
  })

  it('短名不超长', () => {
    const long: string[] = []
    for (const region of REGIONS_137) {
      for (const language of LANGUAGES) {
        const own = SHORT_NAMES[region.regionId]?.[language] ?? ''
        if (longerLine(own) > LIMIT.region) long.push(`${region.regionId}:${language}:${own}`)
        for (const unit of region.units) {
          const name = SHORT_NAMES[unit]?.[language] ?? ''
          if (name.length > LIMIT.star) long.push(`${unit}:${language}:${name}`)
        }
      }
    }
    expect(long).toEqual([])
  })

  it('同一星座里的知识点短名不重复，同一学科的星座区短名不重复', () => {
    const clashes: string[] = []
    for (const language of LANGUAGES) {
      for (const region of REGIONS_137) {
        const seen = new Set<string>()
        for (const unit of region.units) {
          const name = SHORT_NAMES[unit]?.[language]
          if (name && seen.has(name)) clashes.push(`${region.regionId}:${language}:${name}`)
          if (name) seen.add(name)
        }
      }
      const bySubject = new Map<string, Set<string>>()
      for (const region of REGIONS_137) {
        const seen = bySubject.get(region.subjectId) ?? new Set<string>()
        const name = SHORT_NAMES[region.regionId]?.[language]
        if (name && seen.has(name)) clashes.push(`${region.subjectId}:${language}:${name}`)
        if (name) seen.add(name)
        bySubject.set(region.subjectId, seen)
      }
    }
    expect(clashes).toEqual([])
  })

  it('表里没有对不上星座区或知识点的多余条目', () => {
    const known = new Set(REGIONS_137.flatMap((region) => [region.regionId, ...region.units]))
    expect(Object.keys(SHORT_NAMES).filter((id) => !known.has(id))).toEqual([])
  })
})
