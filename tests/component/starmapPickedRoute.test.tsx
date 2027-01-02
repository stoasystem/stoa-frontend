/*
 * With a planet picked, what is on its route is drawn in full, learned or not;
 * only what is off the route is dimmed.
 */
import { fireEvent } from '@testing-library/react'
import { beforeAll, describe, expect, it } from 'vitest'
import i18n from '@/i18n'
import { drawPickTree } from './fixtures/pickTree'

const FOG = '0.5'
const FADE = '0.18'

beforeAll(async () => {
  await i18n.changeLanguage('en')
})

const node = (id: string) => document.querySelector<HTMLElement>(`[data-tree-node="${id}"]`)!
const item = (id: string) => node(id).closest('li')!
const idsOf = (selector: string) => [...document.querySelectorAll<HTMLElement>(`${selector} [data-tree-node]`)].map((e) => e.dataset.treeNode!)

describe('the planets on a picked planet’s route', () => {
  it.each([[1280], [375]])('are not dimmed in the fog or on the horizon; those off it are (window %i wide)', (width) => {
    drawPickTree('math', width)
    const quiet = [...idsOf('[data-tree-band="fog"]'), ...idsOf('[data-tree-band="horizon"]')]
    for (const id of quiet) expect(node(id).style.opacity, id).toBe(FOG)
    expect(document.querySelector('[data-tree-on-pick]')).toBeNull()

    fireEvent.click(node('math-calculus'))
    const onRoute = idsOf('li:not([data-tree-faded])')
    for (const band of ['fog', 'horizon']) expect(onRoute.filter((id) => id !== 'math-calculus' && item(id).dataset.treeBand === band), band).not.toEqual([])
    for (const id of onRoute) {
      expect(node(id).style.opacity, id).toBe('')
      expect(item(id), id).toHaveAttribute('data-tree-on-pick')
    }
    const off = idsOf('li[data-tree-faded]')
    expect(off.filter((id) => quiet.includes(id))).not.toEqual([])
    for (const id of off) expect(node(id).style.opacity, id).toBe(FADE)

    // Another one pointed at: the picked one stays as it is.
    fireEvent.pointerMove(node(onRoute.find((id) => id !== 'math-calculus')!), { pointerType: 'mouse' })
    expect(node('math-calculus').style.opacity).toBe('')

    fireEvent.pointerLeave(node(onRoute.find((id) => id !== 'math-calculus')!))
    fireEvent.keyDown(window, { key: 'Escape' })
    expect(document.querySelector('[data-tree-on-pick]')).toBeNull()
    for (const id of quiet.filter((id) => id !== 'math-calculus')) expect(node(id).style.opacity, id).toBe(FOG)
  })

  it('are not dimmed when they come from the unfolded Foundations', () => {
    drawPickTree('math', 1280)
    fireEvent.click(document.querySelector('[data-tree-foundations]')!)
    const folded = idsOf('[data-tree-band="folded"]')
    for (const id of folded) expect(node(id), id).toHaveClass('starmap-tree-node-presumed')
    fireEvent.click(node(folded[0]))
    expect(node(folded[0])).not.toHaveClass('starmap-tree-node-presumed')
  })
})
