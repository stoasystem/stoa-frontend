/**
 * Card 136, follow-ups: the zoom pair is back at the bottom right, always shown,
 * and the help star is its mirror bottom left (`placeCornerControl`).
 * Whatever reaches into its corner -- the phone's carousel card, the learning
 * order, the phone's star sheet -- it stands 8 px over; out of room under the
 * top line, it steps out of the way. jsdom lays nothing out, so the boxes are
 * given by hand.
 */
import { afterEach, describe, expect, it } from 'vitest'
import { placeCornerControl } from '@/features/starmap/components/StarMapView'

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
      ['data-carousel-card', { left: 0, top: 700, width: 390, height: 80 }],
      ['data-star-sheet', { left: 0, top: 620, width: 390, height: 224 }],
      // A box short of the lane: not a floor.
      ['data-carousel-card', { left: 40, top: 500, width: 200, height: 80 }],
    ])
    placeCornerControl(root, zoom)
    expect(zoom.style.bottom).toBe(`${844 - 620 + 8}px`)
  })

  it('takes no floor from the learning order strip any more (gone, card 137 follow-up)', () => {
    const { root, zoom } = stageWith(phone, pair, [['data-learning-order', { left: 0, top: 700, width: 390, height: 80 }]])
    placeCornerControl(root, zoom)
    expect(zoom.style.bottom).toBe('')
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
