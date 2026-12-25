/*
 * Murmi's guide on a phone (#787): over Ask's bar its bubble cuts no planet's
 * name in half -- the tree is scrolled for it -- also where the bubble is up
 * before the tree is, or the tree only gets its size a moment later, as when a
 * part is started from the star's panel. A scroll of the student's own after
 * that is left alone.
 */
import { act, cleanup, render, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { GuideBubble } from '@/features/guide/GuideBubble'
import { GuideLayer } from '@/features/guide/GuideLayer'
import { resetGuide } from '@/store/guideStore'
import '@/i18n'

const rect = (left: number, top: number, width: number, height: number) => ({ x: left, y: top, left, top, width, height, right: left + width, bottom: top + height, toJSON: () => ({}) }) as DOMRect
const [BAR_TOP, BUBBLE, VIEW] = [770, 174, 600]
/** On screen while the tree is scrolled by `TREE_AT`: a name the bubble's top edge (586) goes through. */
const [NAME_AT, NAME_TALL, TREE_AT] = [576, 20, 700]

beforeEach(() => {
  vi.stubGlobal('innerWidth', 390)
  vi.stubGlobal('innerHeight', 844)
  document.body.innerHTML = '<div data-ask-docked><div data-composer></div></div>'
  vi.spyOn(HTMLElement.prototype, 'offsetWidth', 'get').mockReturnValue(366)
  vi.spyOn(HTMLElement.prototype, 'offsetHeight', 'get').mockReturnValue(BUBBLE)
  vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(function (this: HTMLElement) {
    if (this.matches('[data-composer]')) return rect(12, BAR_TOP, 366, 60)
    if (this.matches('[data-tree-scroll]')) return rect(0, 160, 390, VIEW)
    const scrolled = (this.closest('[data-tree-scroll]')?.scrollTop ?? 0) - TREE_AT
    if (this.matches('[data-tree-name]')) return rect(120, NAME_AT - scrolled, 150, NAME_TALL)
    if (this.matches('[data-tree-node]')) return rect(170, NAME_AT - 60 - scrolled, 50, 50)
    return rect(12, BAR_TOP - 10 - BUBBLE, 366, BUBBLE)
  })
})

afterEach(() => {
  cleanup()
  resetGuide()
  document.body.innerHTML = ''
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

function growTree(size = 1600) {
  const tree = document.createElement('div')
  tree.dataset.treeScroll = ''
  tree.innerHTML = '<button data-tree-node="a"></button><span data-tree-name="a">Times &amp; divide</span>'
  let tall = size
  Object.defineProperties(tree, { clientHeight: { get: () => VIEW }, scrollHeight: { get: () => tall } })
  tree.scrollTop = TREE_AT
  tree.scrollBy = vi.fn((to: ScrollToOptions) => void (tree.scrollTop += to.top ?? 0)) as never
  document.body.append(tree)
  return { tree, resize: (to: number) => (tall = to) }
}

function guide() {
  return render(
    <>
      <GuideBubble id="advanced.review" title="Reviewing" body="I sit at the top of the map." find={() => ({ els: [] })} dock={() => 'composer'} ways={{ kind: 'next', buttons: null }} onLeave={() => {}} />
      <GuideLayer />
    </>,
  )
}
const up = () => waitFor(() => expect(document.querySelector('[data-guide-bubble] [data-shown]')).not.toBeNull(), { timeout: 4000 })
const rest = () => act(() => new Promise((resolve) => setTimeout(resolve, 900)))
/** How far the name is over the bubble's top edge: none of it, or all. */
const cut = () => {
  const { top, bottom } = document.querySelector('[data-tree-name]')!.getBoundingClientRect()
  const edge = BAR_TOP - 10 - BUBBLE
  return top < edge - 1 && bottom > edge
}

it('scrolls the tree clear when the tree was there first', async () => {
  const { tree } = growTree()
  expect(cut()).toBe(true)
  guide()
  await up()
  await rest()
  expect(tree.scrollBy).toHaveBeenCalled()
  expect(cut()).toBe(false)
})

it('and when the tree comes after the bubble', async () => {
  guide()
  await up()
  await rest()
  growTree()
  expect(cut()).toBe(true)
  await waitFor(() => expect(cut()).toBe(false), { timeout: 3000 })
})

it('and when the tree gets its size, and with it its place, a moment later', async () => {
  guide()
  await up()
  const { tree, resize } = growTree(1500)
  tree.scrollTop = 0
  await act(() => new Promise((resolve) => setTimeout(resolve, 500)))
  resize(1600)
  tree.scrollTop = TREE_AT
  expect(cut()).toBe(true)
  await waitFor(() => expect(cut()).toBe(false), { timeout: 3000 })
})

it('leaves a scroll of the student’s own alone', async () => {
  const { tree } = growTree()
  guide()
  await up()
  await rest()
  const calls = vi.mocked(tree.scrollBy).mock.calls.length
  tree.scrollTop = TREE_AT
  tree.dispatchEvent(new Event('scroll'))
  await rest()
  expect(vi.mocked(tree.scrollBy).mock.calls).toHaveLength(calls)
  expect(tree.scrollTop).toBe(TREE_AT)
})
