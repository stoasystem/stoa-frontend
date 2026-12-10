/*
 * 卡 136 扁平星座的墨色。真源是 brand-tokens.css 里 [data-surface="sky"] 的 --starmap-* 与
 * --planet-* token；这里的 FLAT_INK 只是读不到 token 时（测试、离屏）的同值兜底，测试钉住两边相等。
 */
import type { FlatInk, MetaType } from '@/features/starmap/render/types'


export const FLAT_INK: FlatInk = {
  starRing: 'rgba(255, 255, 255, 0.85)',
  starFill: 'rgb(11, 14, 23)',
  litCore: 'rgb(234, 219, 180)',
  litDisc: 'rgba(212, 176, 106, 0.22)',
  line: 'rgba(255, 255, 255, 0.3)',
  lineLit: 'rgba(212, 176, 106, 0.95)',
  figureDot: 'rgba(255, 255, 255, 0.45)',
  fieldRing: 'rgba(255, 255, 255, 0.45)',
  dust: 'rgba(255, 255, 255, 0.5)',
  regionName: 'rgba(255, 255, 255, 0.75)',
  constellationName: 'rgb(174, 179, 196)',
  progressTrack: 'rgba(255, 255, 255, 0.18)',
  progressFill: 'rgb(212, 176, 106)',
  starLocked: 'rgb(95, 101, 120)',
  labelDim: 'rgb(138, 144, 166)',
  lineWalked: 'rgb(212, 176, 106)',
  lineProgress: 'rgba(212, 176, 106, 0.32)',
  lineReady: 'rgb(141, 147, 168)',
  lineLocked: 'rgb(95, 101, 120)',
  lineHalo: 'rgb(11, 14, 23)',
  planets: {
    saturn: { base: 'rgb(214, 190, 142)', light: 'rgb(234, 219, 182)', dark: 'rgb(172, 146, 100)', band: 'rgb(196, 169, 122)' },
    jupiter: { base: 'rgb(207, 160, 119)', light: 'rgb(230, 205, 175)', dark: 'rgb(156, 110, 74)', band: 'rgb(184, 132, 88)' },
    earth: { base: 'rgb(76, 125, 184)', light: 'rgb(134, 174, 218)', dark: 'rgb(51, 86, 138)', band: 'rgb(109, 168, 120)' },
    mars: { base: 'rgb(192, 105, 74)', light: 'rgb(219, 150, 118)', dark: 'rgb(143, 72, 50)', band: 'rgb(160, 82, 56)' },
    moon: { base: 'rgb(201, 199, 192)', light: 'rgb(226, 224, 218)', dark: 'rgb(155, 153, 147)', band: 'rgb(167, 165, 159)' },
  },
}

/** token 名与 FlatInk 字段的对应。 */
export const FLAT_TOKENS: Record<Exclude<keyof FlatInk, 'planets'>, string> = {
  starRing: '--starmap-star-ring',
  starFill: '--starmap-star-fill',
  litCore: '--starmap-lit-core',
  litDisc: '--starmap-lit-disc',
  line: '--starmap-line',
  lineLit: '--starmap-line-lit',
  figureDot: '--starmap-figure-dot',
  fieldRing: '--starmap-field-ring',
  dust: '--starmap-dust',
  regionName: '--starmap-region-name',
  constellationName: '--starmap-constellation-name',
  progressTrack: '--starmap-progress-track',
  progressFill: '--starmap-progress-fill',
  starLocked: '--starmap-star-locked',
  labelDim: '--starmap-label-dim',
  lineWalked: '--line-lit',
  lineProgress: '--line-progress',
  lineReady: '--line-ready',
  lineLocked: '--line-locked',
  lineHalo: '--line-halo',
}

/** 从 sky 面上的元素读墨色，读不到的用 FLAT_INK。 */
export function readFlatInk(read: (name: string) => string): FlatInk {
  const ink = { ...FLAT_INK, planets: { ...FLAT_INK.planets } }
  for (const [field, name] of Object.entries(FLAT_TOKENS) as [keyof typeof FLAT_TOKENS, string][]) ink[field] = read(name).trim() || FLAT_INK[field]
  for (const body of Object.keys(FLAT_INK.planets)) {
    const fallback = FLAT_INK.planets[body]
    const tone = (part: 'base' | 'light' | 'dark' | 'band') => read(`--planet-${body}-${part}`).trim() || fallback[part]
    ink.planets[body] = { base: tone('base'), light: tone('light'), dark: tone('dark'), band: tone('band') }
  }
  return ink
}

/** 画布所在 sky 面的墨色；不在文档里（测试的假画布）时为 FLAT_INK。 */
export function flatInkOf(element: unknown): FlatInk {
  if (typeof Element === 'undefined' || !(element instanceof Element) || typeof getComputedStyle !== 'function') return FLAT_INK
  const style = getComputedStyle(element)
  return readFlatInk((name) => style.getPropertyValue(name))
}

/** 卡 137：画布所在 sky 面的三种字族；读不到时都用 fallback。 */
export function fontsOf(element: unknown, fallback: string): { heading: string; body: string; number: string } {
  const read = (name: string) => {
    if (typeof Element === 'undefined' || !(element instanceof Element) || typeof getComputedStyle !== 'function') return ''
    return getComputedStyle(element).getPropertyValue(name).trim()
  }
  return { heading: read('--font-heading') || fallback, body: read('--font-body') || fallback, number: read('--font-number') || fallback }
}

/** 卡 137：t-meta 的字号、行高与字重，从画布所在元素的 CSS 变量读；读不到时用 brand-tokens 的桌面值。 */
export function metaTypeOf(element: unknown): MetaType {
  const read = (name: string) => {
    if (typeof Element === 'undefined' || !(element instanceof Element) || typeof getComputedStyle !== 'function') return NaN
    return parseFloat(getComputedStyle(element).getPropertyValue(name))
  }
  const or = (value: number, fallback: number) => (Number.isFinite(value) && value > 0 ? value : fallback)
  return { px: or(read('--type-meta-size'), META_FALLBACK.px), line: or(read('--type-meta-line'), META_FALLBACK.line), weight: or(read('--type-meta-weight'), META_FALLBACK.weight) }
}

export const META_FALLBACK: MetaType = { px: 13, line: 18, weight: 400 }
