/** Something kept through its change for another (`MotionTurn`): the same element comes in, a still copy goes out, and the subjects' tree that is one. */
import { act, cleanup, fireEvent, render } from '@testing-library/react'
import { useState } from 'react'
import { I18nextProvider } from 'react-i18next'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { DEMO_HORIZON_CHAPTERS, withDemoYears } from '@/dev/demo/mapYears'
import { demoKnowledgeMap } from '@/dev/preview/lighting'
import { ConstellationTree, type TreeMoments } from '@/features/starmap/components/ConstellationTree'
import { MapExtrasValue } from '@/features/starmap/fold/mapExtras'
import { projectStarMap } from '@/features/starmap/readModelSource'
import i18n from '@/i18n'
import { MotionTurn, orderOf, settledBox, settleWithin, SWAP_ROLES } from '@/motion'
import { fakeLayout } from '../fakes/layout'

const ORDER = ['one', 'two', 'three', 'four']
const WIDTH = 1000
const FAR = SWAP_ROLES.signs.sweep * WIDTH
let layout: ReturnType<typeof fakeLayout>
const pass = (ms: number) => act(() => vi.advanceTimersByTimeAsync(ms))
const $ = (selector: string) => document.querySelector<HTMLElement>(selector)
const live = () => $('[data-one]')!
const copies = () => [...document.querySelectorAll<HTMLElement>('[data-motion-copy]')]
const x = (element: HTMLElement) => Number(/translate\((-?[\d.e-]+)px/.exec(element.style.transform)?.[1] ?? 0)
const opacity = (element: HTMLElement) => Number(element.style.opacity || 1)

function reduce(reduced: boolean) {
  window.matchMedia = ((query: string) => ({ matches: reduced && query.includes('reduced-motion'), media: query, addEventListener() {}, removeEventListener() {} })) as never
}
beforeAll(async () => {
  await i18n.changeLanguage('en')
})
beforeEach(() => {
  reduce(false)
  layout = fakeLayout({ '[data-place], [data-place] *': [0, 0, WIDTH, 600] })
})
afterEach(() => {
  cleanup()
  layout.restore()
})

function Words({ id }: { id: string }) {
  const [pressed, setPressed] = useState(0)
  return (
    <button id="word" type="button" onClick={() => setPressed(pressed + 1)}>
      {id} {pressed}
    </button>
  )
}
function Place({ id, order = ORDER, onMoving }: { id: string; order?: readonly string[]; onMoving?: (now: boolean) => void }) {
  return (
    <div data-place>
      <MotionTurn id={id} role="signs" order={order} onMoving={onMoving} data-one>
        <Words id={id} />
      </MotionTurn>
    </div>
  )
}

describe('changed for another', () => {
  it('there from the first, it has no entrance', () => {
    render(<Place id="one" />)
    expect(live().style.cssText).toBe('')
    expect(copies()).toHaveLength(0)
  })

  it.each([
    ['on', 'two', 'three', 1],
    ['back', 'two', 'one', -1],
  ])('%s: the two go one way at one pace, never both to read, and it ends with nothing left on it', async (_, from, to, way) => {
    const { rerender } = render(<Place id={from} />)
    const element = live()
    fireEvent.click(element.querySelector('button')!)
    rerender(<Place id={to} />)
    // The same element, and what it knew.
    expect(live()).toBe(element)
    expect(element).toHaveTextContent(`${to} 1`)
    expect(x(element)).toBeCloseTo(way * FAR, 3)
    expect(settledBox(element)!.left).toBeCloseTo(-way * FAR, 3)
    const [copy] = copies()
    expect(copy).toHaveTextContent(`${from} 1`)
    expect(copy.inert).toBe(true)
    expect(copy).toHaveAttribute('aria-hidden', 'true')
    expect(copy).not.toHaveAttribute('data-one')
    expect(settledBox(copy)).toBeNull()
    expect(document.querySelectorAll('#word')).toHaveLength(1)
    for (let i = 0; i < 40 && copies().length > 0; i += 1) {
      expect(x(element) - x(copy)).toBeCloseTo(way * FAR, 3)
      expect(Math.min(opacity(element), opacity(copy))).toBeLessThan(0.1)
      await pass(16)
    }
    await pass(900)
    expect(copies()).toHaveLength(0)
    expect(element.style.cssText).toBe('')
  })

  it('one that is not in the order, or with no way known, only fades', async () => {
    const { rerender } = render(<Place id="one" />)
    rerender(<Place id="elsewhere" />)
    expect(x(live())).toBe(0)
    expect(opacity(live())).toBe(0)
    await pass(900)
    rerender(<Place id="one" order={orderOf('elsewhere', 'one', 0)} />)
    expect(x(live())).toBe(0)
    await pass(900)
    // And the way it is told, against the order of the row.
    rerender(<Place id="four" order={orderOf('one', 'four', -1)} />)
    expect(x(live())).toBeCloseTo(-FAR, 3)
  })

  it('again and again: one copy at the most, and from the second on always one that is seen', async () => {
    const { rerender } = render(<Place id="one" />)
    for (const [i, id] of ['two', 'three', 'four', 'three', 'two', 'one', 'two'].entries()) {
      rerender(<Place id={id} />)
      expect(live()).toHaveTextContent(id)
      for (let t = 0; t < 120; t += 40) {
        await pass(40)
        expect(copies().length).toBeLessThanOrEqual(1)
        if (i > 1) expect(opacity(live())).toBeGreaterThan(0.6)
      }
    }
    await pass(900)
    expect(copies()).toHaveLength(0)
    expect(live().style.cssText).toBe('')
  })

  it('straight back to the one still going: it turns round where it is', async () => {
    const { rerender } = render(<Place id="one" />)
    rerender(<Place id="two" />)
    await pass(64)
    const [was, much] = [x(copies()[0]), opacity(copies()[0])]
    expect(was).toBeLessThan(0)
    rerender(<Place id="one" />)
    expect(copies()).toHaveLength(0)
    expect(x(live())).toBeCloseTo(was, 3)
    expect(opacity(live())).toBeCloseTo(much, 3)
    await pass(900)
    expect(live().style.cssText).toBe('')
  })

  it('says when it is on its way, once each', async () => {
    const onMoving = vi.fn()
    const { rerender } = render(<Place id="one" onMoving={onMoving} />)
    expect(onMoving).not.toHaveBeenCalled()
    rerender(<Place id="two" onMoving={onMoving} />)
    await pass(80)
    rerender(<Place id="three" onMoving={onMoving} />)
    expect(onMoving.mock.calls).toEqual([[true]])
    await pass(900)
    expect(onMoving.mock.calls).toEqual([[true], [false]])
  })

  it('a picture of the page has it whole, in its place; gone from the page, it leaves no copy', () => {
    const { rerender, unmount } = render(<Place id="one" />)
    rerender(<Place id="two" />)
    act(() => settleWithin($('[data-place]')!))
    expect(live().style.cssText).toBe('')
    expect(copies()).toHaveLength(0)
    rerender(<Place id="three" />)
    unmount()
    expect(copies()).toHaveLength(0)
  })

  it('reduced motion: a fade in place', async () => {
    reduce(true)
    render(<Place id="one" />).rerender(<Place id="two" />)
    for (let i = 0; i < 20; i += 1) {
      for (const each of [live(), ...copies()]) expect(each.style.transform).toBe('')
      await pass(16)
    }
    expect(copies()).toHaveLength(0)
    expect(opacity(live())).toBe(1)
  })
})

describe('the subjects’ tree', () => {
  const mapFor = (subjectId: string) => projectStarMap(withDemoYears(demoKnowledgeMap(1000), 9), { subjectId, language: 'en' })
  const moments: { current: TreeMoments | null } = { current: null }
  const onMoved = vi.fn()
  const onPickChange = vi.fn()
  const corner = document.createElement('div')
  type Props = Partial<Parameters<typeof ConstellationTree>[0]>
  const tree = ({ subjectId = 'math', ...props }: Props = {}) => (
    <I18nextProvider i18n={i18n}>
      <MapExtrasValue value={{ studentYear: 9, lighthouses: [], horizonChapters: DEMO_HORIZON_CHAPTERS, provided: true }}>
        <div data-place>
          <ConstellationTree map={mapFor(subjectId)} subjectId={subjectId} subjectName={subjectId} wide width={WIDTH} top={0} bottom={600} reducedMotion={false} onOpen={vi.fn()} moments={moments} onMoved={onMoved} onPickChange={onPickChange} order={['math', 'physics', 'english']} corner={{ host: corner, buttonClass: '', place() {}, ceiling: () => null }} quiet {...props} />
        </div>
      </MapExtrasValue>
    </I18nextProvider>
  )
  const nodes = (root: ParentNode) => [...root.querySelectorAll<HTMLElement>('[data-tree-node]')].map((node) => node.dataset.treeNode!).filter((id) => !id.startsWith('horizon-'))
  const turns = () => [...document.querySelectorAll<HTMLElement>('[data-tree-turn]')]

  it('goes sideways with its route buttons; Murmi’s button and the sky behind it stay', async () => {
    const { rerender } = render(tree())
    const button = corner.querySelector('button')
    const frame = $('[data-constellation-tree]')!
    expect(button).not.toBeNull()
    rerender(tree({ subjectId: 'physics' }))
    expect(turns().map(x)).toEqual([FAR, FAR])
    expect(frame.style.transform).toBe('')
    expect(corner.querySelectorAll('button')).toHaveLength(1)
    expect(corner.querySelector('button')).toBe(button)
    expect(nodes(turns()[1]).every((id) => id.startsWith('physics'))).toBe(true)
    const copy = copies().find((each) => nodes(each).length > 0)!
    expect(nodes(copy).every((id) => id.startsWith('math'))).toBe(true)
    await pass(900)
    expect(copies()).toHaveLength(0)
    rerender(tree())
    expect(turns().map(x)).toEqual([-FAR, -FAR])
  })

  it('a planet is nowhere to light up while the tree is under way, and is looked for again once it is there', async () => {
    const { rerender } = render(tree())
    rerender(tree({ subjectId: 'physics' }))
    const star = mapFor('physics').stars.find((one) => nodes(turns()[1]).includes(one.nebulaId))!
    expect(moments.current!.turning()).toBe(true)
    expect(moments.current!.locate(star.unitId)).toMatchObject({ hidden: true })
    onMoved.mockClear()
    await pass(900)
    expect(onMoved).toHaveBeenCalled()
    expect(moments.current!.turning()).toBe(false)
  })

  it('come over to be picked: the card is that one’s and it has the focus at once, the last pick let go', async () => {
    const { rerender } = render(tree())
    const old = nodes(document)[0]
    fireEvent.click($(`[data-tree-node="${old}"]`)!)
    expect(onPickChange).toHaveBeenLastCalledWith(old)
    // On the subject's own map, folded away or on another route of it.
    const away = 'english-culture'
    rerender(tree({ subjectId: 'english', pick: { id: away, at: 1 } }))
    expect(turns()[1].querySelector('[data-tree-card]')).toHaveAttribute('data-tree-card', away)
    expect(document.activeElement).toHaveAttribute('data-tree-node', away)
    expect(document.activeElement!.closest('[data-motion-copy]')).toBeNull()
    expect(onPickChange).toHaveBeenLastCalledWith(away)
    await pass(900)
    expect(document.querySelectorAll('[data-tree-card]')).toHaveLength(1)
  })
})
