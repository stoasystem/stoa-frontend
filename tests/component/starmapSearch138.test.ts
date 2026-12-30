/*
 * 卡 138 D：搜索的匹配与排序。不分大小写、不分变音符；星座在前，当前学科与已开始的在前。
 */
import { describe, expect, it } from 'vitest'
import i18n from '@/i18n'
import type { Star, StarMap } from '@/features/starmap/model/starMap'
import { buildSearchIndex, foldText, jumpTargetOf, searchEntries } from '@/features/starmap/search/searchIndex'

function star(unitId: string, name: string, extra: Partial<Star> = {}): Star {
  return {
    unitId,
    name,
    nebulaId: 'topic',
    order: 0,
    state: 'ready',
    progress: 0,
    unmetExercises: 0,
    reviewDue: 0,
    recommendation: null,
    x: 0,
    y: 0,
    skills: [],
    chapter: { lessonCount: 0, lessonsDone: 0, nextLesson: null },
    unlitPrerequisiteIds: [],
    ...extra,
  } as Star
}

function sky(stars: Star[]): StarMap {
  return {
    subject: { subjectId: 'german', name: 'Deutsch' },
    nebulae: [],
    stars,
    prerequisites: [],
    summary: { lit: 0, total: stars.length, streakDays: 0, score: 0 },
    subjects: [
      { subjectId: 'math', name: 'Mathematik', lit: 0, total: 0, enrolled: true },
      { subjectId: 'german', name: 'Deutsch', lit: 0, total: 0, enrolled: true },
    ],
  } as StarMap
}

const de = (key: string) => i18n.getFixedT('de', 'starmap')(key)

describe('foldText', () => {
  it('Übung, Uebung und ubung sind gleich; ß gleich ss; gross gleich klein', () => {
    expect(foldText('Übung')).toBe(foldText('Uebung'))
    expect(foldText('Übung')).toBe(foldText('ubung'))
    expect(foldText('STRASSE')).toBe(foldText('Straße'))
    expect(foldText('Élève')).toBe(foldText('eleve'))
    expect(foldText('Brüche, Dezimalzahlen')).toBe('bruche dezimalzahlen')
  })
})

describe('searchEntries', () => {
  const map = sky([
    star('zahlen-zahlenraum-bis-20', 'Zahlenraum bis 20'),
    star('zahlen-plus-und-minus-bis-10', 'Plus und Minus bis 10', { state: 'lit' }),
    star('brueche-u1', 'Übungen zu Brüchen', { unlitPrerequisiteIds: ['zahlen-zahlenraum-bis-20'] }),
    star('deutsch-woerter-nomen', 'Nomen und Strassennamen'),
    star('deutsch-woerter-verb', 'Verben üben', { state: 'in_progress' }),
  ])
  const entries = buildSearchIndex(map, de)

  it('findet Umlaute und ß in beiden Schreibweisen', () => {
    expect(searchEntries(entries, 'uebung', 'german').map((e) => e.id)).toEqual(['brueche-u1'])
    expect(searchEntries(entries, 'UBUNG', 'german').map((e) => e.id)).toEqual(['brueche-u1'])
    expect(searchEntries(entries, 'straßen', 'german').map((e) => e.id)).toEqual(['deutsch-woerter-nomen'])
  })

  it('Planeten vor Wissenspunkten, das aktuelle Fach zuerst, Begonnenes vor Unberührtem', () => {
    const hits = searchEntries(entries, 'n', 'german')
    const kinds = hits.map((e) => e.kind)
    expect(kinds.indexOf('unit')).toBeGreaterThan(kinds.lastIndexOf('region'))
    const units = hits.filter((e) => e.kind === 'unit').map((e) => e.id)
    expect(units[0]).toBe('deutsch-woerter-verb')
    expect(units.indexOf('deutsch-woerter-nomen')).toBeLessThan(units.indexOf('zahlen-plus-und-minus-bis-10'))
    expect(units.indexOf('zahlen-plus-und-minus-bis-10')).toBeLessThan(units.indexOf('zahlen-zahlenraum-bis-20'))
    const regions = hits.filter((e) => e.kind === 'region')
    expect(regions[0].subjectId).toBe('german')
  })

  it('findet einen Planeten an seinem Namen, nicht am Sternbild, dem er früher gehörte (#871)', () => {
    const hits = searchEntries(entries, 'Zahlen bis 1000', 'german')
    expect(hits.filter((e) => e.kind === 'region').map((e) => e.id)).toContain('math-counting-to-1000')
    // Ein Wissenspunkt wird nur an seinem eigenen Namen gefunden, nicht am Planeten.
    expect(hits.some((e) => e.kind === 'unit')).toBe(false)
    for (const query of ['schlangentrager', 'Ophiuchus']) expect(searchEntries(entries, query, 'german')).toEqual([])
  })

  it('jedes Wort muss vorkommen; leere Suche ergibt nichts', () => {
    expect(searchEntries(entries, 'minus 10', 'german').map((e) => e.id)).toEqual(['math-counting-to-1000', 'zahlen-plus-und-minus-bis-10'])
    expect(searchEntries(entries, 'minus 30', 'german')).toEqual([])
    expect(searchEntries(entries, '   ', 'german')).toEqual([])
  })

  it('Zustand, Stern-Nummer und Sprungziel', () => {
    const verb = entries.find((e) => e.id === 'deutsch-woerter-verb')!
    expect(verb.status).toEqual({ kind: 'look', look: 'in_progress' })
    // 卡 140：星座内按推荐学习顺序编号，动词排第 5。
    expect(verb.ordinal).toBe(5)
    // Beim Wissenspunkt steht sein Planet, beim Planeten selbst nur das Fach.
    expect(verb.constellation).toBe(de('regions137.regions.german-word-classes'))
    expect(entries.find((e) => e.id === 'german-word-classes')!.constellation).toBe('')
    // 卡 140：先修只是推荐，不再有等待态。
    expect(entries.find((e) => e.id === 'brueche-u1')!.status).toEqual({ kind: 'look', look: 'ready' })
    expect(jumpTargetOf(verb)).toEqual({ subjectId: 'german', regionId: 'german-word-classes', unitId: 'deutsch-woerter-verb' })
    const region = entries.find((e) => e.id === 'math-counting-to-1000')!
    expect(region.status).toEqual({ kind: 'count', lit: 1, total: 2 })
    expect(jumpTargetOf(region)).toEqual({ subjectId: 'math', regionId: 'math-counting-to-1000' })
  })

  it('重组表之外的知识点也能搜到，跳到它所在的天区', () => {
    const extra: StarMap = { ...sky([star('reducing', 'Reducing fractions', { nebulaId: 'fractions' })]), nebulae: [{ topicId: 'fractions', name: 'Fractions', order: 0, subjectId: 'math' }] }
    const [hit] = searchEntries(buildSearchIndex(extra, de), 'reduc', 'math')
    expect(hit).toMatchObject({ kind: 'unit', constellation: 'Fractions', subjectName: 'Mathematik' })
    expect(jumpTargetOf(hit)).toEqual({ subjectId: 'math', regionId: 'fractions', unitId: 'reducing' })
  })
})
