/**
 * Card 136, follow-ups: the zoom pair is back at the bottom right, always shown,
 * and the help star is its mirror bottom left (`placeCornerControl`).
 * Whatever reaches into its corner -- the phone's carousel card, the learning
 * order, the phone's star sheet -- it stands 8 px over; out of room under the
 * top line, it steps out of the way. jsdom lays nothing out, so the boxes are
 * given by hand.
 */
import { afterEach, describe, expect, it } from 'vitest'
import { CORNER_STACK_GAP, HORIZON_GAP, placeCornerControl, stackOverCorner } from '@/features/starmap/components/StarMapView'
import { HORIZON, horizonReach, horizonReachAt } from '@/features/starmap/render/constellations'

type Box = { left: number; top: number; width: number; height: number }
const rect = ({ left, top, width, height }: Box) =>
  ({ x: left, y: top, left, top, width, height, right: left + width, bottom: top + height, toJSON: () => ({}) }) as DOMRect

function stageWith(stage: Box, pair: Box, floors: Array<[string, Box]>, topLine = 0) {
  const root = document.createElement('div')
  root.getBoundingClientRect = () => rect(stage)
  if (topLine) root.style.setProperty('--starmap-top-line', `${topLine}px`)
  const zoom = document.createElement('div')
  zoom.getBoundingClientRect = () => rect(pair)
  root.append(zoom)
  for (const [attribute, box] of floors) {
    const element = document.createElement('div')
    element.setAttribute(attribute, '')
    element.getBoundingClientRect = () => rect(box)
    root.append(element)
  }
  document.body.append(root)
  return { root, zoom }
}

describe('the zoom pair in its corner (card 136, follow-up)', () => {
  afterEach(() => {
    document.body.replaceChildren()
  })

  // A 390 x 844 phone: the pair 48 x 92, 16 from the right and 16 over a 72 px composer.
  const phone = { left: 0, top: 0, width: 390, height: 844 }
  const pair = { left: 326, top: 664, width: 48, height: 92 }

  it('keeps its place over the composer when nothing reaches its corner', () => {
    const { root, zoom } = stageWith(phone, pair, [])
    zoom.style.bottom = '300px'
    placeCornerControl(root, zoom)
    expect(zoom.style.bottom).toBe('')
    expect(zoom.style.visibility).toBe('')
  })

  it('stands 8 px over the phone carousel card that spans the stage', () => {
    const { root, zoom } = stageWith(phone, pair, [['data-carousel-card', { left: 16, top: 560, width: 358, height: 272 }]])
    placeCornerControl(root, zoom)
    expect(zoom.style.bottom).toBe(`${844 - 560 + 8}px`)
  })

  it('takes the highest of the floors in its lane, and leaves one beside it out', () => {
    const { root, zoom } = stageWith(phone, pair, [
      ['data-constellation-nav', { left: 0, top: 700, width: 390, height: 80 }],
      ['data-star-sheet', { left: 0, top: 620, width: 390, height: 224 }],
      // A wide stage's centred bar, short of the lane: not a floor.
      ['data-constellation-nav', { left: 40, top: 500, width: 200, height: 80 }],
    ])
    placeCornerControl(root, zoom)
    expect(zoom.style.bottom).toBe(`${844 - 620 + 8}px`)
  })

  it('steps aside on a phone while an onboarding card is up, and stays on a wider stage', () => {
    const { root, zoom } = stageWith(phone, pair, [['data-about-you', { left: 0, top: 0, width: 390, height: 844 }]])
    placeCornerControl(root, zoom)
    expect(zoom.style.visibility).toBe('hidden')
    document.body.replaceChildren()
    const tablet = stageWith({ left: 0, top: 0, width: 600, height: 844 }, { ...pair, left: 536 }, [['data-about-you', { left: 0, top: 0, width: 600, height: 844 }]])
    placeCornerControl(tablet.root, tablet.zoom)
    expect(tablet.zoom.style.visibility).toBe('')
  })

  it('takes no floor from a box that reaches the stage’s top (one not laid out, or a full-height panel)', () => {
    const { root, zoom } = stageWith(phone, pair, [['data-star-sheet', { left: 0, top: 0, width: 390, height: 844 }]])
    placeCornerControl(root, zoom)
    expect(zoom.style.bottom).toBe('')
    expect(zoom.style.visibility).toBe('')
  })

  it('places the help star bottom left by the same rule (card 136 follow-up)', () => {
    const { root, zoom: star } = stageWith(phone, { left: 16, top: 708, width: 48, height: 48 }, [['data-carousel-card', { left: 16, top: 560, width: 358, height: 272 }]])
    placeCornerControl(root, star)
    expect(star.style.bottom).toBe(`${844 - 560 + 8}px`)
  })

  it('steps out of the way when a sheet leaves no room under the top line', () => {
    const { root, zoom } = stageWith(phone, pair, [['data-star-sheet', { left: 0, top: 200, width: 390, height: 644 }]], 140)
    placeCornerControl(root, zoom)
    expect(zoom.style.visibility).toBe('hidden')
  })
})

describe('the corner controls over the planet’s horizon (card 139 follow-up)', () => {
  afterEach(() => {
    document.body.replaceChildren()
  })

  it('reads the horizon as an arc: highest at the centre, lower towards the corners, as drawn', () => {
    expect(horizonReachAt(720, 1440, 1044)).toBeCloseTo(horizonReach(1044))
    expect(horizonReachAt(1416, 1440, 1044)).toBeLessThan(horizonReach(1044))
    expect(horizonReachAt(24, 1440, 1044)).toBeCloseTo(horizonReachAt(1416, 1440, 1044))
    // The circle is 2.4 times the stage's longer side: on a wide stage the corners stand well over the arc
    // (1440 x 1044: about 60 px lower there than at the centre).
    expect(horizonReach(1044) - horizonReachAt(24 + 46, 1440, 1044)).toBeGreaterThan(40)
    expect(horizonReachAt(24 + 46, 1440, 1044) + HORIZON_GAP).toBeLessThan(92)
    expect(horizonReachAt(0, 375, 756)).toBeLessThan(HORIZON.maxPx)
  })

  // A tall, narrow stage (a portrait tablet, 800 x 1300): the horizon at its most (96 + rim) and little curve under
  // the corners. The zoom pair 46 x 90, 24 right, 24 over a 68 px composer; the help star 46 x 46 on the left.
  const tall = { left: 0, top: 0, width: 800, height: 1300 }
  const pair = { left: 730, top: 1300 - 92 - 90, width: 46, height: 90 }
  const help = { left: 24, top: 1300 - 92 - 46, width: 46, height: 46 }

  it('stands 12 over the arc under it where the horizon rises over its place, measured on the side towards the centre', () => {
    for (const box of [pair, help]) {
      const { root, zoom } = stageWith(tall, box, [])
      placeCornerControl(root, zoom, true)
      const inner = box.left < 400 ? box.left + box.width : box.left
      const over = horizonReachAt(inner, 800, 1300) + HORIZON_GAP
      expect(over).toBeGreaterThan(92)
      expect(zoom.style.bottom).toBe(`${Math.ceil(over)}px`)
      document.body.replaceChildren()
    }
  })

  it('keeps its place over the composer when that is already over the arc, and when no horizon is drawn', () => {
    const page = { left: 0, top: 0, width: 1280, height: 744 }
    const low = stageWith(page, { left: 1210, top: 744 - 92 - 90, width: 46, height: 90 }, [])
    placeCornerControl(low.root, low.zoom, true)
    expect(low.zoom.style.bottom).toBe('')
    document.body.replaceChildren()
    const off = stageWith(tall, pair, [])
    placeCornerControl(off.root, off.zoom, false)
    expect(off.zoom.style.bottom).toBe('')
  })

  it('takes the higher of the carousel on a phone and the horizon', () => {
    const phone = { left: 0, top: 0, width: 375, height: 756 }
    const { root, zoom } = stageWith(phone, { left: 313, top: 756 - 92 - 90, width: 46, height: 90 }, [['data-carousel-card', { left: 16, top: 600, width: 343, height: 64 }]])
    placeCornerControl(root, zoom, true)
    expect(zoom.style.bottom).toBe(`${Math.ceil(Math.max(756 - 600 + 8, horizonReachAt(313, 375, 756) + HORIZON_GAP))}px`)
  })
})

describe('the constellation tree\'s view toggle stacked over the zoom pair (card 140, merge follow-up)', () => {
  afterEach(() => {
    document.body.replaceChildren()
  })

  // A control that lays itself out from its style, as the browser would: `right` / `bottom` from the stage's edges.
  function control(stage: Box, size: number, right: number) {
    const element = document.createElement('div')
    element.getBoundingClientRect = () => {
      const fromRight = element.style.right ? parseFloat(element.style.right) : right
      const fromBottom = element.style.bottom ? parseFloat(element.style.bottom) : 0
      return rect({ left: stage.left + stage.width - fromRight - size, top: stage.top + stage.height - fromBottom - size, width: size, height: size })
    }
    return element
  }
  const meets = (a: DOMRect, b: DOMRect) => a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom

  it('stands CORNER_STACK_GAP over the pair, in its lane, never on it (it covered "Zoom in" before)', () => {
    const phone = { left: 0, top: 0, width: 375, height: 812 }
    const { root, zoom } = stageWith(phone, { left: 313, top: 626, width: 46, height: 90 }, [])
    const toggle = control(phone, 46, 16)
    root.append(toggle)
    stackOverCorner(root, toggle, zoom)
    const t = toggle.getBoundingClientRect()
    expect(CORNER_STACK_GAP).toBeGreaterThanOrEqual(8)
    expect(CORNER_STACK_GAP).toBeLessThanOrEqual(12)
    expect(t.left).toBe(313)
    expect(626 - t.bottom).toBe(CORNER_STACK_GAP)
    expect(meets(t, zoom.getBoundingClientRect())).toBe(false)
  })

  it('goes beside the pair, level with its top, where there is no room over it under the top line, and says how much of the tree that takes (360 x 640)', () => {
    const small = { left: 0, top: 0, width: 360, height: 640 }
    const { root, zoom } = stageWith(small, { left: 298, top: 129, width: 46, height: 90 }, [])
    const toggle = control(small, 46, 16)
    root.append(toggle)
    expect(stackOverCorner(root, toggle, zoom)).toBe(0)
    root.style.setProperty('--starmap-top-line', '80px')
    expect(stackOverCorner(root, toggle, zoom)).toBe(46 + CORNER_STACK_GAP)
    const t = toggle.getBoundingClientRect()
    expect(t.top).toBe(129)
    expect(298 - t.right).toBe(CORNER_STACK_GAP)
    expect(meets(t, zoom.getBoundingClientRect())).toBe(false)
  })

  it('steps out of the way with the pair', () => {
    const phone = { left: 0, top: 0, width: 375, height: 812 }
    const { root, zoom } = stageWith(phone, { left: 313, top: 626, width: 46, height: 90 }, [])
    zoom.style.visibility = 'hidden'
    const toggle = control(phone, 46, 16)
    root.append(toggle)
    expect(stackOverCorner(root, toggle, zoom)).toBeNull()
    expect(toggle.style.visibility).toBe('hidden')
  })
})
