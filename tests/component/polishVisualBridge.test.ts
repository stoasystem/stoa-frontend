import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'

/*
 * The old pages read the accent as an HSL triplet from legacy-bridge.css. When
 * brand-tokens.css changed its accent the bridge was left behind, and one card
 * showed two blues. The three accent triplets must mean today's tokens.
 */
const read = (name: string) => readFileSync(`src/styles/${name}`, 'utf8')

function hexOf(triplet: string): string {
  const [h, s, l] = triplet.replace(/%/g, '').split(/\s+/).map(Number)
  const chroma = (s / 100) * Math.min(l / 100, 1 - l / 100)
  const channel = (n: number) => {
    const k = (n + h / 30) % 12
    const value = l / 100 - chroma * Math.max(-1, Math.min(k - 3, 9 - k, 1))
    return Math.round(value * 255).toString(16).padStart(2, '0')
  }
  return `#${channel(0)}${channel(8)}${channel(4)}`.toUpperCase()
}

function valueOf(css: string, name: string): string {
  const match = new RegExp(`^\\s*--${name}:\\s*([^;]+);`, 'm').exec(css)
  if (!match) throw new Error(`--${name} is not defined`)
  return match[1].trim()
}

describe('the legacy colour bridge', () => {
  it.each(['accent', 'accent-pressed', 'accent-tint'])('--legacy-%s is the current --%s', (name) => {
    expect(hexOf(valueOf(read('legacy-bridge.css'), `legacy-${name}`)))
      .toBe(valueOf(read('brand-tokens.css'), name).toUpperCase())
  })
})
