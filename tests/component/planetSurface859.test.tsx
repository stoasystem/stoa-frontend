/* A constellation on its planet (stoa-frontend#859): what a keyboard and a screen reader find there, and what turns gold. */
import { fireEvent, render, screen, within } from '@testing-library/react'
import { I18nextProvider } from 'react-i18next'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { canvasOf } from '@/dev/surfaceData'
import { PlanetSurface, type PlanetSurfaceProps } from '@/features/starmap/surface/PlanetSurface'
import i18n from '@/i18n'

const PLACES = [
  { id: 'a', name: 'Adjectives', needs: [] },
  { id: 'b', name: 'Nouns', needs: ['a'] },
  { id: 'c', name: 'Pronouns', needs: [] },
  { id: 'd', name: 'Verbs', needs: ['c'] },
]
const PROGRESS = {
  a: { state: 'lit', done: 3, total: 3 },
  b: { state: 'in_progress', done: 1, total: 3 },
} as const

function surface(props: Partial<PlanetSurfaceProps> = {}) {
  const onSelect = vi.fn()
  const { container } = render(
    <I18nextProvider i18n={i18n}>
      <PlanetSurface subjectId="german" name="Word classes" places={PLACES} progress={PROGRESS} selectedId="b" currentId="b" onSelect={onSelect} {...canvasOf(390, 844)} {...props} />
    </I18nextProvider>,
  )
  const places = within(screen.getByRole('list', { name: 'Word classes' })).getAllByRole('button')
  const gold = (i: number) => [...places[i].querySelectorAll('[data-layer]')].filter((el) => el.getAttribute('fill')?.includes('gold')).map((el) => Number(el.getAttribute('data-layer'))).sort()
  return { container, onSelect, places, gold }
}

beforeEach(async () => {
  await i18n.changeLanguage('en')
})

describe('the places as controls', () => {
  it('are buttons in learning order, named with their state and lessons', () => {
    const { places } = surface()
    expect(places.map((place) => place.getAttribute('aria-label'))).toEqual([
      'Adjectives, Lit, 3 of 3 lessons done',
      'Nouns, In progress, 1 of 3 lessons done',
      'Pronouns, Ready to start, 0 of 3 lessons done',
      'Verbs, Ready to start, 0 of 3 lessons done',
    ])
  })

  it.each([[1440, 900], [1024, 768], [390, 844], [360, 640]])('are at least 44 px each way at %i × %i', (width, height) => {
    for (const place of surface(canvasOf(width, height)).places) {
      expect(parseFloat(place.style.width)).toBeGreaterThanOrEqual(44)
      expect(parseFloat(place.style.height)).toBeGreaterThanOrEqual(44)
    }
  })

  it('say which is chosen and which is next, and pass on a press', () => {
    const { places, onSelect } = surface({ selectedId: 'c' })
    expect(places.map((place) => place.getAttribute('aria-pressed'))).toEqual(['false', 'false', 'true', 'false'])
    expect(places.map((place) => place.getAttribute('aria-current'))).toEqual([null, 'step', null, null])
    fireEvent.click(places[3])
    expect(onSelect).toHaveBeenCalledExactlyOnceWith('d')
  })

  it('are all that a screen reader hears of the drawing', () => {
    const { container } = surface()
    const drawings = [...container.querySelectorAll('svg')]
    expect(drawings.length).toBeGreaterThan(PLACES.length)
    expect(drawings.filter((svg) => !svg.closest('[aria-hidden="true"]'))).toEqual([])
  })
})

describe('gold', () => {
  it('fills a place a layer at a time from the foot, one for each lesson', () => {
    const { gold } = surface()
    expect([gold(0), gold(1), gold(2)]).toEqual([[0, 1, 2], [0], []])
  })

  it('makes as many layers as there are lessons', () => {
    const { places, gold } = surface({ progress: { a: { state: 'in_progress', done: 2, total: 5 } } })
    expect(places[0].querySelectorAll('[data-layer]')).toHaveLength(5)
    expect(gold(0)).toEqual([0, 1])
  })

  it('puts a flag on a learned place only', () => {
    const { places } = surface()
    expect(places.map((place) => place.querySelectorAll('[data-part="flag"]').length)).toEqual([1, 0, 0, 0])
  })

  it('runs along the way as far as it has been learned', () => {
    const { container } = surface()
    const legs = [...container.querySelectorAll('[data-leg]')]
    expect(legs.map((leg) => leg.getAttribute('data-leg'))).toEqual(['land', 'sea', 'land'])
    expect(legs.map((leg) => leg.getAttribute('data-gold'))).toEqual([String(1 / 3), null, null])
  })

  it.each(['math', 'english', 'german', 'physics', 'chemistry'])('is nowhere before anything is learned in %s', (subjectId) => {
    const { container } = surface({ subjectId, progress: {}, currentId: null })
    expect(container.querySelectorAll('[fill*="gold"], [stroke*="gold"], [data-part="flag"]')).toHaveLength(0)
  })
})

describe('Murmi', () => {
  it('stands at the place the student is at, and nowhere without one', () => {
    const at = surface()
    expect([...at.container.querySelectorAll('li')].map((li) => li.querySelectorAll('.planet-surface__murmi').length)).toEqual([0, 1, 0, 0])
    at.container.remove()
    expect(surface({ currentId: null }).container.querySelector('.planet-surface__murmi')).toBeNull()
  })
})
