/** Another route of the subject on the star map: its tree comes in from the side its button stands on, the buttons stay, and the ground under the chosen one goes there. */
import { act, cleanup, fireEvent, render } from '@testing-library/react'
import { I18nextProvider } from 'react-i18next'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { DEMO_HORIZON_CHAPTERS, withDemoYears } from '@/dev/demo/mapYears'
import { demoKnowledgeMap } from '@/dev/preview/lighting'
import { ConstellationTree } from '@/features/starmap/components/ConstellationTree'
import { MapExtrasValue } from '@/features/starmap/fold/mapExtras'
import { projectStarMap } from '@/features/starmap/readModelSource'
import { routesOf } from '@/features/starmap/routes/subjectRoutes'
import i18n from '@/i18n'
import { MotionMark, settleWithin, SWAP_ROLES } from '@/motion'
import { fakeLayout } from '../fakes/layout'

const WIDTH = 1000
const FAR = SWAP_ROLES.signs.sweep * WIDTH
let layout: ReturnType<typeof fakeLayout>
const pass = (ms: number) => act(() => vi.advanceTimersByTimeAsync(ms))
const $ = (selector: string) => document.querySelector<HTMLElement>(selector)
const x = (element: HTMLElement) => Number(/translate\((-?[\d.e-]+)px/.exec(element.style.transform)?.[1] ?? 0)
const mark = () => $('[data-motion-mark]')!
const sides = () => [...mark().style.transform.matchAll(/-?[\d.]+(?=px)/g)].map(Number).concat(parseFloat(mark().style.width), parseFloat(mark().style.height))

function reduce(reduced: boolean) {
  window.matchMedia = ((query: string) => ({ matches: reduced && query.includes('reduced-motion'), media: query, addEventListener() {}, removeEventListener() {} })) as never
}
beforeAll(async () => {
  await i18n.changeLanguage('en')
})
beforeEach(() => reduce(false))
afterEach(() => {
  cleanup()
  layout.restore()
})

describe('the ground under the chosen one', () => {
  const Row = ({ at, names = ['a', 'b', 'c'] }: { at: string | null; names?: string[] }) => (
    <div data-row>
      <MotionMark at={at} find={(row) => row.querySelector(`[data-name="${at}"]`)} />
      {names.map((name) => (
        <button key={name} data-name={name} />
      ))}
    </div>
  )
  beforeEach(() => {
    // Two on the first row, the third under them: wider, and higher.
    layout = fakeLayout({ '[data-row]': [100, 50, 300, 90], '[data-name="a"]': [103, 53, 100, 40], '[data-name="b"]': [203, 53, 140, 40], '[data-name="c"]': [103, 93, 200, 44] })
  })

  it('is there from the first, first in the row and not to be heard', () => {
    render(<Row at="a" />)
    expect(sides()).toEqual([3, 3, 100, 40])
    expect(mark().parentElement!.firstElementChild).toBe(mark())
    expect(mark()).toHaveAttribute('aria-hidden', 'true')
  })

  it('goes to the next, over rows too, without a jump and never past it', async () => {
    const { rerender } = render(<Row at="b" />)
    rerender(<Row at="c" />)
    expect(sides()).toEqual([103, 3, 140, 40])
    let last = sides()
    for (let t = 0; t < 700; t += 16) {
      await pass(16)
      const [left, top, width] = sides()
      expect(left).toBeLessThanOrEqual(last[0])
      expect(last[0] - left).toBeLessThan(30)
      expect(left).toBeGreaterThanOrEqual(3)
      expect(top).toBeGreaterThanOrEqual(last[1])
      expect(width).toBeGreaterThanOrEqual(last[2])
      last = sides()
    }
    expect(sides()).toEqual([3, 43, 200, 44])
  })

  it('chosen again on the way, it goes on from where it is', async () => {
    const { rerender } = render(<Row at="a" />)
    rerender(<Row at="b" />)
    await pass(80)
    const was = sides()
    expect(was[0]).toBeGreaterThan(3)
    expect(was[0]).toBeLessThan(103)
    rerender(<Row at="a" />)
    sides().forEach((side, i) => expect(side).toBeCloseTo(was[i], 3))
    await pass(900)
    expect(sides()).toEqual([3, 3, 100, 40])
  })

  it('laid out elsewhere, or with reduced motion, it is simply there; nothing chosen, it is not seen', () => {
    const { rerender } = render(<Row at="a" />)
    layout.boxes['[data-name="a"]'] = [120, 53, 90, 40]
    rerender(<Row at="a" />)
    expect(sides()).toEqual([20, 3, 90, 40])
    rerender(<Row at={null} />)
    expect(mark().style.visibility).toBe('hidden')
    rerender(<Row at="b" />)
    expect(mark().style.visibility).toBe('')
    expect(sides()).toEqual([103, 3, 140, 40])
    cleanup()
    reduce(true)
    render(<Row at="a" />).rerender(<Row at="c" />)
    expect(sides()).toEqual([3, 43, 200, 44])
  })

  it('a picture of the page has it in its place', () => {
    render(<Row at="a" />).rerender(<Row at="b" />)
    act(() => settleWithin($('[data-row]')!))
    expect(sides()).toEqual([103, 3, 140, 40])
  })
})

describe('the routes of a subject', () => {
  const routes = routesOf('math').map((one) => one.id)
  const maps = new Map(['math', 'physics', 'english'].map((id) => [id, projectStarMap(withDemoYears(demoKnowledgeMap(1000), 9), { subjectId: id, language: 'en' })]))
  type Props = Partial<Parameters<typeof ConstellationTree>[0]>
  const tree = ({ subjectId = 'math', ...props }: Props = {}) => (
    <I18nextProvider i18n={i18n}>
      <MapExtrasValue value={{ studentYear: 9, lighthouses: [], horizonChapters: DEMO_HORIZON_CHAPTERS, provided: true }}>
        <div data-place>
          <ConstellationTree map={maps.get(subjectId)!} subjectId={subjectId} subjectName={subjectId} wide width={WIDTH} top={0} bottom={600} reducedMotion={false} onOpen={vi.fn()} order={['math', 'physics', 'english']} {...props} />
        </div>
      </MapExtrasValue>
    </I18nextProvider>
  )
  const NOW = ':not([data-motion-copy] *)'
  const button = (id: string) => $(`[data-route="${id}"]${NOW}`)!
  const shown = () => $(`[data-route][aria-pressed="true"]${NOW}`)!.dataset.route!
  const turns = () => [...document.querySelectorAll<HTMLElement>('[data-tree-turn]')]
  const copies = () => [...document.querySelectorAll<HTMLElement>('[data-motion-copy]')].filter((one) => one.querySelector('[data-tree-node]'))
  const first = (id: string) => routesOf('math').find((one) => one.id === id)!.regionIds[0]
  beforeEach(() => {
    layout = fakeLayout({ '[data-place], [data-place] *': [0, 0, WIDTH, 600] })
  })

  it('side by side as their buttons: on and back, while the bar and what has the focus stay', async () => {
    render(tree({ pick: { id: first(routes[1]), at: 1 } }))
    await pass(900)
    expect(shown()).toBe(routes[1])
    for (const [to, way] of [[routes[2], 1], [routes[0], -1], [routes[3], 1]] as const) {
      const pressed = button(to)
      act(() => pressed.focus())
      fireEvent.click(pressed)
      expect(shown()).toBe(to)
      expect(turns().map(x)).toEqual([0, way * FAR])
      expect(copies()).toHaveLength(1)
      expect(document.activeElement).toBe(pressed)
      expect(button(to)).toBe(pressed)
      await pass(900)
      expect(copies()).toHaveLength(0)
      expect(turns()[1].style.cssText).toBe('')
    }
  })

  it('opened, it is simply there; so is the first route it settles on, and the one before that is a change again', async () => {
    const { rerender } = render(tree({ standing: null }))
    expect(turns().map(x)).toEqual([0, 0])
    const from = shown()
    const other = routes.find((id) => id !== from)!
    rerender(tree({ standing: first(other) }))
    expect(shown()).toBe(other)
    expect(turns().map(x)).toEqual([0, 0])
    expect(copies()).toHaveLength(0)
    fireEvent.click(button(from))
    expect(Math.abs(x(turns()[1]))).toBeCloseTo(FAR, 3)
  })

  it('settling on another constellation later on goes there as a press does', async () => {
    const { rerender } = render(tree({ standing: first(routes[0]) }))
    rerender(tree({ standing: first(routes[2]) }))
    expect(shown()).toBe(routes[2])
    expect(turns().map(x)).toEqual([0, FAR])
  })

  it('subject and route both another: one motion, the subject’s, and its buttons go with it', async () => {
    const away = 'english-culture'
    const { rerender } = render(tree())
    rerender(tree({ subjectId: 'english', pick: { id: away, at: 1 } }))
    expect(turns().map(x)).toEqual([FAR, FAR])
    expect(copies()).toHaveLength(1)
    await pass(900)
    rerender(tree())
    expect(turns().map(x)).toEqual([-FAR, -FAR])
  })

  it('straight back while the last one is still going: it turns round, and one copy at the most', async () => {
    render(tree())
    const from = shown()
    const other = routes[(routes.indexOf(from) + 1) % routes.length]
    fireEvent.click(button(other))
    await pass(64)
    const was = x(copies()[0])
    fireEvent.click(button(from))
    expect(x(turns()[1])).toBeCloseTo(was, 3)
    expect(copies()).toHaveLength(0)
    await pass(900)
    expect(turns()[1].style.cssText).toBe('')
  })
})
