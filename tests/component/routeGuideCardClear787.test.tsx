/*
 * Murmi's guide on a route (#787), stage 2's steps at the star's card: the
 * bubble beside the card, or beside its "Practise", never under it. Seen in
 * the design preview at 800 x 736: on the `card` step the bubble stood off
 * the card's middle by a glyph's gap (`SPOT_MAX`), not off its edges, so the
 * card (raised, z-20) covered the bubble's Skip / Back / Next by ~27 px.
 * Laid out by hand: jsdom lays out nothing, so each box is the preview's.
 * And when the card changes size after Murmi arrived, he moves clear again.
 */
import { act, render, waitFor } from '@testing-library/react'
import { useRef } from 'react'
import { I18nextProvider } from 'react-i18next'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { RouteGuideStep, type RouteStepId } from '@/features/starmap/route/RouteGuide'
import i18n from '@/i18n'

type Box = { left: number; top: number; width: number; height: number }

/** The scene under the page's header, at 800 x 736, as the preview lays it out. */
const SCENE: Box = { left: 0, top: 56, width: 800, height: 680 }
/** The star's card, bottom right on a wide screen (page px). */
let card: Box
/** Its "Practise", inside it. */
let practise: Box
/** Murmi's bubble as drawn: the default width, its height with the ways on. */
const BUBBLE = { width: 320, height: 156 }

function domRect({ left, top, width, height }: Box): DOMRect {
  return { left, top, width, height, x: left, y: top, right: left + width, bottom: top + height, toJSON: () => ({}) } as DOMRect
}

/** Every ResizeObserver made, to say a box changed size as the browser would. */
let observers: { callback: ResizeObserverCallback; targets: Element[] }[] = []

beforeEach(async () => {
  await i18n.changeLanguage('en')
  card = { left: 320, top: 442, width: 460, height: 274 }
  practise = { left: 340, top: 650, width: 420, height: 48 }
  observers = []
  vi.stubGlobal(
    'ResizeObserver',
    class {
      entry: { callback: ResizeObserverCallback; targets: Element[] }
      constructor(callback: ResizeObserverCallback) {
        this.entry = { callback, targets: [] }
        observers.push(this.entry)
      }
      observe(target: Element) {
        this.entry.targets.push(target)
      }
      unobserve() {}
      disconnect() {
        this.entry.targets = []
      }
    },
  )
  vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(function (this: HTMLElement) {
    if (this.hasAttribute('data-route-card')) return domRect(card)
    if (this.hasAttribute('data-route-practise')) return domRect(practise)
    if (this.hasAttribute('data-scene') || this.hasAttribute('data-roll') || this.hasAttribute('data-guide-bubble')) return domRect(SCENE)
    return domRect({ left: 0, top: 0, width: 0, height: 0 })
  })
  const size = (el: HTMLElement, layer: number, bubble: number) => (el.hasAttribute('data-guide-bubble') ? layer : el.tagName === 'ASIDE' ? bubble : 0)
  vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockImplementation(function (this: HTMLElement) {
    return size(this, SCENE.width, BUBBLE.width)
  })
  vi.spyOn(HTMLElement.prototype, 'clientHeight', 'get').mockImplementation(function (this: HTMLElement) {
    return size(this, SCENE.height, BUBBLE.height)
  })
  vi.spyOn(HTMLElement.prototype, 'offsetWidth', 'get').mockImplementation(function (this: HTMLElement) {
    return size(this, SCENE.width, BUBBLE.width)
  })
  vi.spyOn(HTMLElement.prototype, 'offsetHeight', 'get').mockImplementation(function (this: HTMLElement) {
    return size(this, SCENE.height, BUBBLE.height)
  })
})

afterEach(() => {
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

function Scene({ stepId }: { stepId: RouteStepId }) {
  const root = useRef<HTMLElement>(null)
  const scroller = useRef<HTMLDivElement>(null)
  return (
    <section ref={root} data-scene className="relative">
      <div ref={scroller} data-roll />
      <div className="absolute z-20">
        <div data-route-card>
          <button type="button" data-route-practise>
            Start practising
          </button>
        </div>
      </div>
      <RouteGuideStep
        stageId="practise"
        stepId={stepId}
        index={3}
        count={6}
        canBack
        root={root}
        scroller={scroller}
        start={null}
        onNext={() => {}}
        onBack={() => {}}
        onSkip={() => {}}
        onAbsent={() => {}}
        onScrolled={() => {}}
      />
    </section>
  )
}

function open(stepId: RouteStepId) {
  return render(
    <I18nextProvider i18n={i18n}>
      <MemoryRouter>
        <Scene stepId={stepId} />
      </MemoryRouter>
    </I18nextProvider>,
  )
}

/** The bubble where Murmi put it, in page px. */
function bubbleBox(container: HTMLElement): Box | null {
  const aside = container.querySelector<HTMLElement>('[data-guide-bubble] aside')
  const at = aside?.style.transform.match(/translate\((-?[\d.]+)px, (-?[\d.]+)px\)/)
  if (!aside || aside.style.visibility !== 'visible' || !at) return null
  return { left: SCENE.left + Number(at[1]), top: SCENE.top + Number(at[2]), ...BUBBLE }
}

function meets(a: Box, b: Box): boolean {
  return a.left < b.left + b.width && b.left < a.left + a.width && a.top < b.top + b.height && b.top < a.top + a.height
}

describe("Murmi's bubble at the star's card (#787, stage 2)", () => {
  it.each(['card', 'practise'] as const)('on the %s step it stands clear of the card, Next and all', async (stepId) => {
    const { container } = open(stepId)
    await waitFor(() => expect(bubbleBox(container)).not.toBeNull())
    const bubble = bubbleBox(container)!
    expect(meets(bubble, card), `bubble ${JSON.stringify(bubble)} under the card ${JSON.stringify(card)}`).toBe(false)
    expect(bubble.top).toBeGreaterThanOrEqual(SCENE.top)
  })

  it('is laid over the card, so even a bubble pushed against it is never under it', async () => {
    const { container } = open('card')
    await waitFor(() => expect(bubbleBox(container)).not.toBeNull())
    expect(container.querySelector('[data-guide-bubble]')!.className).toMatch(/\bz-30\b/)
  })

  it('moves clear again when the card grows after Murmi arrived', async () => {
    const { container } = open('card')
    await waitFor(() => expect(bubbleBox(container)).not.toBeNull())
    const before = bubbleBox(container)!
    // Let the bubble settle and stop following: the card is still.
    await new Promise((resolve) => setTimeout(resolve, 400))
    // The card fills in: taller, its top higher, its bottom where it was.
    card = { left: 320, top: 330, width: 460, height: 386 }
    expect(meets(before, card), 'the grown card would cover the bubble where it was').toBe(true)
    const watching = observers.filter((observer) => observer.targets.some((target) => target.hasAttribute('data-route-card')))
    expect(watching.length, 'something follows the card size').toBeGreaterThan(0)
    act(() => {
      for (const observer of watching) observer.callback([], {} as ResizeObserver)
    })
    await waitFor(() => expect(meets(bubbleBox(container)!, card)).toBe(false))
  })
})
