import { render } from '@testing-library/react'
import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { PLANET_BODIES } from '@/features/solarSystem/planetArt'
import { PlanetGlyph } from '@/features/solarSystem/PlanetGlyph'

const tokens = readFileSync('src/styles/brand-tokens.css', 'utf8')

describe('PlanetGlyph (card 136)', () => {
  it.each(PLANET_BODIES)('%s paints only with defined --planet-* tokens', (body) => {
    const { container } = render(<PlanetGlyph body={body} size="48px" />)
    const paints = [...container.querySelectorAll('[fill],[stroke]')]
      .flatMap((el) => [el.getAttribute('fill'), el.getAttribute('stroke')])
      .filter((v): v is string => !!v && v !== 'none')
    expect(paints.length).toBeGreaterThan(0)
    for (const paint of paints) {
      const name = /^var\((--planet-[a-z-]+)\)$/.exec(paint)?.[1]
      expect(name, paint).toBeTruthy()
      expect(tokens).toContain(`${name}:`)
    }
  })

  it('keeps clip paths apart when two of the same planet share a page', () => {
    const { container } = render(<><PlanetGlyph body="saturn" size="48px" /><PlanetGlyph body="saturn" size="48px" /></>)
    const ids = [...container.querySelectorAll('clipPath')].map((el) => el.id)
    expect(new Set(ids).size).toBe(ids.length)
    for (const el of container.querySelectorAll('[clip-path]')) {
      expect(ids).toContain(/url\(#(.+)\)/.exec(el.getAttribute('clip-path') ?? '')?.[1])
    }
  })

  it('is decorative without a label and named with one', () => {
    const { container, rerender } = render(<PlanetGlyph body="earth" size="48px" />)
    expect(container.querySelector('svg')?.getAttribute('aria-hidden')).toBe('true')
    rerender(<PlanetGlyph body="earth" size="48px" label="Englisch" />)
    expect(container.querySelector('svg[role=img]')?.getAttribute('aria-label')).toBe('Englisch')
  })
})
