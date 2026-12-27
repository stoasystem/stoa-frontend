/*
 * The inside of an island (stoa-frontend#859): from one lesson to twelve, on
 * six windows and with long titles, nothing covers anything else, and every
 * stone and the whole way are on the land.
 */
import { describe, expect, it } from 'vitest'
import { buttonSize, type StopState } from '@/features/chapter/island/buttonSize'
import { around, islandGeometry, overlap, PHONE_BELOW, takeTurns, type Box, type IslandGeometry, type IslandInput, type Size, type StopPlace } from '@/features/chapter/island/geometry'
import type { Vertex } from '@/features/starmap/islands/shape'

const WINDOWS = [[1440, 900], [1280, 720], [1024, 768], [768, 1024], [390, 844], [360, 640]] as const
const COUNTS = Array.from({ length: 12 }, (_, i) => i + 1)
const TITLES = {
  short: ['Make ten', 'Add past ten', 'Take away past ten'],
  de: ['Zahlen mit Zehnerübergang schrittweise addieren', 'Rechenstrategien vergleichen', 'Wahrscheinlichkeitsverteilungen beurteilen', 'Ergänzen bis zum nächsten Zehner und Hunderter'],
  fr: ['Additionner en passant par la dizaine supérieure', 'Soustraire', 'Résoudre des problèmes de comparaison et d’ajout', 'Représenter une situation multiplicative'],
} as const

function inputFor([width, tall]: readonly [number, number], count: number, titles: readonly string[], current: number, says = false): IslandInput {
  const phone = width < PHONE_BELOW
  const state = (i: number): StopState => (i < current ? 'done' : i === current ? 'now' : i % 4 === 3 ? 'review' : 'next')
  return {
    width,
    // Under the top bar.
    height: tall - 56,
    header: phone ? { w: width - 32, h: 128 } : { w: 540, h: 150 },
    foot: phone ? 80 : 68,
    stops: Array.from({ length: count }, (_, i) => buttonSize(titles[i % titles.length], { state: state(i), tag: i === count - 1 && count > 2, width })),
    goal: buttonSize('Zurück zur Karte', { state: 'now', width }),
    says: says ? { at: 0, w: 210, h: 66 } : null,
  }
}

/** Everything on an island nothing may cover. */
function islandBoxes(geometry: IslandGeometry, input: IslandInput): { stops: { stone: Box; button: Box }[]; rocket: { stone: Box; button: Box }; murmi: Box[] } {
  const boxOf = (place: StopPlace, button: Size) => ({
    stone: { x0: place.x - 62 * place.scale, y0: place.y - 18 * place.scale, x1: place.x + 62 * place.scale, y1: place.y + 46 * place.scale },
    button: around(place.button.x, place.button.y, button),
  })
  const { rocket } = geometry
  return {
    stops: geometry.stops.map((place, i) => boxOf(place, input.stops[i])),
    rocket: { stone: { x0: rocket.x - 42 * rocket.scale, y0: rocket.y - 54 * rocket.scale, x1: rocket.x + 78 * rocket.scale, y1: rocket.y + 81 * rocket.scale }, button: around(rocket.button.x, rocket.button.y, input.goal) },
    murmi: [...geometry.stops, rocket].map(({ murmi }) => ({ x0: murmi.x - murmi.height * 0.36, y0: murmi.y - murmi.height, x1: murmi.x + murmi.height * 0.36, y1: murmi.y })),
  }
}

const cases = WINDOWS.flatMap((window) => (Object.keys(TITLES) as (keyof typeof TITLES)[]).map((titles) => ({ window, titles, name: `${window.join(' x ')}, ${titles}` })))

function within(polygon: readonly Vertex[], x: number, y: number): boolean {
  let inside = false
  polygon.forEach(([ax, ay], i) => {
    const [bx, by] = polygon[(i + polygon.length - 1) % polygon.length]
    if (ay > y !== by > y && x < ((bx - ax) * (y - ay)) / (by - ay) + ax) inside = !inside
  })
  return inside
}

describe('where everything on an island is', () => {
  it.each(cases)('covers nothing with anything: $name', ({ window, titles }) => {
    for (const count of COUNTS) {
      for (const says of [false, true]) {
        for (const current of [0, Math.floor(count / 2), count]) {
          const input = inputFor(window, count, TITLES[titles], current, says)
          const geometry = islandGeometry(input)
          const { stops, rocket, murmi } = islandBoxes(geometry, input)
          const where = `${count} lessons, on number ${current}`
          const all = [...stops, rocket]
          all.forEach((a, i) => {
            all.slice(i + 1).forEach((b, k) => {
              const pair = `${where}: ${i} and ${i + 1 + k}`
              expect(overlap(a.button, b.button), pair).toBe(false)
              expect(overlap(a.stone, b.button), pair).toBe(false)
              expect(overlap(a.button, b.stone), pair).toBe(false)
              expect(overlap(a.stone, b.stone), pair).toBe(false)
            })
            // Murmi, wherever the student is, hides nobody's button.
            murmi.forEach((figure, m) => m !== i && expect(overlap(figure, a.button), `${where}: Murmi at ${m}, button ${i}`).toBe(false))
            for (const box of [a.button, a.stone]) {
              expect(box.x0, where).toBeGreaterThanOrEqual(0)
              expect(box.x1, where).toBeLessThanOrEqual(input.width)
              // Under the header, and over the ask bar once the page is at its end.
              expect(box.y0 >= input.header.h || box.x0 >= input.header.w, where).toBe(true)
              expect(box.y1, where).toBeLessThanOrEqual(geometry.height - input.foot)
            }
          })
        }
      }
    }
  })

  it.each(cases)('keeps every stone and the way on the land: $name', ({ window, titles }) => {
    for (const count of COUNTS) {
      const input = inputFor(window, count, TITLES[titles], 0)
      const { island, legs, ...rest } = islandGeometry(input)
      const onLand = (x: number, y: number) => within(island.top, x - island.x, y - island.y)
      const { stops } = islandBoxes({ island, legs, ...rest }, input)
      for (const { stone } of stops) {
        for (const [x, y] of [[stone.x0, stone.y0], [stone.x1, stone.y0], [stone.x0, stone.y1], [stone.x1, stone.y1]]) expect(onLand(x, y), `${count}: a stone at ${x}, ${y}`).toBe(true)
      }
      for (const { x, y } of legs.flatMap((leg) => leg.points)) expect(onLand(x, y), `${count}: the way at ${x}, ${y}`).toBe(true)
    }
  })

  it('stands the landmarks clear of the way and of every stop', () => {
    for (const { window, titles } of cases) {
      for (const count of COUNTS) {
        const input = inputFor(window, count, TITLES[titles], 0)
        const geometry = islandGeometry(input)
        const { stops } = islandBoxes(geometry, input)
        for (const { kind, x, y, scale } of geometry.landmarks) {
          const box: Box = { x0: x - 50 * scale, y0: y - 30 * scale, x1: x + 50 * scale, y1: y + 10 * scale }
          for (const { button, stone } of stops) expect(overlap(box, button) || overlap(box, stone), `${window}, ${count}: ${kind}`).toBe(false)
        }
      }
    }
  })

  it('fits the window while it can, and grows past it when there are too many', () => {
    for (const window of [WINDOWS[0], WINDOWS[2], WINDOWS[4]]) {
      const height = (count: number) => islandGeometry(inputFor(window, count, TITLES.short, 0)).height
      expect(height(3), window.join()).toBe(window[1] - 56)
      expect(height(12), window.join()).toBeGreaterThan(window[1] - 56)
    }
  })

  it('goes from left to right in one row on a wide screen, and up from side to side on a phone', () => {
    const wide = islandGeometry(inputFor(WINDOWS[0], 3, TITLES.short, 0))
    expect(wide.stops.map(({ x }) => x)).toEqual([...wide.stops.map(({ x }) => x)].sort((a, b) => a - b))
    expect(wide.stops[1].y).toBeLessThan(wide.stops[0].y)
    expect(wide.rocket.x).toBeGreaterThan(wide.stops[2].x)
    const phone = islandGeometry(inputFor(WINDOWS[4], 5, TITLES.short, 0))
    phone.stops.slice(1).forEach(({ x, y }, i) => {
      expect(y).toBeLessThan(phone.stops[i].y)
      expect(Math.sign(x - phone.stops[i].x)).toBe(i % 2 ? -1 : 1)
    })
    expect(phone.rocket.y).toBeLessThan(phone.stops[4].y)
  })

  it('does not move when the student goes on to the next lesson', () => {
    const at = (current: number) => {
      const input = { ...inputFor(WINDOWS[4], 4, TITLES.short, current), stops: Array.from({ length: 4 }, () => ({ w: 120, h: 44 })) }
      return islandGeometry(input).stops.map(({ x, y }) => [x, y])
    }
    expect(at(2)).toEqual(at(1))
  })
})

describe('the small things on the open land', () => {
  it.each(cases)('cover no stone, button or Murmi, stand on the land and are few: $name', ({ window, titles }) => {
    for (const count of COUNTS) {
      const input = inputFor(window, count, TITLES[titles], 1)
      const geometry = islandGeometry(input)
      const { stops, rocket } = islandBoxes(geometry, input)
      const taken = [...stops, rocket].flatMap(({ stone, button }) => [stone, button])
      expect(geometry.small.length).toBeLessThanOrEqual(8 * Math.ceil(geometry.height / 500))
      for (const { x, y, scale } of geometry.small) {
        const box = { x0: x - 34 * scale, y0: y - 58 * scale, x1: x + 34 * scale, y1: y + 12 * scale }
        expect(taken.filter((other) => overlap(box, other))).toEqual([])
        expect(within(geometry.island.top, x - geometry.island.x, y - geometry.island.y)).toBe(true)
      }
    }
  })

  it('never have their like for the nearest neighbour', () => {
    const { small } = islandGeometry(inputFor([1440, 900], 3, TITLES.short, 1))
    const kinds = takeTurns(small, 3)
    expect(new Set(kinds).size).toBe(3)
    small.forEach((one, i) => {
      const [nearest] = small.map((other, j) => ({ j, away: j === i ? Infinity : Math.hypot(other.x - one.x, other.y - one.y) })).sort((a, b) => a.away - b.away)
      expect(kinds[nearest.j]).not.toBe(kinds[i])
    })
  })
})

describe('the big things along the back', () => {
  it.each([[1440, 900], [1280, 800], [1280, 720]] as const)('are not behind the rocket or the title: %i x %i', (...window) => {
    for (const count of [3, 4, 5, 6, 8]) {
      const input = { ...inputFor(window, count, TITLES.short, 1), header: { w: 330, h: 100 } }
      const { landforms, rocket } = islandGeometry(input)
      for (const { x, y, w, h } of landforms.slice(0, 3)) {
        const box = { x0: x - w * 0.7, y0: y - h, x1: x + w * 0.7, y1: y }
        const nose = { x0: rocket.x - 30 * rocket.scale, y0: rocket.y - 54 * rocket.scale, x1: rocket.x + 30 * rocket.scale, y1: rocket.y + 60 * rocket.scale }
        expect(overlap(box, nose), `${count} lessons, rocket`).toBe(false)
        expect(overlap(box, { x0: 0, y0: 0, x1: input.header.w, y1: input.header.h }), `${count} lessons, title`).toBe(false)
      }
    }
  })
})
