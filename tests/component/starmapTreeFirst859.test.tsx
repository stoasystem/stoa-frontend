/*
 * A subject opens on its tree (stoa-frontend#859): it is there, over a covered
 * canvas, as soon as there are stars. It used to wait until the canvas had said
 * which constellation its carousel stands on, and that carousel was to be seen
 * for half a second first.
 */
import { act, render } from '@testing-library/react'
import { I18nextProvider } from 'react-i18next'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { demoKnowledgeMap } from '@/dev/preview/lighting'
import { StarMapView } from '@/features/starmap/components/StarMapView'
import { StarMapEngine } from '@/features/starmap/engine/starMapEngine'
import { projectStarMap } from '@/features/starmap/readModelSource'
import i18n from '@/i18n'
import { fakeClock, recordingRenderer } from './starmapHarness'

afterEach(() => vi.restoreAllMocks())

function draw(width: number, height: number, { empty = false } = {}) {
  vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockReturnValue({ x: 0, y: 0, left: 0, top: 0, width, height, right: width, bottom: height, toJSON: () => ({}) } as DOMRect)
  const clock = fakeClock()
  const renderer = recordingRenderer()
  const map = projectStarMap(demoKnowledgeMap(1000), { subjectId: 'math', language: 'en' })
  const { container } = render(
    <I18nextProvider i18n={i18n}>
      <MemoryRouter>
        <div data-surface="sky">
          <StarMapView map={empty ? { ...map, stars: [] } : map} target={{ layer: 'map' }} onNavigate={vi.fn()} onOpenCluster={vi.fn()} scheduler={clock} createRendererFor={() => renderer} />
        </div>
      </MemoryRouter>
    </I18nextProvider>,
  )
  return { container, clock, renderer }
}

const cover = (container: HTMLElement) => container.querySelector<HTMLElement>('[data-starmap-tree-sky]')

describe('a subject on its first render', () => {
  it.each([[1440, 900], [390, 844]])('has its tree over a covered canvas before the canvas has drawn or named a carousel (%i × %i)', (width, height) => {
    const named = vi.spyOn(StarMapEngine.prototype as unknown as { emitCarousel: () => void }, 'emitCarousel')
    const { container, renderer } = draw(width, height)
    // No frame has run, so nothing has been reported from the canvas.
    expect(renderer.frames).toHaveLength(0)
    expect(named).not.toHaveBeenCalled()
    expect(container.querySelectorAll('[data-constellation-tree] [data-tree-node]').length).toBeGreaterThan(5)
    expect(cover(container)).toBeInTheDocument()
    // `MotionAside` hides what is away.
    expect(cover(container)).not.toHaveAttribute('hidden')
    expect(cover(container)!.style.opacity).not.toBe('0')
    expect(container.querySelector('[data-carousel-card], [data-carousel-title]')).toBeNull()
  })

  it('keeps them once the canvas has', () => {
    const { container, clock, renderer } = draw(1440, 900)
    act(() => clock.advance(1500))
    expect(renderer.frames.length).toBeGreaterThan(0)
    expect(container.querySelector('[data-constellation-tree] [data-tree-node]')).not.toBeNull()
    expect(cover(container)).toBeInTheDocument()
    expect(container.querySelector('[data-carousel-card]')).toBeNull()
  })

  it('has no tree without stars', () => {
    expect(draw(1440, 900, { empty: true }).container.querySelector('[data-constellation-tree]')).toBeNull()
  })
})
