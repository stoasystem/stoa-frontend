/*
 * Murmi's lighthouse chat in the learning network (#834, ADR 0008 decision 6):
 * the provisional chat contract (stoa-backend#756), the default route's rule,
 * walked segments turning gold, and the panel -- setting a lighthouse, a third
 * refused, the chat failing or over quota without blocking anything, model
 * text kept plain, and the whole thing done with the keyboard alone.
 */
import { act, fireEvent, render, screen, within } from '@testing-library/react'
import fixture from '../fixtures/learningNetwork828.json'
import cross834 from '../fixtures/learningNetworkCross834.json'
import userEvent from '@testing-library/user-event'
import { I18nextProvider } from 'react-i18next'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { fakeLighthouseServer, murmiReply, type FakeLighthouseServer } from '@/dev/demo/lighthouseChat'
import { layoutNetwork, type NetworkLayout } from '@/features/learningNetwork/layout/layoutNetwork'
import type { NetworkZone, ZoneDependency } from '@/features/learningNetwork/layout/networkInput'
import { lighthousesOf, readChatResponse } from '@/features/learningNetwork/lighthouse/contract'
import { GUIDE_SEEN_KEY, WithLighthouses } from '@/features/learningNetwork/lighthouse/LighthouseGuide'
import { LighthouseLines } from '@/features/learningNetwork/lighthouse/LighthouseLayer'
import { lighthouseRoute } from '@/features/learningNetwork/lighthouse/lighthouseRoute'
import { lighthouseCandidates, ROUTES_KEY } from '@/features/learningNetwork/lighthouse/lighthouseRoutes'
import { LighthouseServerProvider } from '@/features/learningNetwork/lighthouse/lighthouseServer'
import { LearningNetworkView } from '@/features/learningNetwork/view/LearningNetworkView'
import i18n from '@/i18n'

function zone(zoneId: string, subjectId: string, from: number, to: number): NetworkZone {
  const names = { de: zoneId, en: zoneId, fr: zoneId, it: zoneId }
  return { zoneId, subjectId, names, unitIds: [`${zoneId}-1`], years: { from, to } }
}

function layoutOf(zones: NetworkZone[], deps: [string, string][], lit: string[], studentYear: number | null = null): NetworkLayout {
  return layoutNetwork({
    zones,
    zoneDependencies: deps.map(([from, to]): ZoneDependency => ({ from, to })),
    studentYear,
    litUnitIds: lit.map((id) => `${id}-1`),
  })
}

describe('the chat contract (provisional, stoa-backend#756)', () => {
  it('keeps only candidate ids, once each, two at most, and clips the text', () => {
    const outcome = readChatResponse(
      {
        reply: `  ${'x'.repeat(400)}  `,
        recommendations: [
          { id: 'made-up', why: 'no' },
          { id: 'a', kind: 'zone', why: 'first' },
          { id: 'a', why: 'again' },
          { id: 'h', kind: 'horizon', why: 'y'.repeat(300) },
          { id: 'b', why: 'third' },
        ],
      },
      new Set(['a', 'b', 'h']),
    )
    expect(outcome.kind).toBe('reply')
    if (outcome.kind !== 'reply') return
    expect(outcome.reply.length).toBe(300)
    expect(outcome.suggestions.map((s) => s.targetId)).toEqual(['a', 'h'])
    expect(outcome.suggestions[1].kind).toBe('horizon')
    expect(outcome.suggestions[1].why.length).toBe(160)
  })

  it('keeps a recommendation of a kind it does not know yet (#754 adds horizon chapters)', () => {
    const outcome = readChatResponse(
      { reply: 'Look:', recommendations: [{ kind: 'galaxy', id: 'a', subjectId: 'math', name: 'A', why: '' }], source: 'model' },
      new Set(['a']),
    )
    expect(outcome.kind === 'reply' && outcome.suggestions.map((s) => s.targetId)).toEqual(['a'])
  })

  it('treats a body without a text reply as a failure', () => {
    expect(readChatResponse({ recommendations: [] }, new Set()).kind).toBe('failed')
    expect(readChatResponse({ reply: '   ' }, new Set()).kind).toBe('failed')
    expect(readChatResponse('nope', new Set()).kind).toBe('failed')
  })

  it('reads the stored lighthouses defensively', () => {
    expect(lighthousesOf({ lighthouses: ['a', 'a', 3, 'b', 'c'] })).toEqual(['a', 'b'])
    expect(lighthousesOf({})).toEqual([])
    expect(lighthousesOf(undefined)).toEqual([])
  })

  it('the fake Murmi suggests only from the candidates it is given', () => {
    const reply = murmiReply({ messages: [{ role: 'student', text: 'I love music' }] }, ['math-functions'])
    expect(reply.recommendations.map((r) => r.id)).toEqual(['math-functions'])
  })
})

describe('the default route to a lighthouse', () => {
  const zonesWith = (extra: NetworkZone[]) => [zone('a', 'math', 5, 5), zone('b', 'math', 6, 6), zone('t', 'math', 9, 9), ...extra]

  it('takes the cross-subject chain when it is no longer than the shortest', () => {
    const layout = layoutOf(zonesWith([zone('p1', 'physics', 6, 6)]), [['a', 'b'], ['b', 't'], ['a', 'p1'], ['p1', 't']], ['a'])
    expect(lighthouseRoute(layout, 't')).toEqual(['a', 'p1', 't'])
  })

  it('takes the cross-subject chain when it is one zone longer', () => {
    const layout = layoutOf(
      zonesWith([zone('p1', 'physics', 6, 6), zone('p2', 'physics', 7, 7)]),
      [['a', 'b'], ['b', 't'], ['a', 'p1'], ['p1', 'p2'], ['p2', 't']],
      ['a'],
    )
    expect(lighthouseRoute(layout, 't')).toEqual(['a', 'p1', 'p2', 't'])
  })

  it('takes the shortest when the cross-subject chain is more than one zone longer', () => {
    const layout = layoutOf(
      zonesWith([zone('p1', 'physics', 6, 6), zone('p2', 'physics', 7, 7), zone('p3', 'physics', 8, 8)]),
      [['a', 'b'], ['b', 't'], ['a', 'p1'], ['p1', 'p2'], ['p2', 'p3'], ['p3', 't']],
      ['a'],
    )
    expect(lighthouseRoute(layout, 't')).toEqual(['a', 'b', 't'])
  })

  it('takes the shortest when there is no cross-subject path at all', () => {
    const layout = layoutOf(
      zonesWith([zone('m-c', 'math', 7, 7), zone('p1', 'physics', 6, 6)]),
      [['a', 'b'], ['b', 't'], ['a', 'm-c'], ['m-c', 't'], ['p1', 'p1x']],
      ['a'],
    )
    const route = lighthouseRoute(layout, 't')!
    expect(route).toEqual(['a', 'b', 't'])
    expect(new Set(route.map((id) => layout.nodes.find((node) => node.id === id)!.subjectId))).toEqual(new Set(['math']))
  })

  it('on the real network with #752’s approved edges, crosses from math to physics', () => {
    const real = layoutNetwork({
      zones: fixture.zones as NetworkZone[],
      zoneDependencies: [...fixture.zoneDependencies, ...cross834.zoneDependencies],
      starSchoolYears: fixture.starSchoolYears as Record<string, number | null>,
      studentYear: 9,
      litUnitIds: [],
    })
    // Fractions are folded (presumed mastered) in HarmoS 9: the anchor.
    // Functions, trigonometry and derivatives lead into the electric field (#752's approved edges).
    expect(lighthouseRoute(real, 'physics-fields-modern')).toEqual(['math-fractions', 'math-equations', 'math-functions', 'physics-fields-modern'])
    expect(lighthouseRoute(real, 'physics-waves-sound-light')).toEqual(['math-fractions', 'math-equations', 'physics-waves-sound-light'])
    // Without the cross edges, physics has no way in from math.
    const before = layoutNetwork({
      zones: fixture.zones as NetworkZone[],
      zoneDependencies: fixture.zoneDependencies,
      starSchoolYears: fixture.starSchoolYears as Record<string, number | null>,
      studentYear: 9,
      litUnitIds: [],
    })
    const subjects = (layout: NetworkLayout, route: string[]) => new Set(route.map((id) => layout.nodes.find((node) => node.id === id)!.subjectId))
    expect(subjects(before, lighthouseRoute(before, 'physics-fields-modern')!)).toEqual(new Set(['physics']))
  })

  it('the fixture aggregates the 28 approved star edges to math -> physics zone edges, each once', () => {
    expect(cross834.starEdges).toHaveLength(28)
    for (const row of [5, 6, 18, 22]) expect(cross834.starEdges.some((edge) => edge.row === row)).toBe(false)
    const place = new Map((fixture.zones as NetworkZone[]).flatMap((z) => z.unitIds.map((unit) => [unit, z.zoneId] as const)))
    const expected = new Set(cross834.starEdges.map((edge) => `${place.get(edge.from)}->${place.get(edge.to)}`))
    expect(new Set(cross834.zoneDependencies.map((edge) => `${edge.from}->${edge.to}`))).toEqual(expected)
    expect(cross834.zoneDependencies).toHaveLength(expected.size)
    for (const edge of cross834.zoneDependencies) {
      expect(edge.from.startsWith('math-')).toBe(true)
      expect(edge.to.startsWith('physics-')).toBe(true)
    }
  })

  it('draws a cross-subject segment ahead dashed with flowing light, still under reduced motion', () => {
    const layout = layoutOf(zonesWith([zone('p1', 'physics', 6, 6)]), [['a', 'p1'], ['p1', 't']], ['a'])
    const draw = (reducedMotion: boolean) =>
      render(
        <svg>
          <LighthouseLines layout={layout} routes={new Map([['t', ['a', 'p1', 't']]])} at={(p) => p} reducedMotion={reducedMotion} />
        </svg>,
      ).container
    const moving = draw(false)
    const crossing = [...moving.querySelectorAll('[data-lighthouse-segment][data-cross-subject]')]
    expect(crossing.map((line) => line.getAttribute('data-route-from'))).toEqual(['a', 'p1'])
    for (const line of crossing) expect(line.getAttribute('stroke-dasharray')).toBe('6 6')
    expect(moving.querySelectorAll('[data-route-flow="moving"]')).toHaveLength(2)
    expect(moving.querySelectorAll('animate')).toHaveLength(2)
    const still = draw(true)
    expect(still.querySelectorAll('[data-route-flow="still"]')).toHaveLength(2)
    expect(still.querySelectorAll('animate')).toHaveLength(0)
  })

  it('draws walked segments gold and the rest ahead', () => {
    const layout = layoutOf(zonesWith([]), [['a', 'b'], ['b', 't']], ['a', 'b'])
    const { container } = render(
      <svg>
        <LighthouseLines layout={layout} routes={new Map([['t', ['a', 'b', 't']]])} at={(p) => p} reducedMotion={false} />
      </svg>,
    )
    const walked = container.querySelector('[data-lighthouse-segment="walked"]')!
    expect(walked.getAttribute('data-route-from')).toBe('a')
    expect(walked.getAttribute('stroke')).toBe('var(--lit)')
    expect(container.querySelector('[data-lighthouse-segment="ahead"]')!.getAttribute('data-route-to')).toBe('t')
  })
})

/** A student in HarmoS 8: m-far and p-far lie under the nebula. */
function panelLayout(): NetworkLayout {
  return layoutOf(
    [zone('m-a', 'math', 7, 8), zone('m-b', 'math', 8, 9), zone('m-far', 'math', 12, 12), zone('p-wave', 'physics', 9, 10), zone('p-far', 'physics', 12, 12)],
    [['m-a', 'm-b'], ['m-b', 'p-wave'], ['m-b', 'm-far'], ['p-wave', 'p-far']],
    ['m-a'],
    8,
  )
}

describe('the lighthouse panel', () => {
  let server: FakeLighthouseServer

  beforeEach(async () => {
    await i18n.changeLanguage('en')
    window.localStorage.removeItem(GUIDE_SEEN_KEY)
    window.localStorage.removeItem(ROUTES_KEY)
    vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockReturnValue({
      x: 0, y: 0, left: 0, top: 0, width: 1024, height: 712, right: 1024, bottom: 712, toJSON: () => ({}),
    } as DOMRect)
  })
  afterEach(() => vi.restoreAllMocks())

  function renderPage(stored: string[] = [], layout = panelLayout()) {
    const zones = layout.nodes.map((node) => ({ zoneId: node.id, subjectId: node.subjectId, names: node.names, unitIds: [], years: null }))
    const subjectNames = new Map([['math', 'Mathematics'], ['physics', 'Physics']])
    return render(
      <I18nextProvider i18n={i18n}>
        <LighthouseServerProvider value={server}>
          <WithLighthouses layout={layout} language="en" subjectNames={subjectNames} stored={stored}>
            {(lighthouses) => (
              <LearningNetworkView
                layout={layout}
                subjectId="math"
                language="en"
                zones={zones}
                starStates={new Map()}
                subjectNames={subjectNames}
                lighthouses={lighthouses}
              />
            )}
          </WithLighthouses>
        </LighthouseServerProvider>
      </I18nextProvider>,
    )
  }

  const guide = () => document.querySelector<HTMLElement>('[data-lighthouse-guide]')
  const log = () => screen.getByRole('log')

  async function say(text: string) {
    fireEvent.change(screen.getByRole('textbox'), { target: { value: text } })
    await act(async () => {
      fireEvent.submit(screen.getByRole('textbox').closest('form')!)
    })
  }

  it('opens by itself the first time, with Murmi’s fixed first line and no model call', () => {
    server = fakeLighthouseServer()
    renderPage()
    expect(guide()).not.toBeNull()
    expect(within(log()).getByText(/I’m Murmi/)).toBeInTheDocument()
    expect(server.requests).toHaveLength(0)
  })

  it('stays closed once put aside, and opens from its button', async () => {
    server = fakeLighthouseServer()
    window.localStorage.setItem(GUIDE_SEEN_KEY, '1')
    renderPage()
    expect(guide()).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: /My lighthouses/ }))
    expect(guide()).not.toBeNull()
  })

  it('sets a lighthouse only when the student presses the card, then draws it through the nebula with its route', async () => {
    server = fakeLighthouseServer()
    server.answer = () => ({ reply: 'Try this one:', recommendations: [{ id: 'p-far', kind: 'zone', why: 'Waves go far.' }] })
    const { container } = renderPage()
    expect(lighthouseCandidates(panelLayout(), [])).toEqual(expect.arrayContaining(['m-far', 'p-far']))

    await say('I like music')
    expect(server.requests[0].messages.map((line) => line.role)).toEqual(['murmi', 'student'])
    expect(server.requests[0].messages[1].text).toBe('I like music')
    const card = container.querySelector('[data-lighthouse-card="p-far"]')!
    expect(card).toHaveTextContent('Waves go far.')
    expect(server.lighthouses).toEqual([])
    expect(container.querySelector('[data-lighthouse]')).toBeNull()

    await act(async () => {
      fireEvent.click(within(card as HTMLElement).getByRole('button', { name: 'Set as lighthouse: p-far' }))
    })
    expect(server.lighthouses).toEqual(['p-far'])
    expect(container.querySelector('[data-lighthouse="p-far"]')).toHaveAttribute('data-lighthouse-band', 'cloud')
    const segments = [...container.querySelectorAll('[data-lighthouse-route="p-far"] [data-lighthouse-segment]')]
    expect(segments.map((s) => `${s.getAttribute('data-route-from')}->${s.getAttribute('data-route-to')}`)).toEqual([
      'm-a->m-b',
      'm-b->p-wave',
      'p-wave->p-far',
    ])
    expect(within(screen.getByRole('list', { name: 'My lighthouses' })).getByText('p-far')).toBeInTheDocument()
    expect(within(card as HTMLElement).getByRole('button', { name: 'Already a lighthouse: p-far' })).toHaveAttribute('aria-disabled', 'true')
    expect(document.querySelector('[data-lighthouse-announce]')).toHaveTextContent('Lighthouse set: p-far')
  })

  it('keeps a recommendation the server judged outside the view even when our bands place it in view, and drops unknown ids', async () => {
    // A student with no school year: the server counts every zone, while the
    // layout clouds only zones without years (#756 review).
    server = fakeLighthouseServer()
    server.answer = () => ({
      reply: 'Two ideas:',
      recommendations: [
        { id: 'p-wave', kind: 'zone', why: 'Sound is waves.' },
        { id: 'nowhere', kind: 'zone', why: 'Not on this network.' },
      ],
    })
    expect(lighthouseCandidates(panelLayout(), [])).not.toContain('p-wave')
    const { container } = renderPage()
    await say('I like music')
    expect(container.querySelector('[data-lighthouse-card="p-wave"]')).toHaveTextContent('Sound is waves.')
    expect(container.querySelector('[data-lighthouse-card="nowhere"]')).toBeNull()
  })

  it('refuses a third lighthouse with a plain message and stores nothing', async () => {
    server = fakeLighthouseServer(['m-far', 'p-far'])
    const layout = layoutOf(
      [zone('m-a', 'math', 7, 8), zone('m-far', 'math', 12, 12), zone('m-far2', 'math', 12, 12), zone('p-far', 'physics', 12, 12)],
      [['m-a', 'm-far'], ['m-a', 'm-far2'], ['m-a', 'p-far']],
      ['m-a'],
      8,
    )
    server.answer = () => ({ reply: 'Another:', recommendations: [{ id: 'm-far2', kind: 'zone', why: '' }] })
    const save = vi.spyOn(server, 'save')
    renderPage(['m-far', 'p-far'], layout)
    fireEvent.click(screen.getByRole('button', { name: /My lighthouses/ }))
    expect(within(log()).getByText(/You already have lighthouses: m-far, p-far/)).toBeInTheDocument()

    await say('another one')
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Set as lighthouse: m-far2' }))
    })
    expect(screen.getByText('You can have two lighthouses at most. Remove one above first.')).toBeInTheDocument()
    expect(save).not.toHaveBeenCalled()
    expect(server.lighthouses).toEqual(['m-far', 'p-far'])

    // Removing one makes room.
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Remove lighthouse: m-far' }))
    })
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Set as lighthouse: m-far2' }))
    })
    expect(server.lighthouses).toEqual(['p-far', 'm-far2'])
  })

  it('says plainly when the chat fails, offers to retry, and blocks nothing', async () => {
    server = fakeLighthouseServer()
    server.answer = () => ({ reply: 'This one:', recommendations: [{ id: 'm-far', kind: 'zone', why: '' }] })
    const { container } = renderPage()
    await say('rockets')
    server.chatMode = 'failed'
    await say('more?')
    const notice = container.querySelector('[data-chat-notice="failed"]')!
    expect(notice).toHaveTextContent('Murmi couldn’t answer just now.')
    // The earlier card still works, and so does the input.
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Set as lighthouse: m-far' }))
    })
    expect(server.lighthouses).toEqual(['m-far'])
    expect(screen.getByRole('textbox')).not.toBeDisabled()

    server.chatMode = 'reply'
    await act(async () => {
      fireEvent.click(within(notice as HTMLElement).getByRole('button', { name: 'Try again' }))
    })
    expect(container.querySelector('[data-chat-notice]')).toBeNull()
    const last = server.requests[server.requests.length - 1].messages
    expect(last[last.length - 1].text).toBe('more?')
  })

  it('says plainly when Murmi is over quota, and the panel still closes', async () => {
    server = fakeLighthouseServer()
    server.chatMode = 'over_quota'
    const { container } = renderPage()
    await say('hello')
    expect(container.querySelector('[data-chat-notice="over_quota"]')).toHaveTextContent(/chatted a lot today/)
    fireEvent.click(screen.getByRole('button', { name: 'Maybe later' }))
    expect(guide()).toBeNull()
    expect(window.localStorage.getItem(GUIDE_SEEN_KEY)).toBe('1')
  })

  it('renders model text as plain text, never as HTML', async () => {
    server = fakeLighthouseServer()
    server.answer = () => ({ reply: '<img src=x onerror="alert(1)"><b>hi</b>', recommendations: [{ id: 'm-far', kind: 'zone', why: '<script>x()</script>' }] })
    const { container } = renderPage()
    await say('hi')
    expect(guide()!.querySelector('img, b, script')).toBeNull()
    expect(within(log()).getByText('<img src=x onerror="alert(1)"><b>hi</b>')).toBeInTheDocument()
    expect(container.querySelector('[data-lighthouse-card="m-far"]')).toHaveTextContent('<script>x()</script>')
  })

  it('works with the keyboard alone: open, talk, set, close', async () => {
    server = fakeLighthouseServer()
    window.localStorage.setItem(GUIDE_SEEN_KEY, '1')
    server.answer = () => ({ reply: 'Look:', recommendations: [{ id: 'p-far', kind: 'zone', why: '' }] })
    const user = userEvent.setup()
    renderPage()
    const toggle = screen.getByRole('button', { name: /My lighthouses/ })

    // Tab until the toggle has focus.
    for (let i = 0; i < 20 && document.activeElement !== toggle; i += 1) await user.tab()
    expect(toggle).toHaveFocus()
    await user.keyboard('{Enter}')
    expect(toggle).toHaveAttribute('aria-expanded', 'true')
    expect(screen.getByRole('textbox')).toHaveFocus()

    await user.keyboard('waves please{Enter}')
    const set = await screen.findByRole('button', { name: 'Set as lighthouse: p-far' })
    for (let i = 0; i < 20 && document.activeElement !== set; i += 1) await user.tab()
    expect(set).toHaveFocus()
    await user.keyboard('{Enter}')
    expect(server.lighthouses).toEqual(['p-far'])

    await user.keyboard('{Escape}')
    expect(guide()).toBeNull()
    expect(toggle).toHaveFocus()
  })
})
