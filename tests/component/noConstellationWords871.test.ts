/*
 * 产品里不再有星座（2026-12-29，#871、ADR 0008）：学科页上的每颗小球是一颗星球。
 * 四种语言的文案里都不能再出现「星座」「星云」，也不能出现真实星座的名字。键名与 {{占位符}} 是代码，不算文案。
 */
import { describe, expect, it } from 'vitest'
import { CONSTELLATIONS } from '@/features/starmap/constellation/constellationSky.data'

const FILES = import.meta.glob<Record<string, unknown>>('/src/i18n/locales/*/*.json', { eager: true, import: 'default' })

/** 整词；德语会拼成复合词（Sternbild-Sammlung、Sternbildname），所以词干在哪里出现都算。 */
const word = (stems: string) => new RegExp(`(?<!\\p{L})(?:${stems})(?!\\p{L})`, 'iu')
const FORBIDDEN = {
  en: word('constellations?|nebula[es]?'),
  de: /sternbild|konstellation|(?<!\p{L})nebel[ns]?(?!\p{L})/iu,
  fr: word('constellations?|nébuleuses?'),
  it: word('costellazion[ei]|nebulos[ae]'),
} as const
const LATIN = new RegExp(`(?<!\\p{L})(?:${CONSTELLATIONS.map((c) => c.la.replace(/\s+/gu, '\\s')).join('|')})(?!\\p{L})`, 'u')

/** 德语的「im Nebel」是雾（很远、还看不清的星球），不是星云。 */
const FOG = new Set(['de/starmap.json tree.fog'])

function texts(value: unknown, key = ''): [string, string][] {
  if (typeof value === 'string') return [[key, value.replace(/\{\{[^}]*\}\}/g, '')]]
  if (value === null || typeof value !== 'object') return []
  return Object.entries(value).flatMap(([name, child]) => texts(child, key ? `${key}.${name}` : name))
}

const forbiddenIn = (text: string) => [...Object.values(FORBIDDEN), LATIN].some((pattern) => pattern.test(text))

const SOURCES = import.meta.glob<string>('/src/**/*.{ts,tsx}', { eager: true, import: 'default', query: '?raw' })

describe('文案里没有星座（#871）', () => {
  it('源码里不用 Waypoints 图标：点连着线，看着就是星座', () => {
    expect(Object.keys(SOURCES).length).toBeGreaterThan(500)
    expect(Object.keys(SOURCES).filter((path) => /\bWaypoints\b/.test(SOURCES[path]))).toEqual([])
  })

  it.each(Object.keys(FORBIDDEN))('%s 的每个文案文件', (language) => {
    const own = Object.entries(FILES).filter(([path]) => path.includes(`/locales/${language}/`))
    expect(own.length).toBeGreaterThanOrEqual(14)
    const found = own.flatMap(([path, file]) => {
      const name = `${language}/${path.slice(path.lastIndexOf('/') + 1)}`
      return texts(file).flatMap(([key, text]) => (forbiddenIn(text) && !FOG.has(`${name} ${key}`) ? [`${name} ${key}: ${text}`] : []))
    })
    expect(found).toEqual([])
  })

  it('认得出四种语言的说法和真实星座的名字，不误伤别的词', () => {
    for (const text of ['All constellations', 'Far out in the nebula', 'Sternbild-Sammlung', 'Alle Sternbilder', 'weit im Nebel', 'Ta première constellation', 'la nébuleuse', 'Le tue costellazioni', 'nella nebulosa', 'Gemini · 3 / 8', 'Taurus', 'Leo Minor']) {
      expect(forbiddenIn(text), text).toBe(true)
    }
    for (const text of ['Planet collection', 'Der Stern leuchtet', 'Sternkarte', 'Nebeneinander', 'Une étoile s’allume', 'La tua mappa stellare']) {
      expect(forbiddenIn(text), text).toBe(false)
    }
  })
})
