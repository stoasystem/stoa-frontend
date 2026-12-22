/**
 * 卡 139 补：手机上星系层底部的轮播卡（`[data-carousel-card]`）又高、顶边又在 60% 以上，
 * Murmi 停靠时没把它当底部控件，气泡落在 Ask 输入框上方、正盖住卡片。
 * `dockedPlace` 改按控件的中线判上下：高的轮播卡算底部，两侧半高的箭头仍算「旁边」。
 */
import { describe, expect, it } from 'vitest'
import { DOCKED_MIN_WIDTH, dockedPlace } from '@/features/starmap/components/MurmiBubble'

type Rect = { x0: number; y0: number; x1: number; y1: number }

const GUTTER = 16
const layer = { width: 375, height: 860 }
/** The phone's three-row top bar (card 139): the way back, the switcher, search. */
const topBar: Rect = { x0: 16, y0: 0, x1: 359, y1: 150 }
/** The carousel's card along the bottom: eyebrow, name, progress, two buttons, dots. */
const card: Rect = { x0: 16, y0: 470, x1: 359, y1: 840 }
/** The carousel's arrows at the constellation's height, on the edges. */
const prev: Rect = { x0: 4, y0: 360, x1: 48, y1: 404 }
const next: Rect = { x0: 327, y0: 360, x1: 371, y1: 404 }
/** Ask's docked composer. */
const composer: Rect = { x0: 12, y0: 800, x1: 363, y1: 846 }
const controls = [topBar, card, prev, next, composer]

const overlaps = (a: Rect, b: Rect) => a.x0 < b.x1 && a.x1 > b.x0 && a.y0 < b.y1 && a.y1 > b.y0

describe('Murmi docked on a phone over the constellation carousel', () => {
  it('stands above the tall carousel card, not on it', () => {
    const height = 150
    const place = dockedPlace({ x: 187, y: 220, size: 20 }, { height }, layer, controls)
    const bubble = { x0: place.x, y0: place.y, x1: place.x + place.width, y1: place.y + height }
    expect(overlaps(bubble, card)).toBe(false)
    expect(place.y).toBeGreaterThanOrEqual(topBar.y1 + GUTTER)
    if (place.side === 'docked-bottom') expect(bubble.y1).toBeLessThanOrEqual(card.y0 - GUTTER)
    else expect(place.y).toBe(topBar.y1 + GUTTER)
  })

  it('docks under the top bar when above the card would cover the star', () => {
    const height = 150
    const place = dockedPlace({ x: 187, y: 380, size: 20 }, { height }, layer, controls)
    expect(place).toMatchObject({ side: 'docked-top', y: topBar.y1 + GUTTER })
    expect(overlaps({ x0: place.x, y0: place.y, x1: place.x + place.width, y1: place.y + height }, card)).toBe(false)
  })

  it('does not take the arrows beside it for the floor', () => {
    // Without the card, the floor is the composer: the arrows at mid-height do not count.
    const place = dockedPlace({ x: 187, y: 200, size: 20 }, { height: 150 }, layer, [topBar, prev, next, composer])
    expect(place).toMatchObject({ side: 'docked-bottom', y: composer.y0 - GUTTER - 150 })
  })

  it('docks under the top bar when there is no room between it and the card', () => {
    const place = dockedPlace({ x: 187, y: 100, size: 20 }, { height: 400 }, layer, controls)
    expect(place).toMatchObject({ side: 'docked-top', y: topBar.y1 + GUTTER })
  })

  it('stops short of the left arrow as of the right one, at the arrows\' height', () => {
    // Under the top bar (the star is low), 166..466: across the arrows at 360..404.
    const height = 300
    const place = dockedPlace({ x: 187, y: 700, size: 20 }, { height }, layer, [topBar, prev, next, composer])
    expect(place).toMatchObject({ side: 'docked-top', y: topBar.y1 + GUTTER })
    const bubble = { x0: place.x, y0: place.y, x1: place.x + place.width, y1: place.y + height }
    expect(overlaps(bubble, prev)).toBe(false)
    expect(overlaps(bubble, next)).toBe(false)
    expect(place.x).toBe(prev.x1 + GUTTER / 2)
    expect(bubble.x1).toBe(next.x0 - GUTTER / 2)
    expect(place.width).toBeGreaterThanOrEqual(DOCKED_MIN_WIDTH)
  })

  it('keeps the edge gutter where nothing stands on the left', () => {
    const place = dockedPlace({ x: 187, y: 700, size: 20 }, { height: 300 }, layer, [topBar, next, composer])
    expect(place.x).toBe(GUTTER)
  })

  it('squeezed under the readable width between both arrows, takes the other dock clear of them', () => {
    const wideArrows: Rect[] = [
      { x0: 4, y0: 360, x1: 90, y1: 404 },
      { x0: 285, y0: 360, x1: 371, y1: 404 },
    ]
    const height = 300
    const place = dockedPlace({ x: 187, y: 700, size: 20 }, { height }, layer, [topBar, ...wideArrows, composer])
    expect(place).toMatchObject({ side: 'docked-bottom', y: composer.y0 - GUTTER - height, x: GUTTER })
    const bubble = { x0: place.x, y0: place.y, x1: place.x + place.width, y1: place.y + height }
    for (const arrow of wideArrows) expect(overlaps(bubble, arrow)).toBe(false)
  })
})
