/**
 * #993: the copy's small marks, held where they were made one.
 *
 * - German quotes are Swiss guillemets «…», not „…“. The star map's copy is
 *   another session's to change and still has two; it is listed here until it
 *   does, and the test fails once it has none, so the exemption goes with it.
 * - French writes "enseignant", not "enseignant·e": 17 lines had one, the
 *   other ~170 the other.
 * - French and Italian use the typographic apostrophe ’ between letters, as
 *   nearly every line already did. Legal texts (straight throughout, and not
 *   touched in passing), the frozen billing copy (Card 007) and the namespaces
 *   another change is editing (admin; starmap and chapter) are not checked yet.
 */
import { readdirSync, readFileSync } from 'node:fs'
import path from 'node:path'
import type { TFunction } from 'i18next'
import { describe, expect, it } from 'vitest'
import i18n from '@/i18n'
import { getRecommendationRationale } from '@/lib/displayLabels'

const LOCALES_DIR = path.resolve(__dirname, '../../src/i18n/locales')
const NAMESPACES = readdirSync(path.join(LOCALES_DIR, 'en'))
  .filter((name) => name.endsWith('.json'))
  .map((name) => name.replace(/\.json$/, ''))

function leaves(value: unknown, prefix = ''): [string, string][] {
  if (typeof value === 'string') return [[prefix, value]]
  if (Array.isArray(value)) return value.flatMap((item, index) => leaves(item, `${prefix}.${index}`))
  if (value && typeof value === 'object')
    return Object.entries(value).flatMap(([key, item]) => leaves(item, prefix ? `${prefix}.${key}` : key))
  return []
}

const lines = (lang: string, ns: string) =>
  leaves(JSON.parse(readFileSync(path.join(LOCALES_DIR, lang, `${ns}.json`), 'utf8'))).map(([key, text]) => `${ns}:${key}: ${text}`)

const GERMAN_QUOTES_LEFT = ['starmap']
const APOSTROPHE_NOT_YET = ['legal', 'billing', 'admin', 'starmap', 'chapter']

describe('#993 the small marks', () => {
  it.each(NAMESPACES.filter((ns) => !GERMAN_QUOTES_LEFT.includes(ns)))('de/%s quotes «like this»', (ns) => {
    expect(lines('de', ns).filter((line) => /[„“]/.test(line))).toEqual([])
  })

  it.each(GERMAN_QUOTES_LEFT)('de/%s is still exempt only while it has „…“ left', (ns) => {
    expect(lines('de', ns).some((line) => /„/.test(line))).toBe(true)
  })

  it.each(NAMESPACES)('fr/%s writes "enseignant" one way', (ns) => {
    expect(lines('fr', ns).filter((line) => /enseignant·|un·e enseignant/.test(line))).toEqual([])
  })

  for (const lang of ['fr', 'it']) {
    it.each(NAMESPACES.filter((ns) => !APOSTROPHE_NOT_YET.includes(ns)))(`${lang}/%s uses ’ between letters`, (ns) => {
      expect(lines(lang, ns).filter((line) => /\p{L}'\p{L}/u.test(line))).toEqual([])
    })
  }
})

/*
 * #993 review: the assignments page's own sentences.
 * - Empty is "no assignments", not "nothing to practise": lessons and reviews are always there.
 * - A teacher-approved card also says "Suggested by STOA", so its reason says both.
 * - With no topic named, German "zu {{topic}}" and Italian "su {{topic}}" cannot take
 *   "your current goal": it has a sentence of its own.
 */
describe('#993 what the assignments page says', () => {
  const APPROVED = 'Teacher-approved practice was assigned for {topic} based on recent learning signals.'
  const REVIEWED = 'Reviewed practice was prepared for {topic} based on recent learning signals.'
  const UNNAMED = 'the current learning target'

  it.each([
    ['en', 'You have no assignments right now.'],
    ['de', 'Gerade hast du keine Aufgaben.'],
    ['fr', 'Tu n’as pas de devoirs pour le moment.'],
    ['it', 'Per ora non hai compiti.'],
  ])('%s says there are no assignments, not that there is nothing to do', async (lang, empty) => {
    await i18n.loadLanguages(lang)
    expect(i18n.getFixedT(lang)('practice:assignments.empty')).toBe(empty)
  })

  it.each([
    ['en', /STOA suggested .* your teacher said yes/],
    ['de', /STOA hat .* vorgeschlagen, und deine Lehrperson war einverstanden/],
    ['fr', /STOA a proposé .* ton enseignant a dit oui/],
    ['it', /STOA ha proposto .* il tuo insegnante ha detto sì/],
  ])('%s says STOA suggested it and the teacher said yes', async (lang, said) => {
    await i18n.loadLanguages(lang)
    const t = i18n.getFixedT(lang) as TFunction
    expect(getRecommendationRationale(APPROVED.replace('{topic}', 'fractions'), t)).toMatch(said)
  })

  it.each(['en', 'de', 'fr', 'it'])('%s has a whole sentence when no topic is named', async (lang) => {
    await i18n.loadLanguages(lang)
    const t = i18n.getFixedT(lang) as TFunction
    for (const sentence of [APPROVED, REVIEWED]) {
      const said = getRecommendationRationale(sentence.replace('{topic}', UNNAMED), t)
      expect(said).not.toMatch(/\{\{|learning target|Lernziel|obiettivo|objectif|goal/)
      expect(said).not.toMatch(/\b(zu|su|sur|on) (dein|il tuo|ton|your)\b/)
      expect(said.trim().length).toBeGreaterThan(20)
    }
  })
})
