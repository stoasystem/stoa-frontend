/*
 * Murmi's guide, stages 3 to 5 (#787), on the real Ask bar and the real demo
 * classroom:
 *
 *   - asking: the field, the microphone (passed on a device with none), the
 *     "+" and its menu; each moves on by the student's own tap or by Next,
 *     never by time (30 s on a fake clock); nothing is sent, recorded or
 *     picked for the student;
 *   - a teacher: "Ask a teacher" pointed at under an answer, or its still
 *     picture with none on screen; Next into the demo classroom, where the
 *     guide goes on: a message (the demo teacher's answer moves it on), a
 *     line on the board, the way out -- Next or the classroom's own button --
 *     and back on the map the question about the next part;
 *   - advanced: the reviews' corner or its picture; in the classroom the
 *     pen, eraser, clear, a photo, the task marked (the classroom's events
 *     move it on); the guide complete, said in the classroom;
 *   - where a stage ends: Skip, the question (Yes starts the next part where
 *     the student is) and "come back any time" in the classroom;
 *   - a phone's classroom tabs: Murmi points at the tab to tap first;
 *   - the star's menu starts each stage at its first step.
 */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useLayoutEffect, useRef, type ReactNode } from 'react'
import { I18nextProvider } from 'react-i18next'
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { DEMO_CLASSROOM_PATH } from '@/app/router/routeManifest'
import { AskHost } from '@/features/ask/AskHost'
import { AskServerProvider } from '@/features/ask/server/askServer'
import { emitDemoClassroomEvent } from '@/features/classroom/demo/demoEvents'
import { classroomAction } from '@/features/guide/ClassroomGuide'
import { GuideMenu } from '@/features/guide/GuideMenu'
import { GUIDE_STAGE_IDS, stageOf, type GuideStageId } from '@/features/guide/guideModel'
import { readGuideProgress } from '@/features/guide/guideProgress'
import { MapPageGuide } from '@/features/guide/MapPageGuide'
import i18n from '@/i18n'
import en from '@/i18n/locales/en/starmap.json'
import { DemoClassroomPage } from '@/pages/classroom/DemoClassroomPage'
import { resetAsk } from '@/store/askStore'
import { type CurrentUser, useAuthStore } from '@/store/authStore'
import { resetGuideStore, useGuideStore } from '@/store/guideStore'
import { createFakeAskServer, type FakeAskServer } from '../fakes/askServer'

const OWNER = 'u-787-stages'
let server: FakeAskServer
let getUserMedia: ReturnType<typeof vi.fn>
let pickerOpened: ReturnType<typeof vi.spyOn>
let where = ''

const originalMatchMedia = window.matchMedia
/** Wide: the classroom's board and chat side by side, Ask risen; narrow: a phone's tabs and sheet. */
function emulate({ wide = true, reduced = false } = {}) {
  window.matchMedia = ((query: string) => ({
    matches: /reduce/.test(query) ? reduced : /pointer: coarse/.test(query) ? false : wide,
    media: query,
    onchange: null,
    addEventListener() {},
    removeEventListener() {},
    addListener() {},
    removeListener() {},
    dispatchEvent: () => false,
  })) as never
}

/** A device whose dictation STOA can explain: the microphone is there. */
function withMicrophone(on: boolean) {
  Object.defineProperty(window.navigator, 'userAgent', {
    value: on ? 'Mozilla/5.0 (Windows NT 10.0; Win64; x64)' : 'Mozilla/5.0 (X11; Linux x86_64) jsdom',
    configurable: true,
  })
}

/** Every element drawn, with a size (jsdom lays nothing out): what is hidden is still left out by `hidden`. */
function layOut() {
  vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockReturnValue({
    x: 100, y: 100, left: 100, top: 100, width: 120, height: 40, right: 220, bottom: 140, toJSON: () => ({}),
  } as DOMRect)
}

function Where() {
  where = useLocation().pathname
  return null
}

/** The map page as far as these stages go: Ask's bar, and the guide's layer over it, reading the account. */
function MapPage({ children }: { children?: ReactNode }) {
  const run = useGuideStore((state) => state.run)
  const owner = useGuideStore((state) => state.ownerId)
  const visit = useRef({})
  useLayoutEffect(() => {
    const mine = visit.current
    useGuideStore.getState().enter(OWNER, mine)
    return () => useGuideStore.getState().leave(mine)
  }, [])
  return (
    <AskHost subjectId="math">
      <p>sky</p>
      {children}
      {owner === OWNER && <MapPageGuide run={run} hidden={false} />}
    </AskHost>
  )
}

function mount(path: string, extra?: ReactNode) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  return render(
    <I18nextProvider i18n={i18n}>
      <QueryClientProvider client={client}>
        <AskServerProvider value={server}>
          <MemoryRouter initialEntries={[path]}>
            <Routes>
              <Route path="/map/math" element={<MapPage>{extra}</MapPage>} />
              <Route path={DEMO_CLASSROOM_PATH} element={<DemoClassroomPage />} />
            </Routes>
            <Where />
          </MemoryRouter>
        </AskServerProvider>
      </QueryClientProvider>
    </I18nextProvider>,
  )
}

const step = () => document.querySelector('[data-guide-bubble]')?.getAttribute('data-guide-bubble') ?? null
const talk = () => document.querySelector<HTMLElement>('[data-guide-talk]')?.dataset.guideTalk ?? null
const ring = () => document.querySelector<HTMLElement>('[data-guide-ring]')
const press = (marker: string) => fireEvent.click(document.querySelector<HTMLElement>(`[data-guide-bubble] [${marker}]`)!)
const start = (stage: GuideStageId, index?: number) => act(() => useGuideStore.getState().dispatch({ type: 'start', stage, index }))
const run = () => useGuideStore.getState().run
const settle = () => act(() => new Promise((resolve) => setTimeout(resolve, 60)))

/** 30 s on a fake clock: no step moves on. */
async function waitHalfAMinute() {
  vi.useFakeTimers()
  act(() => vi.advanceTimersByTime(30_000))
  vi.useRealTimers()
}

/** Nothing sent for the student, no microphone asked for, no file picker opened. */
function expectNothingDoneForThem() {
  expect(server.conversations.createConversation).not.toHaveBeenCalled()
  expect(getUserMedia).not.toHaveBeenCalled()
  expect(pickerOpened).not.toHaveBeenCalled()
}

beforeEach(async () => {
  vi.clearAllMocks()
  localStorage.clear()
  sessionStorage.clear()
  await i18n.changeLanguage('en')
  emulate()
  withMicrophone(true)
  layOut()
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null)
  getUserMedia = vi.fn()
  Object.defineProperty(navigator, 'mediaDevices', { configurable: true, value: { getUserMedia } })
  pickerOpened = vi.spyOn(HTMLInputElement.prototype, 'click')
  useAuthStore.setState({
    user: { id: OWNER, name: 'L', email: 'l@x', role: 'student' } as CurrentUser,
    accessToken: 't',
    isAuthenticated: true,
  })
  resetAsk()
  resetGuideStore()
  server = createFakeAskServer()
  server.availability = { online: false, availableTeachers: 0 }
})

afterEach(() => {
  cleanup()
  vi.useRealTimers()
  vi.restoreAllMocks()
  window.matchMedia = originalMatchMedia
  withMicrophone(false)
  resetGuideStore()
  localStorage.clear()
})

describe('stage 3, asking', () => {
  it('the field, the microphone, the "+" and its menu, each moved on by the student’s own tap; nothing sent, recorded or picked', async () => {
    mount('/map/math')
    start('ask')
    await waitFor(() => expect(step()).toBe('ask.field'))
    expect(document.querySelector('[data-guide-layer]')).not.toBeNull()
    await waitFor(() => expect(ring()).not.toBeNull())
    await waitHalfAMinute()
    expect(step()).toBe('ask.field')
    // A tap in the field: Murmi goes on to the microphone, nothing is typed or sent.
    fireEvent.pointerDown(document.querySelector('[data-ask-docked] [data-composer-field]')!)
    await waitFor(() => expect(step()).toBe('ask.mic'))
    await waitHalfAMinute()
    expect(step()).toBe('ask.mic')
    // The student presses the microphone themselves.
    fireEvent.click(document.querySelector('[data-ask-docked] [data-composer-mic]')!)
    await waitFor(() => expect(step()).toBe('ask.add'))
    // The "+" opened by the student: its menu is pointed at.
    await userEvent.click(document.querySelector<HTMLElement>('[data-ask-docked] [data-composer-add]')!)
    await waitFor(() => expect(step()).toBe('ask.sources'))
    await settle()
    expect(document.querySelector('[data-composer-menu]')).not.toBeNull()
    await waitHalfAMinute()
    expect(step()).toBe('ask.sources')
    press('data-guide-next')
    await waitFor(() => expect(run()).toEqual({ phase: 'ask', stage: 'ask', next: 'classroom' }))
    expect(readGuideProgress(OWNER).done).toEqual(['ask'])
    expectNothingDoneForThem()
  })

  it('Next walks it too, and Back goes one step back', async () => {
    mount('/map/math')
    start('ask')
    await waitFor(() => expect(step()).toBe('ask.field'))
    press('data-guide-next')
    await waitFor(() => expect(step()).toBe('ask.mic'))
    press('data-guide-back')
    await waitFor(() => expect(step()).toBe('ask.field'))
    for (const id of ['ask.mic', 'ask.add', 'ask.sources']) {
      press('data-guide-next')
      await waitFor(() => expect(step()).toBe(id))
    }
    press('data-guide-next')
    await waitFor(() => expect(run()?.phase).toBe('ask'))
    expectNothingDoneForThem()
  })

  it('a device with no microphone passes its step', async () => {
    withMicrophone(false)
    mount('/map/math')
    start('ask')
    await waitFor(() => expect(step()).toBe('ask.field'))
    expect(document.querySelector('[data-composer-mic]')).toBeNull()
    press('data-guide-next')
    await waitFor(() => expect(step()).toBe('ask.add'))
  })

  it('Skip: Murmi says once where to come back', async () => {
    mount('/map/math')
    start('ask', 2)
    await waitFor(() => expect(step()).toBe('ask.add'))
    press('data-guide-skip')
    await waitFor(() => expect(run()).toEqual({ phase: 'later', stage: 'ask', reason: 'skip' }))
    expect(readGuideProgress(OWNER).resume).toEqual({ stage: 'ask', index: 2 })
  })
})

describe('stage 4, a teacher and the classroom', () => {
  it('with no answer on screen, "Ask a teacher" and the two ways are still pictures in Murmi’s bubble, nothing made up', async () => {
    vi.mocked(HTMLElement.prototype.getBoundingClientRect).mockRestore()
    layOut()
    mount('/map/math')
    start('classroom')
    await waitFor(() => expect(step()).toBe('classroom.teacher'))
    const figure = document.querySelector<HTMLElement>('[data-guide-bubble] [data-guide-figure="teacher"]')!
    expect(figure.getAttribute('aria-hidden')).toBe('true')
    expect(within(figure).queryByRole('button')).toBeNull()
    expect(figure.textContent).toBe(i18n.t('chat:ask.help.request'))
    // No answer was made up for it.
    expect(document.querySelector('[data-help-action]')).toBeNull()
    expect(ring()).toBeNull()
    press('data-guide-next')
    await waitFor(() => expect(step()).toBe('classroom.ways'))
    expect(document.querySelector('[data-guide-figure="ways"]')!.textContent).toContain(i18n.t('chat:ask.help.mode.classroom'))
  })

  it('with an answer on screen, Murmi rings its "Ask a teacher", and shows no picture', async () => {
    mount(
      '/map/math',
      <div data-help-action>
        <button type="button">Ask a teacher</button>
      </div>,
    )
    start('classroom')
    await waitFor(() => expect(step()).toBe('classroom.teacher'))
    await waitFor(() => expect(ring()).not.toBeNull())
    expect(document.querySelector('[data-guide-figure]')).toBeNull()
  })

  it('Next into the demo classroom; a message, the demo teacher’s answer, a line, the way out; back on the map, the question', async () => {
    mount('/map/math')
    start('classroom', 2)
    await waitFor(() => expect(step()).toBe('classroom.try'))
    await waitHalfAMinute()
    expect(where).toBe('/map/math')
    press('data-guide-next')
    await waitFor(() => expect(where).toBe(DEMO_CLASSROOM_PATH))
    await waitFor(() => expect(step()).toBe('classroom.chat'))
    expect(useGuideStore.getState().ownerId).toBe(OWNER)
    await waitHalfAMinute()
    expect(step()).toBe('classroom.chat')
    // The student writes; the step waits for the demo teacher's answer.
    await userEvent.type(document.querySelector<HTMLElement>('[data-demo-chat-input]')!, 'why?')
    await userEvent.click(document.querySelector<HTMLElement>('[data-demo-chat-send]')!)
    await waitFor(() => expect(step()).toBe('classroom.board'), { timeout: 4000 })
    expect(document.querySelectorAll('[data-demo-chat-message="teacher"]').length).toBeGreaterThan(1)
    act(() => emitDemoClassroomEvent({ type: 'stroke', tool: 'pen', color: 'blue' }))
    await waitFor(() => expect(step()).toBe('classroom.leave'))
    press('data-guide-next')
    await waitFor(() => expect(where).toBe('/map/math'))
    await waitFor(() => expect(run()).toEqual({ phase: 'ask', stage: 'classroom', next: 'advanced' }))
    expect(useGuideStore.getState().ownerId).toBe(OWNER)
    expect(readGuideProgress(OWNER).done).toEqual(['classroom'])
    expectNothingDoneForThem()
  }, 20_000)

  it('the classroom’s own way out, pressed on the last step, takes the guide back to the map too', async () => {
    mount('/map/math')
    start('classroom', 2)
    await waitFor(() => expect(step()).toBe('classroom.try'))
    press('data-guide-next')
    await waitFor(() => expect(step()).toBe('classroom.chat'))
    press('data-guide-next')
    await waitFor(() => expect(step()).toBe('classroom.board'))
    press('data-guide-next')
    await waitFor(() => expect(step()).toBe('classroom.leave'))
    fireEvent.click(document.querySelector<HTMLElement>('[data-demo-leave]')!)
    await waitFor(() => expect(where).toBe('/map/math'))
    await waitFor(() => expect(run()).toEqual({ phase: 'ask', stage: 'classroom', next: 'advanced' }))
  })

  it('on a phone’s classroom tabs Murmi points at the chat’s tab first, then at the chat', async () => {
    emulate({ wide: false })
    mount(DEMO_CLASSROOM_PATH)
    await waitFor(() => expect(useGuideStore.getState().ownerId).toBe(OWNER))
    start('classroom', 3)
    await waitFor(() => expect(step()).toBe('classroom.chat'))
    expect(document.querySelector('[data-demo-classroom-layout="tabs"]')).not.toBeNull()
    const tab = i18n.t('chat:classroom.demo.chat.tab')
    await waitFor(() => expect(document.querySelector('[data-guide-bubble] [data-bubble-note]')?.textContent).toBe(en.guide.tab.replace('{{tab}}', tab)))
    await userEvent.click(document.querySelector<HTMLElement>('[data-demo-tab="chat"]')!)
    await waitFor(() => expect(document.querySelector('[data-guide-bubble] [data-bubble-note]')).toBeNull())
    expect(step()).toBe('classroom.chat')
  })
})

describe('stage 5, advanced', () => {
  it('on the map: the reviews (their picture with none due) and where mistakes come back; no review is started', async () => {
    mount('/map/math')
    start('advanced')
    await waitFor(() => expect(step()).toBe('advanced.review'))
    expect(document.querySelector('[data-guide-figure="review"]')).not.toBeNull()
    press('data-guide-next')
    await waitFor(() => expect(step()).toBe('advanced.mistakes'))
    expect(document.querySelector('[data-guide-figure="mistakes"]')!.textContent).toContain('Review 3')
    await waitHalfAMinute()
    expect(where).toBe('/map/math')
    expect(step()).toBe('advanced.mistakes')
  })

  it('with the review reminder in its corner, Murmi rings it', async () => {
    mount(
      '/map/math',
      <div data-review-reminder="calling">
        <div data-starmap-overlay>3 cards due</div>
      </div>,
    )
    start('advanced')
    await waitFor(() => expect(step()).toBe('advanced.review'))
    await waitFor(() => expect(ring()).not.toBeNull())
    expect(document.querySelector('[data-guide-figure]')).toBeNull()
  })

  it('in the classroom: pen, eraser, clear, a photo, the task marked, each by the classroom’s events; then the guide is complete, said there', async () => {
    mount(DEMO_CLASSROOM_PATH)
    await waitFor(() => expect(useGuideStore.getState().ownerId).toBe(OWNER))
    // Started here (the star's menu is on the map; a Yes here): its classroom part.
    start('advanced')
    await waitFor(() => expect(step()).toBe('advanced.pen'))
    await waitHalfAMinute()
    expect(step()).toBe('advanced.pen')
    act(() => emitDemoClassroomEvent({ type: 'color', color: 'red' }))
    expect(step()).toBe('advanced.pen')
    act(() => emitDemoClassroomEvent({ type: 'stroke', tool: 'pen', color: 'red' }))
    await waitFor(() => expect(step()).toBe('advanced.eraser'))
    // A pen line on the eraser's step moves nothing.
    act(() => emitDemoClassroomEvent({ type: 'stroke', tool: 'pen', color: 'red' }))
    await settle()
    expect(step()).toBe('advanced.eraser')
    act(() => emitDemoClassroomEvent({ type: 'stroke', tool: 'eraser', color: 'red' }))
    await waitFor(() => expect(step()).toBe('advanced.clear'))
    act(() => emitDemoClassroomEvent({ type: 'clear' }))
    await waitFor(() => expect(step()).toBe('advanced.photo'))
    await waitHalfAMinute()
    expect(step()).toBe('advanced.photo')
    act(() => emitDemoClassroomEvent({ type: 'photo' }))
    await waitFor(() => expect(step()).toBe('advanced.mark'))
    act(() => emitDemoClassroomEvent({ type: 'stroke', tool: 'pen', color: 'red' }))
    await waitFor(() => expect(talk()).toBe('done'))
    const said = document.querySelector('[data-guide-talk-bubble]')!.textContent
    expect(said).toContain(en.guide.later.doneTitle)
    expect(said).toContain(en.guide.later.done)
    expect(where).toBe(DEMO_CLASSROOM_PATH)
    expect(readGuideProgress(OWNER).done).toEqual(['advanced'])
    fireEvent.click(document.querySelector('[data-guide-ok]')!)
    await waitFor(() => expect(talk()).toBeNull())
    expect(run()).toBeNull()
    expectNothingDoneForThem()
  })

  it('what the classroom tells, as the guide’s actions: a pen line with a photo on the board marks the task', () => {
    expect(classroomAction({ type: 'stroke', tool: 'pen', color: 'ink' }, false)).toBe('draw')
    expect(classroomAction({ type: 'stroke', tool: 'pen', color: 'ink' }, true)).toBe('markPhoto')
    expect(classroomAction({ type: 'stroke', tool: 'eraser', color: 'ink' }, true)).toBe('erase')
    expect(classroomAction({ type: 'chatReply', reply: 'triangle' }, false)).toBe('chatReply')
    expect(classroomAction({ type: 'tab', tab: 'chat' }, false)).toBeNull()
    expect(classroomAction({ type: 'undo' }, false)).toBeNull()
  })
})

describe('where a stage ends: in the classroom too', () => {
  it('Skip in the classroom: Murmi says where to come back, the star on the star map, in the page’s corner', async () => {
    mount(DEMO_CLASSROOM_PATH)
    await waitFor(() => expect(useGuideStore.getState().ownerId).toBe(OWNER))
    start('classroom', 4)
    await waitFor(() => expect(step()).toBe('classroom.board'))
    press('data-guide-skip')
    await waitFor(() => expect(talk()).toBe('later'))
    expect(document.querySelector('[data-guide-talk-bubble]')!.textContent).toContain(en.guide.later.bodyAway)
    expect(document.querySelector('[data-guide-layer="talk"]')).not.toBeNull()
    fireEvent.click(document.querySelector('[data-guide-ok]')!)
    await waitFor(() => expect(talk()).toBeNull())
  })

  it('the question in the classroom: Yes starts the next part there; Not now has Murmi say where to come back', async () => {
    mount(DEMO_CLASSROOM_PATH)
    await waitFor(() => expect(useGuideStore.getState().ownerId).toBe(OWNER))
    act(() => useGuideStore.setState({ run: { phase: 'ask', stage: 'classroom', next: 'advanced' } }))
    await waitFor(() => expect(talk()).toBe('ask'))
    expect(document.querySelector('[data-guide-talk-bubble]')!.textContent).toContain(en.guide.stages.advanced)
    await waitHalfAMinute()
    expect(talk()).toBe('ask')
    fireEvent.click(document.querySelector('[data-guide-yes]')!)
    await waitFor(() => expect(step()).toBe('advanced.pen'))
    act(() => useGuideStore.setState({ run: { phase: 'ask', stage: 'classroom', next: 'advanced' } }))
    await waitFor(() => expect(talk()).toBe('ask'))
    fireEvent.click(document.querySelector('[data-guide-no]')!)
    await waitFor(() => expect(talk()).toBe('later'))
  })

  it('reduced motion: the ring does not glide', async () => {
    emulate({ reduced: true })
    mount('/map/math')
    start('ask')
    await waitFor(() => expect(ring()).not.toBeNull())
    expect(ring()!.style.transition).toBe('none')
  })
})

describe('the star’s menu', () => {
  it('starts and replays every stage at its first step', async () => {
    const onStart = vi.fn()
    render(
      <I18nextProvider i18n={i18n}>
        <GuideMenu progress={{ done: ['map', 'ask'], started: true, resume: null }} onStart={onStart} onContinue={() => {}} />
      </I18nextProvider>,
    )
    for (const id of GUIDE_STAGE_IDS) {
      const done = id === 'map' || id === 'ask'
      fireEvent.click(screen.getByRole('button', { name: `${done ? en.guide.menu.replay : en.guide.menu.start}: ${en.guide.stages[id]}` }))
      expect(onStart).toHaveBeenLastCalledWith(id)
      useGuideStore.getState().load(OWNER)
      useGuideStore.getState().dispatch({ type: 'start', stage: id })
      expect(run()).toMatchObject({ phase: 'step', stage: id, index: 0 })
      expect(stageOf(id).steps[0]).toBeDefined()
    }
    expect(screen.queryByText(en.guide.menu.coming)).toBeNull()
  })
})
