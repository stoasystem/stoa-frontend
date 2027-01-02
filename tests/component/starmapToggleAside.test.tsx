/*
 * The view toggle beside the zoom pair (a short phone, or Murmi's drawer up): it
 * takes a strip of the tree's right. The tree scrolls, so no planet and no name
 * may stand anywhere in that strip, whatever is scrolled to now.
 */
import { cleanup, render } from '@testing-library/react'
import { I18nextProvider } from 'react-i18next'
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest'
import { DEMO_HORIZON_CHAPTERS, withDemoYears } from '@/dev/demo/mapYears'
import { demoKnowledgeMap } from '@/dev/preview/lighting'
import { ConstellationTree, TREE } from '@/features/starmap/components/ConstellationTree'
import { CORNER_STACK_GAP } from '@/features/starmap/components/StarMapView'
import { MapExtrasValue } from '@/features/starmap/fold/mapExtras'
import { projectStarMap } from '@/features/starmap/readModelSource'
import i18n from '@/i18n'

/** The toggle is 46 wide. */
const ASIDE = 46 + CORNER_STACK_GAP
const HEIGHT = 296

beforeAll(async () => {
  await i18n.changeLanguage('en')
})
afterEach(cleanup)

const tree = (subjectId: string, width: number, aside: number, top = 0) => (
  <I18nextProvider i18n={i18n}>
    <MapExtrasValue value={{ studentYear: 1, lighthouses: [], horizonChapters: DEMO_HORIZON_CHAPTERS, provided: false }}>
      <ConstellationTree map={projectStarMap(withDemoYears(demoKnowledgeMap(1000), 1), { subjectId, language: 'en' })} subjectId={subjectId} subjectName={subjectId} wide={false} width={width} top={top} bottom={HEIGHT} aside={aside} reducedMotion onOpen={vi.fn()} />
    </MapExtrasValue>
  </I18nextProvider>
)
/** How far right each planet's button and name go, and how far down its button stands. */
const drawn = (container: HTMLElement) => {
  const names = [...container.querySelectorAll('mask rect')].slice(1)
  return [...container.querySelectorAll<HTMLElement>('li[data-tree-band]')].map((li, i) => ({
    id: li.querySelector('[data-tree-node]')!.getAttribute('data-tree-node')!,
    right: Math.max(parseFloat(li.style.left) + parseFloat(li.style.width), Number(names[i].getAttribute('x')) + Number(names[i].getAttribute('width'))),
    left: parseFloat(li.style.left),
    y: parseFloat(li.style.top) + parseFloat(li.style.width) / 2,
  }))
}

describe('the strip the view toggle takes beside the zoom pair', () => {
  it.each(['math', 'physics', 'german', 'english'].flatMap((subjectId) => [320, 360, 375, 390, 412, 430, 640].map((width) => [subjectId, width] as const)))(
    '%s, %i wide: no planet or name stands in it, nor in the pair’s own lane without it',
    (subjectId, width) => {
      for (const aside of [0, ASIDE]) {
        const { container } = render(tree(subjectId, width, aside))
        const nodes = drawn(container)
        expect(nodes.length).toBeGreaterThan(5)
        for (const node of nodes) {
          expect(node.right, `${node.id}, ${aside} aside`).toBeLessThanOrEqual(width - TREE.phone.right - aside)
          expect(node.left, `${node.id}, ${aside} aside`).toBeGreaterThanOrEqual(0)
        }
        cleanup()
      }
    },
  )

  it('keeps the next one where it is in the view as the strip is taken and given back', () => {
    const { container, rerender } = render(tree('math', 360, 0))
    const next = container.querySelector('[aria-current="step"]')!.getAttribute('data-tree-node')
    const scroll = container.querySelector<HTMLElement>('[data-tree-scroll]')!
    const inView = () => drawn(container).find((node) => node.id === next)!.y - scroll.scrollTop
    const before = inView()
    const height = () => Number(container.querySelector('[data-tree-scroll] svg')!.getAttribute('height'))
    const tall = height()
    rerender(tree('math', 360, ASIDE))
    expect(height()).not.toBe(tall)
    expect(inView()).toBeCloseTo(before)
    rerender(tree('math', 360, 0))
    expect(height()).toBe(tall)
    expect(inView()).toBeCloseTo(before)
  })

  it('keeps the one with the focus where it is, not the next one: Tab onto it may be what gave the strip back (#834)', () => {
    const { container, rerender } = render(tree('math', 360, ASIDE))
    const scroll = container.querySelector<HTMLElement>('[data-tree-scroll]')!
    const inView = (id: string) => drawn(container).find((node) => node.id === id)!.y - scroll.scrollTop
    const next = container.querySelector('[aria-current="step"]')!.getAttribute('data-tree-node')
    const other = drawn(container).find((node) => node.id !== next && inView(node.id) > 60 && inView(node.id) < HEIGHT - 60)!.id
    container.querySelector<HTMLElement>(`[data-tree-node="${other}"]`)!.focus()
    const before = inView(other)
    rerender(tree('math', 360, 0))
    expect(inView(other)).toBeCloseTo(before)
  })

  it('more room over the same foot, once the guide has gone: what is seen stays where it is on the screen', () => {
    const { container, rerender } = render(tree('math', 360, 0, 60))
    const scroll = container.querySelector<HTMLElement>('[data-tree-scroll]')!
    const onScreen = (top: number) => drawn(container).map((node) => top + node.y - scroll.scrollTop)
    const before = onScreen(60)
    expect(scroll.scrollTop).toBeGreaterThan(60)
    rerender(tree('math', 360, 0, 0))
    onScreen(0).forEach((y, i) => expect(y).toBeCloseTo(before[i]))
  })
})
