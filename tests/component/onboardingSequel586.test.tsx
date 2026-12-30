/**
 * The onboarding goes on past "Integers" (#586):
 *
 *   1. the first landing's bubble over the carousel's card (whose "Start"
 *      is the way in) offers "Find my own star" beside "Look around first";
 *   2. taking it hands over to the docked composer: focused, highlighted once,
 *      two or three things to say for the landing star's subject, one of which
 *      goes out at a tap, in a conversation of its own, and finds its star as
 *      any answer does (#489); Escape or opening Ask ends the offer;
 *   3. on the practice stage, a student new to Ask who seems stuck -- a first
 *      wrong answer, or a minute without answering -- is shown where Ask is
 *      (the edge tab on a wide screen, the docked composer on a phone), once
 *      per account: not on arrival, not for a student who has asked
 *      something, not during a quiz, and not again once Ask was opened from
 *      it, "Got it" or Escape. Read from the server alone: any conversation,
 *      the one a "Find my own star" example started included, means the
 *      student has asked.
 *
 * The design preview walks it: the sine-and-cosine example finds the demo
 * knowledge point, which a newcomer has a path to.
 */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import type { ReactNode } from 'react'
import { I18nextProvider } from 'react-i18next'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { demoStarMap } from '@/dev/demo/sky/demoStarMap'
import { DEMO_KNOWLEDGE_POINT } from '@/dev/demo/sky/demoSky'
import { asNewcomer } from '@/dev/demo/sky/newcomer'
import { demoConversationList, resetDemoServer, startAsNewcomer } from '@/dev/preview/demoSource'
import { demoTargetFor } from '@/dev/preview/handlers'
import { demoStarMapOverride } from '@/dev/preview/lighting'
import { AskHost } from '@/features/ask/AskHost'
import { AskServerProvider } from '@/features/ask/server/askServer'
import { StageWithAsk } from '@/features/chapter/StageAsk'
import { edgeTipPlace, EDGE_TIP, STUCK_AFTER_MS, type StuckCue } from '@/features/chapter/StageAskTip'
import { findStarPath } from '@/features/starmap/model/missingStars'
import { exampleGroupFor, findOwnExamples } from '@/features/starmap/onboarding/findOwnStar'
import { CarouselLandingBubble } from '@/features/starmap/onboarding/CarouselLanding'
import { resetTips } from '@/features/starmap/onboarding/shownOnce'
import { dockedPlace, placeAvoiding, starBox } from '@/features/starmap/components/MurmiBubble'
import { FindStarBubble } from '@/features/starmap/findStar/FindStarBubble'
import i18n from '@/i18n'
import { resetAsk, useAskStore } from '@/store/askStore'
import { type CurrentUser, useAuthStore } from '@/store/authStore'
import type { ConversationSummary } from '@/types/chat'
import { createFakeAskServer, type FakeAskServer } from '../fakes/askServer'
import { fakeLayout } from '../fakes/layout'
import { fakeClock } from './starmapHarness'

/** A bubble's way home is a spring's (`src/motion`): it is over well within this. */
const BUBBLE_HOME_MS = 500

const OWNER = 'u-1'
const KP = DEMO_KNOWLEDGE_POINT.unitId
let server: FakeAskServer

function emulate({ wide = true, reducedMotion = false, short = false } = {}) {
  window.matchMedia = ((query: string) => ({
    // A window of full height: not a short one (#975).
    matches: /reduce/.test(query) ? reducedMotion : /max-height/.test(query) ? short : wide,
    media: query,
    onchange: null,
    addEventListener() {},
    removeEventListener() {},
    addListener() {},
    removeListener() {},
    dispatchEvent: () => false,
  })) as never
}

function mount(node: ReactNode) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  const wrap = (inner: ReactNode) => (
    <I18nextProvider i18n={i18n}>
      <QueryClientProvider client={client}>
        <MemoryRouter>
          <AskServerProvider value={server}>{inner}</AskServerProvider>
        </MemoryRouter>
      </QueryClientProvider>
    </I18nextProvider>
  )
  const view = render(wrap(node))
  return { ...view, rerender: (next: ReactNode) => view.rerender(wrap(next)) }
}

function summary(id: string): ConversationSummary {
  return { id, title: id, subject: 'math', grade: '8', updatedAt: '2026-11-06T10:00:00Z' }
}

const newcomerMap = () =>
  asNewcomer(demoStarMapOverride(demoStarMap('math', 1000, i18n.getFixedT('en', 'starmap'), { language: 'en' }), 1000), [])

beforeEach(async () => {
  vi.clearAllMocks()
  sessionStorage.clear()
  await i18n.changeLanguage('en')
  emulate()
  useAuthStore.setState({
    user: { id: OWNER, name: 'L', email: 'l@x', role: 'student' } as CurrentUser,
    accessToken: 't',
    isAuthenticated: true,
  })
  resetAsk()
  server = createFakeAskServer()
  server.availability = { online: false, availableTeachers: 0 }
})

describe('1. the first landing offers two ways on', () => {
  it('has "Find my own star" beside "Look around first" (the card’s "Start" is the way in), and hands over before Murmi goes', () => {
    const clock = fakeClock()
    const findOwn = vi.fn()
    const dismissed = vi.fn()
    const renderBubble = () => {
      render(
        <I18nextProvider i18n={i18n}>
          <MemoryRouter>
            <CarouselLandingBubble clusterId="numbers" onFindOwn={findOwn} locate={() => ({ x: 500, y: 560, size: 0 })} onDismiss={dismissed} scheduler={clock} />
          </MemoryRouter>
        </I18nextProvider>,
      )
      const layer = document.querySelector<HTMLElement>('[data-cluster-landing]')!
      Object.defineProperty(layer, 'clientWidth', { value: 1024 })
      Object.defineProperty(layer, 'clientHeight', { value: 700 })
      return layer
    }
    const layer = renderBubble()
    act(() => clock.advance(500))
    expect(screen.getByRole('heading', { name: 'Every planet has islands. Do an island’s lessons and its star lights up. Start with the first planet.' })).toBeTruthy()
    expect(layer.querySelector('a')).toBeNull()
    expect([...layer.querySelectorAll('button')].map((button) => button.textContent)).toEqual(['Find my own star', 'Look around first'])

    // With a layout, Murmi has a way to go.
    cleanup()
    dismissed.mockClear()
    const layout = fakeLayout({ '[data-cluster-landing] > aside': [0, 0, 320, 150] })
    renderBubble()
    act(() => clock.advance(500))
    fireEvent.click(screen.getByRole('button', { name: 'Find my own star' }))
    expect(findOwn).toHaveBeenCalledTimes(1)
    expect(dismissed).not.toHaveBeenCalled()
    act(() => {
      vi.advanceTimersByTime(BUBBLE_HOME_MS)
    })
    expect(dismissed).toHaveBeenCalledTimes(1)
    layout.restore()
  })
})

describe('2. finding my own star', () => {
  it('has two or three things to say for the subject, and two for any other', () => {
    const t = i18n.getFixedT('en', 'starmap')
    expect(findOwnExamples(t, 'math')).toEqual([
      'I want to practise quadratic equations',
      "We're learning derivatives",
      "We're doing sine and cosine at school",
    ])
    expect(findOwnExamples(t, 'physics')).toHaveLength(2)
    expect(exampleGroupFor('chemistry')).toBe('general')
    expect(findOwnExamples(t, 'chemistry')).toHaveLength(2)
    for (const language of ['de', 'fr', 'it']) {
      const own = findOwnExamples(i18n.getFixedT(language, 'starmap'), 'math')
      expect(own.every((example) => !example.startsWith('findOwn.'))).toBe(true)
    }
  })

  it('focuses the docked composer, highlights it, and sends a chosen example in a conversation of its own', async () => {
    server.seed({ newConversationIds: ['found-1'] })
    mount(<AskHost browsingSubjectId="math"><p>sky</p></AskHost>)
    expect(document.querySelector('[data-ask-examples]')).toBeNull()

    const examples = findOwnExamples(i18n.getFixedT('en', 'starmap'), 'math')
    act(() => useAskStore.getState().offerExamples(OWNER, examples))
    const docked = document.querySelector<HTMLElement>('[data-ask-docked]')!
    expect(document.activeElement?.hasAttribute('data-composer-field')).toBe(true)
    expect(docked.contains(document.activeElement)).toBe(true)
    expect(docked.querySelector('[data-ask-guide] [data-composer="docked"]')).not.toBeNull()
    // It says what the box is for, and its placeholder asks what to practise.
    const guide = docked.querySelector<HTMLElement>('[data-ask-examples] [role="status"]')!
    expect(within(guide).getByText('Tell me here what you want to practise')).toBeTruthy()
    expect(within(guide).getByText('Or ask me anything else about your learning. For example:')).toBeTruthy()
    expect(docked.querySelector('textarea')!.placeholder).toBe('What do you want to practise?')
    // Murmi points down at the composer beside it, decorative.
    const murmi = docked.querySelector('[data-ask-examples] svg[data-murmi]')!
    expect(murmi).toHaveAttribute('data-murmi', 'guiding')
    expect(murmi).toHaveAttribute('aria-hidden', 'true')
    expect(murmi).toHaveAttribute('data-murmi-entrance')
    const offered = within(screen.getByRole('list', { name: 'Or ask me anything else about your learning. For example:' }))
    expect(offered.getAllByRole('button').map((button) => button.textContent)).toEqual(examples)

    await userEvent.click(offered.getByRole('button', { name: examples[2] }))
    // Ask opens on its list and the example goes out at once, as a new conversation's first question.
    await screen.findByRole('dialog', { name: 'Ask' })
    await waitFor(() => expect(server.conversations.createConversation).toHaveBeenCalledTimes(1))
    expect(server.conversations.createConversation.mock.calls[0][0]).toMatchObject({ initialMessage: examples[2] })
    expect(useAskStore.getState().examples).toBeNull()
    expect(useAskStore.getState().pending).toBeNull()
  })

  it('ends the offer on Escape, leaving Ask closed', () => {
    mount(<AskHost browsingSubjectId="math"><p>sky</p></AskHost>)
    act(() => useAskStore.getState().offerExamples(OWNER, ['One', 'Two']))
    expect(document.querySelector('[data-ask-examples]')).not.toBeNull()
    const field = document.querySelector<HTMLTextAreaElement>('[data-ask-docked] textarea')!
    expect(field.placeholder).toBe('What do you want to practise?')
    fireEvent.keyDown(document.activeElement!, { key: 'Escape' })
    expect(document.querySelector('[data-ask-examples]')).toBeNull()
    expect(screen.queryByText('Tell me here what you want to practise')).toBeNull()
    expect(document.querySelector('[data-murmi="guiding"]')).toBeNull()
    // Back to the docked composer's own placeholder.
    expect(field.placeholder).not.toBe('What do you want to practise?')
    expect([i18n.t('chat:ask.dockedPlaceholder'), i18n.t('chat:ask.dockedPlaceholderPhone')]).toContain(field.placeholder)
    expect(document.querySelector('[data-ask-guide]')).toBeNull()
    expect(useAskStore.getState().open).toBe(false)
  })

  it('in the design preview, finds the demo knowledge point, which a newcomer has a path to', () => {
    for (const language of ['en', 'de', 'fr', 'it']) {
      const example = findOwnExamples(i18n.getFixedT(language, 'starmap'), 'math')[2]
      expect(demoTargetFor(example)).toEqual({ unitId: KP })
    }
    expect(demoTargetFor("We're learning derivatives")).toBeNull()
    expect(findStarPath(newcomerMap(), KP)).not.toBeNull()
  })
})

type Cue = StuckCue
const WAITING: Cue = { wrong: false, waiting: 'ch-1:0' }
const WRONG: Cue = { wrong: true, waiting: null }
const Stage = ({ off, stuck = WAITING }: { off?: string; stuck?: Cue }) => (
  <StageWithAsk practice={{ context: { unitId: 'u', lessonId: 'l', challengeId: 'ch-1' } }} off={off} stuck={stuck}>
    <p>exercise</p>
  </StageWithAsk>
)
const TIP = 'Stuck? Ask me – you can also send me a photo.'
const tipShown = () => screen.queryByRole('complementary', { name: TIP })

/** On the stage with the conversations read, the minute not yet up. */
async function onStage(node: ReactNode = <Stage />) {
  const view = mount(node)
  await waitFor(() => expect(server.conversations.getConversations).toHaveBeenCalled())
  await act(async () => {})
  return view
}

describe('3. the practice stage’s "stuck?" tip', () => {
  beforeEach(() => {
    localStorage.clear()
    vi.useFakeTimers({ shouldAdvanceTime: true })
  })
  afterEach(() => {
    vi.useRealTimers()
  })

  it('is not shown on arrival', async () => {
    await onStage()
    act(() => vi.advanceTimersByTime(STUCK_AFTER_MS - 1_000))
    expect(tipShown()).toBeNull()
    expect(document.querySelector('[data-stage-ask-tip-status]')!.textContent).toBe('')
  })

  it('comes on the first wrong answer, read out once, taking no focus', async () => {
    emulate({ wide: false })
    const view = await onStage()
    expect(tipShown()).toBeNull()
    view.rerender(<Stage stuck={WRONG} />)
    const tip = await screen.findByRole('complementary', { name: TIP })
    expect(document.querySelector('[data-stage-ask-tip-status]')!.textContent).toBe(TIP)
    expect(tip.contains(document.activeElement)).toBe(false)
  })

  // #975 review: a short phone has no docked composer for Murmi to point at, so it is not drawn -- nor said, nor spent.
  it('waits for a taller window on a short phone: neither drawn nor read out', async () => {
    emulate({ wide: false, short: true })
    const view = await onStage()
    view.rerender(<Stage stuck={WRONG} />)
    act(() => vi.advanceTimersByTime(STUCK_AFTER_MS))
    await act(async () => {})
    expect(tipShown()).toBeNull()
    expect(document.querySelector('[data-stage-ask-tip-status]')!.textContent).toBe('')
  })

  it('comes after a minute on an exercise without an answer', async () => {
    await onStage()
    act(() => vi.advanceTimersByTime(STUCK_AFTER_MS))
    expect(await screen.findByRole('complementary', { name: TIP })).toBeTruthy()
  })

  it('starts the minute again with each new exercise or answer', async () => {
    const view = await onStage()
    act(() => vi.advanceTimersByTime(STUCK_AFTER_MS - 5_000))
    view.rerender(<Stage stuck={{ wrong: false, waiting: 'ch-2:0' }} />)
    act(() => vi.advanceTimersByTime(STUCK_AFTER_MS - 5_000))
    expect(tipShown()).toBeNull()
    act(() => vi.advanceTimersByTime(5_000))
    expect(await screen.findByRole('complementary', { name: TIP })).toBeTruthy()
  })

  it('stands beside the edge tab on a wide screen, the tab ringed', async () => {
    await onStage()
    act(() => vi.advanceTimersByTime(STUCK_AFTER_MS))
    const tip = await screen.findByRole('complementary', { name: TIP })
    expect(tip).toHaveAttribute('data-stage-ask-tip', 'edge')
    const tab = screen.getByRole('button', { name: /^Ask: / })
    // In one row: the tab in a box of its own there, which fades as Ask comes out of it.
    expect(tab.parentElement!.parentElement!.contains(tip)).toBe(true)
    expect(tip.closest('[data-ask-docked]')).toBeNull()
    expect(document.querySelector('[data-stage-host][data-ask-guide="edge"] [data-ask-handle]')).not.toBeNull()
  })

  it('sits over the docked composer on a phone, the composer ringed', async () => {
    emulate({ wide: false })
    await onStage()
    act(() => vi.advanceTimersByTime(STUCK_AFTER_MS))
    const tip = await screen.findByRole('complementary', { name: TIP })
    expect(tip).toHaveAttribute('data-stage-ask-tip', 'docked')
    expect(tip.closest('[data-ask-docked]')).not.toBeNull()
    expect(document.querySelector('[data-stage-host][data-ask-guide="docked"] [data-composer="docked"]')).not.toBeNull()
  })

  it('is done once Ask is opened, and never comes back for this account', async () => {
    const first = await onStage()
    act(() => vi.advanceTimersByTime(STUCK_AFTER_MS))
    await screen.findByRole('complementary', { name: TIP })
    await userEvent.click(screen.getByRole('button', { name: /^Ask: / }))
    expect(screen.getByRole('complementary', { name: 'Ask' })).toBeTruthy()
    expect(tipShown()).toBeNull()
    expect(localStorage.getItem(`stoa.ask.stuckTip.${OWNER}`)).toBe('1')
    first.unmount()

    // Not even in another tab: once per account, kept in localStorage.
    sessionStorage.clear()
    const second = await onStage()
    second.rerender(<Stage stuck={WRONG} />)
    act(() => vi.advanceTimersByTime(STUCK_AFTER_MS))
    await act(async () => {})
    expect(tipShown()).toBeNull()
  })

  it('goes on "Got it", leaving Ask closed, and stays away', async () => {
    const first = await onStage()
    act(() => vi.advanceTimersByTime(STUCK_AFTER_MS))
    await userEvent.click(within(await screen.findByRole('complementary', { name: TIP })).getByRole('button', { name: 'Got it' }))
    expect(tipShown()).toBeNull()
    expect(document.querySelector('[data-ask-docked]')).not.toBeNull()
    first.unmount()

    await onStage(<Stage stuck={WRONG} />)
    expect(tipShown()).toBeNull()
  })

  it('goes on Escape wherever focus is', async () => {
    const view = await onStage()
    view.rerender(<Stage stuck={WRONG} />)
    await screen.findByRole('complementary', { name: TIP })
    fireEvent.keyDown(document.body, { key: 'Escape' })
    expect(tipShown()).toBeNull()
    expect(localStorage.getItem(`stoa.ask.stuckTip.${OWNER}`)).toBe('1')
  })

  it('comes back after "Show the tips again"', async () => {
    localStorage.setItem(`stoa.ask.stuckTip.${OWNER}`, '1')
    const view = await onStage()
    act(() => resetTips(OWNER))
    view.rerender(<Stage stuck={WRONG} />)
    expect(await screen.findByRole('complementary', { name: TIP })).toBeTruthy()
  })

  it('is not shown to a student who has asked something', async () => {
    server.seed({ list: [summary('mine')] })
    const view = await onStage()
    view.rerender(<Stage stuck={WRONG} />)
    act(() => vi.advanceTimersByTime(STUCK_AFTER_MS))
    await act(async () => {})
    expect(tipShown()).toBeNull()
  })

  it('is not shown after any conversation, one started from a "Find my own star" example included', async () => {
    server.seed({ newConversationIds: ['found-1'] })
    const map = mount(<AskHost browsingSubjectId="math"><p>sky</p></AskHost>)
    act(() => useAskStore.getState().offerExamples(OWNER, ["We're doing sine and cosine at school"]))
    await userEvent.click(screen.getByRole('button', { name: "We're doing sine and cosine at school" }))
    await waitFor(() => expect(server.conversations.createConversation).toHaveBeenCalledTimes(1))
    map.unmount()
    resetAsk()

    await onStage(<Stage stuck={WRONG} />)
    expect(tipShown()).toBeNull()
  })

  it('is not shown during a quiz', async () => {
    await onStage(<Stage off="Ask is off during the quiz." stuck={WRONG} />)
    act(() => vi.advanceTimersByTime(STUCK_AFTER_MS))
    await act(async () => {})
    expect(tipShown()).toBeNull()
    expect(document.querySelector('[data-ask-guide]')).toBeNull()
  })
})

describe('3b. by the edge tab, the tip never covers the exercise’s column', () => {
  // The stage's column is 680 wide and centred; the tab is 44 wide at the right edge.
  const stage = (width: number) => ({ columnRight: (width + 680) / 2, tabLeft: width - 44, stageRight: width })
  const clear = (width: number) => {
    const { columnRight, tabLeft, stageRight } = stage(width)
    const place = edgeTipPlace({ columnRight, tabLeft, stageRight })
    const right = place.side === 'beside' ? tabLeft - EDGE_TIP.gap : stageRight - EDGE_TIP.edge
    return { place, left: right - place.width, columnRight }
  }

  it('at 1280 stands beside the tab, narrowed to the room between the column and the tab', () => {
    const { place, left, columnRight } = clear(1280)
    expect(place.side).toBe('beside')
    expect(place.width).toBeLessThanOrEqual(EDGE_TIP.max)
    expect(left).toBeGreaterThanOrEqual(columnRight)
  })

  it('at 1024, with no room beside the tab, stands above it, right of the column', () => {
    const { place, left, columnRight } = clear(1024)
    expect(place.side).toBe('above')
    expect(place.width).toBeGreaterThan(0)
    expect(left).toBeGreaterThanOrEqual(columnRight)
  })

  it('on a very wide stage keeps its own width beside the tab', () => {
    expect(clear(1920).place).toEqual({ side: 'beside', width: EDGE_TIP.max })
  })
})

describe("the design preview's newcomer", () => {
  it('has none of the demo conversations, so the practice stage greets them', () => {
    startAsNewcomer(true)
    expect(demoConversationList().items).toEqual([])
    resetDemoServer()
    expect(demoConversationList().items.length).toBeGreaterThan(0)
  })
})

describe('Murmi keeps clear of the stars it talks about (#586, found in testing)', () => {
  const layer = { width: 1024, height: 700 }
  const bubble = { width: 320, height: 120 }
  const anchor = { x: 500, y: 300, size: 20 }
  const coversBox = (place: { x: number; y: number }, box: { x0: number; y0: number; x1: number; y1: number }) =>
    place.x < box.x1 && place.x + bubble.width > box.x0 && place.y < box.y1 && place.y + bubble.height > box.y0

  it('takes another side when its first choice, below, would cover the star it names', () => {
    const named = starBox({ x: 500, y: 380, size: 20 })
    expect(placeAvoiding(anchor, bubble, layer, [], null).side).toBe('below')
    const place = placeAvoiding(anchor, bubble, layer, [], named)
    expect(place.side).not.toBe('below')
    expect(coversBox(place, named)).toBe(false)
  })

  it('keeps clear of the named star before the rest of the path when it cannot clear them all', () => {
    const named = starBox({ x: 500, y: 380, size: 20 })
    // The path's other stars sit above, right and left: no side clears every star.
    const rest = [starBox({ x: 500, y: 200, size: 20 }), starBox({ x: 700, y: 300, size: 20 }), starBox({ x: 300, y: 300, size: 20 })]
    const place = placeAvoiding(anchor, bubble, layer, [], named, rest)
    expect(coversBox(place, named)).toBe(false)
  })

  it('docks under the top controls on a phone when the bottom would cover the star it names', () => {
    const phone = { width: 375, height: 700 }
    const controls = [{ x0: 300, y0: 600, x1: 360, y1: 680 }, { x0: 16, y0: 16, x1: 300, y1: 60 }]
    expect(dockedPlace({ x: 180, y: 250, size: 20 }, { height: 150 }, phone, controls).side).toBe('docked-bottom')
    const named = starBox({ x: 180, y: 520, size: 20 })
    expect(dockedPlace({ x: 180, y: 250, size: 20 }, { height: 150 }, phone, controls, named).side).toBe('docked-top')
  })

  it('places the find-star bubble off the first missing star on the map', () => {
    const map = newcomerMap()
    const path = findStarPath(map, KP)!
    const star = map.stars.find((candidate) => candidate.unitId === KP)!
    const first = map.stars.find((candidate) => candidate.unitId === path.first)!
    const spots: Record<string, { x: number; y: number; size: number }> = { [KP]: anchor, [first.unitId]: { x: 500, y: 380, size: 20 } }
    const clock = fakeClock()
    render(
      <I18nextProvider i18n={i18n}>
        <MemoryRouter>
          <FindStarBubble star={star} first={first} path={path.missing} locate={(unitId) => spots[unitId] ?? null} onDismiss={() => {}} scheduler={clock} />
        </MemoryRouter>
      </I18nextProvider>,
    )
    const layerEl = document.querySelector<HTMLElement>('[data-find-star]')!
    Object.defineProperty(layerEl, 'clientWidth', { value: layer.width })
    Object.defineProperty(layerEl, 'clientHeight', { value: layer.height })
    const box = layerEl.querySelector<HTMLElement>('aside')!
    Object.defineProperty(box, 'offsetWidth', { value: bubble.width })
    Object.defineProperty(box, 'offsetHeight', { value: bubble.height })
    act(() => clock.advance(500))
    expect(box.dataset.side).toBeDefined()
    expect(box.dataset.side).not.toBe('below')
    const [, x, y] = /translate\((-?[\d.]+)px, (-?[\d.]+)px\)/.exec(box.style.transform)!.map(Number)
    expect(coversBox({ x, y }, starBox(spots[first.unitId]))).toBe(false)
  })
})
