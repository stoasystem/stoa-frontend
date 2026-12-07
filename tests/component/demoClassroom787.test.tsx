/**
 * #787: the demo classroom at `/classroom/demo` -- the virtual classroom's
 * layout with a scripted demo teacher and a whiteboard in the tab, for the
 * guided tour's stages 4 and 5.
 *
 * - The script: the same messages get the same answers, in order.
 * - The page: says it is a demo with no teacher, leaves for where the student
 *   came from (only a page of this site a student may open), asks the network
 *   for nothing and the browser for no microphone.
 * - The chat: the student writes, the demo teacher answers; at once with no
 *   delay, after "typing" with one.
 * - The board: tools switch, a line drawn with pointer events is drawn and
 *   told, the eraser rubs ink out, a picture from a File goes under the ink,
 *   undo and clear take things back.
 * - The guide's hooks: `onEvent`, `onDemoClassroomEvent`, and the
 *   `data-demo-*` anchors.
 */
import { act, fireEvent, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { I18nextProvider } from 'react-i18next'
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { DEMO_CLASSROOM_PATH, pageRoutes } from '@/app/router/routeManifest'
import { DemoClassroom } from '@/features/classroom/demo/DemoClassroom'
import { onDemoClassroomEvent, type DemoClassroomEvent } from '@/features/classroom/demo/demoEvents'
import { DEMO_SCRIPT_LINES, demoTeacherReply } from '@/features/classroom/demo/demoScript'
import i18n from '@/i18n'
import { DemoClassroomPage, demoClassroomBackTo } from '@/pages/classroom/DemoClassroomPage'

const tr = (key: string, options?: Record<string, unknown>) => i18n.t(`chat:${key}`, options)

type Recorded = { op: string; composite?: string; color?: string; width?: number }

/** A 2D context that records each line it strokes, with the pen it was stroked with. */
function recordingContext() {
  const log: Recorded[] = []
  const ctx = {
    globalCompositeOperation: 'source-over',
    strokeStyle: '#000',
    lineWidth: 1,
    lineCap: 'butt',
    lineJoin: 'miter',
    setTransform: vi.fn(),
    clearRect: vi.fn(() => log.push({ op: 'clear' })),
    beginPath: vi.fn(),
    moveTo: vi.fn(),
    lineTo: vi.fn(),
    stroke: vi.fn(() =>
      log.push({ op: 'stroke', composite: ctx.globalCompositeOperation, color: String(ctx.strokeStyle), width: ctx.lineWidth }),
    ),
  }
  return { ctx, log }
}

let fetchSpy: ReturnType<typeof vi.spyOn>
let getUserMedia: ReturnType<typeof vi.fn>
let recording: ReturnType<typeof recordingContext>
const created: string[] = []
const revoked: string[] = []

beforeEach(async () => {
  await i18n.changeLanguage('en')
  fetchSpy = vi.spyOn(globalThis, 'fetch').mockRejectedValue(new Error('no network in the demo classroom'))
  getUserMedia = vi.fn()
  Object.defineProperty(navigator, 'mediaDevices', { configurable: true, value: { getUserMedia } })
  recording = recordingContext()
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(recording.ctx as unknown as CanvasRenderingContext2D)
  created.length = 0
  revoked.length = 0
  let count = 0
  URL.createObjectURL = vi.fn(() => {
    const url = `blob:demo/${++count}`
    created.push(url)
    return url
  })
  URL.revokeObjectURL = vi.fn((url: string) => {
    revoked.push(url)
  })
})

afterEach(() => {
  vi.restoreAllMocks()
  vi.useRealTimers()
  // Nothing reached the network, and nothing asked for the microphone.
})

const last = <T,>(list: readonly T[]) => list[list.length - 1]

function expectNothingSent() {
  expect(fetchSpy).not.toHaveBeenCalled()
  expect(getUserMedia).not.toHaveBeenCalled()
}

function Where() {
  const location = useLocation()
  return <p data-testid="where">{location.pathname}</p>
}

function renderPage(state?: unknown) {
  return render(
    <I18nextProvider i18n={i18n}>
      <MemoryRouter initialEntries={[{ pathname: DEMO_CLASSROOM_PATH, state }]}>
        <Routes>
          <Route path={DEMO_CLASSROOM_PATH} element={<DemoClassroomPage />} />
          <Route path="*" element={<Where />} />
        </Routes>
      </MemoryRouter>
    </I18nextProvider>,
  )
}

function renderClassroom(onEvent?: (event: DemoClassroomEvent) => void, teacherDelayMs = 0) {
  return render(
    <I18nextProvider i18n={i18n}>
      <MemoryRouter>
        <DemoClassroom backTo="/" onEvent={onEvent} teacherDelayMs={teacherDelayMs} />
      </MemoryRouter>
    </I18nextProvider>,
  )
}

const board = () => document.querySelector<HTMLElement>('[data-demo-board]')!
const canvas = () => document.querySelector<HTMLCanvasElement>('[data-demo-canvas]')!
const tool = (name: string) => document.querySelector<HTMLButtonElement>(`[data-demo-tool="${name}"]`)!
const colour = (name: string) => document.querySelector<HTMLButtonElement>(`[data-demo-color="${name}"]`)!
const strokes = () => recording.log.filter((entry) => entry.op === 'stroke')

function drawLine(target: HTMLElement, pointerId = 1, pointerType = 'mouse') {
  fireEvent.pointerDown(target, { pointerId, pointerType, button: 0, clientX: 10, clientY: 10 })
  fireEvent.pointerMove(target, { pointerId, pointerType, clientX: 40, clientY: 30 })
  fireEvent.pointerMove(target, { pointerId, pointerType, clientX: 80, clientY: 60 })
  fireEvent.pointerUp(target, { pointerId, pointerType, clientX: 80, clientY: 60 })
}

async function openChat() {
  await userEvent.click(document.querySelector<HTMLElement>('[data-demo-tab="chat"]')!)
}

function pickPhoto(file: File) {
  const input = document.querySelector<HTMLInputElement>('[data-demo-photo-input]')!
  fireEvent.change(input, { target: { files: [file] } })
}

describe('the demo teacher’s script', () => {
  it('answers in order, the same way every time', () => {
    const run = () => ['I think 0.5', 'it is half', '5', 'thanks'].map((text, turn) => demoTeacherReply(turn, text))
    expect(run()).toEqual(['triangle', 'half', 'right', 'onlyDemo'])
    expect(run()).toEqual(run())
  })

  it('checks the sum: 5 is right, 15 or 0.5 is not', () => {
    for (const text of ['5', '= 5', '10 · 1/2 = 5', '5.0', '5,0', 'five is 5!']) expect(demoTeacherReply(2, text)).toBe('right')
    for (const text of ['15', '0.5', '50', '5.5', 'no idea']) expect(demoTeacherReply(2, text)).toBe('notQuite')
  })

  it('has every line in all four languages', () => {
    for (const language of ['de', 'en', 'fr', 'it']) {
      for (const line of DEMO_SCRIPT_LINES) {
        expect(i18n.exists(`chat:classroom.demo.teacher.${line}`, { lng: language })).toBe(true)
      }
    }
  })
})

describe('the demo classroom page (#787)', () => {
  it('is a page of its own, for the same roles as the help request’s classroom it stands in front of', () => {
    const demo = pageRoutes.find((route) => route.path === DEMO_CLASSROOM_PATH)
    const help = pageRoutes.find((route) => route.path === '/classroom/:conversationId')
    expect(demo?.page.pageName).toBe('DemoClassroomPage')
    // The router takes the static `/classroom/demo` over `:conversationId`; a role the
    // dynamic one admits (and a sign-in's `?next=` would send there) must be admitted here too.
    expect(demo?.access).toEqual(help?.access)
  })

  it('says it is a demo with no teacher, and asks the network and the microphone for nothing', async () => {
    renderPage()
    expect(screen.getByRole('heading', { name: tr('classroom.demo.title') })).toBeInTheDocument()
    expect(document.querySelector('[data-demo-badge]')).toHaveTextContent(tr('classroom.demo.badge'))
    expect(screen.getByRole('note')).toHaveTextContent(tr('classroom.demo.notice'))
    // The greeting is there at once, no timer.
    expect(screen.getByText(tr('classroom.demo.teacher.greeting'))).toBeInTheDocument()

    drawLine(canvas())
    pickPhoto(new File(['x'], 'task.png', { type: 'image/png' }))
    await userEvent.type(document.querySelector<HTMLInputElement>('[data-demo-chat-input]')!, 'hello{Enter}')

    expectNothingSent()
  })

  it('leaves for the page the student came from', async () => {
    renderPage({ from: { pathname: '/map/math', search: '', hash: '' } })
    const leave = document.querySelector<HTMLAnchorElement>('[data-demo-leave]')!
    expect(leave).toHaveAccessibleName(tr('classroom.demo.leave'))
    await userEvent.click(leave)
    expect(screen.getByTestId('where')).toHaveTextContent('/map/math')
  })

  it('leaves for the map when it was not told where from, or told somewhere it may not go', () => {
    expect(demoClassroomBackTo(undefined)).toBe('/')
    expect(demoClassroomBackTo({ from: { pathname: '//evil.example/x' } })).toBe('/')
    expect(demoClassroomBackTo({ from: { pathname: '/admin/users' } })).toBe('/')
    expect(demoClassroomBackTo({ from: { pathname: '/Classroom/Demo' } })).toBe('/')
    expect(demoClassroomBackTo({ from: { pathname: '/ask', search: '?x=1' } })).toBe('/ask?x=1')
    // A teacher goes back to their own pages, or home.
    expect(demoClassroomBackTo({ from: { pathname: '/map/math' } }, 'teacher')).toBe('/teacher')
    expect(demoClassroomBackTo({ from: { pathname: '/teacher/availability' } }, 'teacher')).toBe('/teacher/availability')
  })
})

describe('the chat with the demo teacher', () => {
  it('answers a message at once with no delay, and tells the guide both', async () => {
    const events: DemoClassroomEvent[] = []
    renderClassroom((event) => events.push(event))
    await openChat()
    events.length = 0
    const input = document.querySelector<HTMLInputElement>('[data-demo-chat-input]')!
    const send = document.querySelector<HTMLButtonElement>('[data-demo-chat-send]')!
    expect(send).toBeDisabled()

    await userEvent.type(input, 'Is it a half?')
    await userEvent.click(send)

    const log = screen.getByRole('log')
    expect(within(log).getByText('Is it a half?')).toBeInTheDocument()
    expect(within(log).getByText(tr('classroom.demo.teacher.triangle'))).toBeInTheDocument()
    expect(input).toHaveValue('')
    expect(events).toEqual([
      { type: 'chatSent', text: 'Is it a half?' },
      { type: 'chatReply', reply: 'triangle' },
    ])
  })

  it('walks the script and checks the sum', async () => {
    renderClassroom()
    await openChat()
    const input = document.querySelector<HTMLInputElement>('[data-demo-chat-input]')!
    for (const text of ['hi', 'the opposite side is shorter', '5', 'and now?']) await userEvent.type(input, `${text}{Enter}`)
    const lines = [...document.querySelectorAll('[data-demo-chat-message="teacher"]')].map((item) => item.getAttribute('data-demo-chat-line'))
    expect(lines).toEqual(['greeting', 'triangle', 'half', 'right', 'onlyDemo'])
  })

  it('types for a moment when there is a delay, and sends nothing for a blank message', async () => {
    vi.useFakeTimers()
    const events: DemoClassroomEvent[] = []
    renderClassroom((event) => events.push(event), 900)
    const input = document.querySelector<HTMLInputElement>('[data-demo-chat-input]')!
    fireEvent.submit(input.form!)
    expect(events).toEqual([])

    fireEvent.change(input, { target: { value: 'hello' } })
    fireEvent.submit(input.form!)
    // The student's message counts at once: a guide waits on no timer.
    expect(events).toEqual([{ type: 'chatSent', text: 'hello' }])
    expect(document.querySelector('[data-demo-chat-typing]')).toHaveTextContent(
      tr('classroom.demo.chat.typing', { name: tr('classroom.demo.teacherName') }),
    )

    act(() => vi.advanceTimersByTime(900))
    expect(document.querySelector('[data-demo-chat-typing]')).toBeNull()
    expect(screen.getByText(tr('classroom.demo.teacher.triangle'))).toBeInTheDocument()
    expect(last(events)).toEqual({ type: 'chatReply', reply: 'triangle' })
  })
})

describe('the demo whiteboard', () => {
  it('switches tools: the pen first, the eraser, a colour back to the pen', async () => {
    const events: DemoClassroomEvent[] = []
    renderClassroom((event) => events.push(event))
    expect(tool('pen')).toHaveAttribute('aria-pressed', 'true')
    expect(tool('pen')).toHaveAccessibleName(tr('classroom.demo.board.pen'))
    expect(screen.getByRole('toolbar', { name: tr('classroom.demo.board.tools') })).toBeInTheDocument()

    await userEvent.click(tool('eraser'))
    expect(tool('eraser')).toHaveAttribute('aria-pressed', 'true')
    expect(tool('pen')).toHaveAttribute('aria-pressed', 'false')
    expect(board()).toHaveAttribute('data-demo-board-tool', 'eraser')

    await userEvent.click(colour('red'))
    expect(colour('red')).toHaveAttribute('aria-pressed', 'true')
    expect(colour('red')).toHaveAccessibleName(tr('classroom.demo.board.color.red'))
    expect(tool('pen')).toHaveAttribute('aria-pressed', 'true')
    expect(board()).toHaveAttribute('data-demo-board-color', 'red')

    expect(events).toEqual([
      { type: 'tool', tool: 'eraser' },
      { type: 'color', color: 'red' },
    ])
  })

  it('reaches every tool by keyboard', async () => {
    renderClassroom()
    const reached: (string | null)[] = []
    // The leave link and the phone's two tabs come first.
    for (let i = 0; i < 10; i += 1) {
      await userEvent.tab()
      const focused = document.activeElement
      reached.push(focused?.getAttribute('data-demo-tool') ?? focused?.getAttribute('data-demo-color') ?? null)
    }
    // Undo and clear wait for something on the board.
    expect(reached).toEqual(expect.arrayContaining(['pen', 'eraser', 'ink', 'blue', 'red', 'green']))
  })

  it('draws a line made with pointer events, and tells the guide', () => {
    const events: DemoClassroomEvent[] = []
    renderClassroom((event) => events.push(event))
    fireEvent.click(colour('blue'))
    recording.log.length = 0

    drawLine(canvas())

    expect(last(events)).toEqual({ type: 'stroke', tool: 'pen', color: 'blue' })
    expect(strokes().length).toBeGreaterThan(0)
    expect(strokes().every((entry) => entry.composite === 'source-over' && entry.color === '#0a63d1')).toBe(true)
    expect(board()).toHaveAttribute('data-demo-board-items', '1')
    expect(tool('undo')).toBeEnabled()
  })

  it('draws with a finger and a pen, one pointer at a time', () => {
    const events: DemoClassroomEvent[] = []
    renderClassroom((event) => events.push(event))
    drawLine(canvas(), 7, 'touch')
    drawLine(canvas(), 8, 'pen')
    // A second finger while the first draws is not a second line.
    fireEvent.pointerDown(canvas(), { pointerId: 9, pointerType: 'touch', clientX: 1, clientY: 1 })
    fireEvent.pointerDown(canvas(), { pointerId: 10, pointerType: 'touch', clientX: 2, clientY: 2 })
    fireEvent.pointerUp(canvas(), { pointerId: 10, pointerType: 'touch' })
    fireEvent.pointerUp(canvas(), { pointerId: 9, pointerType: 'touch' })
    expect(events.filter((event) => event.type === 'stroke')).toHaveLength(3)
    // A right click draws nothing.
    fireEvent.pointerDown(canvas(), { pointerId: 11, pointerType: 'mouse', button: 2 })
    fireEvent.pointerUp(canvas(), { pointerId: 11, pointerType: 'mouse', button: 2 })
    expect(events.filter((event) => event.type === 'stroke')).toHaveLength(3)
  })

  it('rubs ink out with the eraser', () => {
    const events: DemoClassroomEvent[] = []
    renderClassroom((event) => events.push(event))
    drawLine(canvas())
    fireEvent.click(tool('eraser'))
    recording.log.length = 0
    drawLine(canvas())
    expect(last(events)).toEqual({ type: 'stroke', tool: 'eraser', color: 'ink' })
    expect(strokes().some((entry) => entry.composite === 'destination-out')).toBe(true)
  })

  it('puts a picture from a File under the ink, without uploading it', () => {
    const events: DemoClassroomEvent[] = []
    renderClassroom((event) => events.push(event))
    pickPhoto(new File(['not really a picture'], 'notes.txt', { type: 'text/plain' }))
    expect(document.querySelector('[data-demo-photo]')).toBeNull()

    pickPhoto(new File(['png'], 'task.png', { type: 'image/png' }))
    const photo = document.querySelector<HTMLImageElement>('[data-demo-photo]')!
    expect(photo).toHaveAttribute('src', 'blob:demo/1')
    expect(photo).toHaveAccessibleName(tr('classroom.demo.board.photoAlt'))
    expect(events).toEqual([{ type: 'photo' }])
    expect(screen.getByRole('status', { hidden: true })).toHaveTextContent(tr('classroom.demo.board.photoPlaced'))

    // Ink goes over it.
    drawLine(canvas())
    expect(last(events)).toMatchObject({ type: 'stroke' })
    expect(document.querySelector('[data-demo-photo]')).not.toBeNull()
    expectNothingSent()
  })

  it('undoes the last thing, the line and then the picture', async () => {
    const events: DemoClassroomEvent[] = []
    renderClassroom((event) => events.push(event))
    expect(tool('undo')).toBeDisabled()
    pickPhoto(new File(['png'], 'task.png', { type: 'image/png' }))
    drawLine(canvas())
    expect(board()).toHaveAttribute('data-demo-board-items', '2')

    await userEvent.click(tool('undo'))
    expect(board()).toHaveAttribute('data-demo-board-items', '1')
    expect(document.querySelector('[data-demo-photo]')).not.toBeNull()

    // Ctrl+Z, on the board.
    fireEvent.keyDown(board(), { key: 'z', ctrlKey: true })
    expect(board()).toHaveAttribute('data-demo-board-items', '0')
    expect(document.querySelector('[data-demo-photo]')).toBeNull()
    expect(revoked).toEqual(['blob:demo/1'])
    expect(events.filter((event) => event.type === 'undo')).toHaveLength(2)
  })

  it('clears everything, the picture too, and gives the picture back', async () => {
    const events: DemoClassroomEvent[] = []
    renderClassroom((event) => events.push(event))
    expect(tool('clear')).toBeDisabled()
    drawLine(canvas())
    pickPhoto(new File(['png'], 'task.png', { type: 'image/png' }))
    recording.log.length = 0

    await userEvent.click(tool('clear'))

    expect(last(events)).toEqual({ type: 'clear' })
    expect(board()).toHaveAttribute('data-demo-board-items', '0')
    expect(document.querySelector('[data-demo-photo]')).toBeNull()
    expect(revoked).toEqual(['blob:demo/1'])
    // Drawn again empty.
    expect(recording.log.some((entry) => entry.op === 'clear')).toBe(true)
    expect(strokes()).toEqual([])
  })

  it('gives every picture back when the classroom closes', () => {
    const view = renderClassroom()
    pickPhoto(new File(['a'], 'a.png', { type: 'image/png' }))
    pickPhoto(new File(['b'], 'b.png', { type: 'image/png' }))
    view.unmount()
    expect(revoked.sort()).toEqual(['blob:demo/1', 'blob:demo/2'])
  })
})

describe('the guide’s hooks', () => {
  it('tells listeners outside the page too, until they stop', () => {
    const heard: DemoClassroomEvent[] = []
    const stop = onDemoClassroomEvent((event) => heard.push(event))
    renderClassroom()
    fireEvent.click(tool('eraser'))
    stop()
    fireEvent.click(tool('pen'))
    expect(heard).toEqual([{ type: 'tool', tool: 'eraser' }])
  })

  it('keeps going when a listener throws', () => {
    const error = vi.spyOn(console, 'error').mockImplementation(() => {})
    const stop = onDemoClassroomEvent(() => {
      throw new Error('a broken guide')
    })
    const events: DemoClassroomEvent[] = []
    renderClassroom((event) => events.push(event))
    fireEvent.click(tool('eraser'))
    stop()
    expect(events).toEqual([{ type: 'tool', tool: 'eraser' }])
    expect(error).toHaveBeenCalled()
  })

  it('carries the anchors a guide points at', () => {
    renderClassroom()
    for (const anchor of [
      '[data-demo-classroom]',
      '[data-demo-board]',
      '[data-demo-toolbar]',
      '[data-demo-canvas]',
      '[data-demo-tool="pen"]',
      '[data-demo-tool="eraser"]',
      '[data-demo-tool="photo"]',
      '[data-demo-tool="undo"]',
      '[data-demo-tool="clear"]',
      '[data-demo-color="ink"]',
      '[data-demo-chat]',
      '[data-demo-chat-input]',
      '[data-demo-chat-send]',
      '[data-demo-leave]',
      '[data-demo-notice]',
    ]) {
      expect(document.querySelector(anchor), anchor).not.toBeNull()
    }
  })
})

describe('the layouts', () => {
  it('on a phone, shows the board or the chat under tabs, keeping both', async () => {
    const events: DemoClassroomEvent[] = []
    renderClassroom((event) => events.push(event))
    expect(document.querySelector('[data-demo-classroom]')).toHaveAttribute('data-demo-classroom-layout', 'tabs')
    const boardPanel = document.querySelector<HTMLElement>('[data-demo-tab-panel="board"]')!
    const chatPanel = document.querySelector<HTMLElement>('[data-demo-tab-panel="chat"]')!
    expect(chatPanel).not.toBeVisible()
    drawLine(canvas())

    await userEvent.click(document.querySelector<HTMLElement>('[data-demo-tab="chat"]')!)
    expect(chatPanel).toBeVisible()
    expect(boardPanel).not.toBeVisible()
    expect(last(events)).toEqual({ type: 'tab', tab: 'chat' })

    // The chat's close goes back to the board, with the drawing still on it.
    await userEvent.click(within(chatPanel).getByRole('button', { name: tr('classroom.sidebar.hide') }))
    expect(boardPanel).toBeVisible()
    expect(board()).toHaveAttribute('data-demo-board-items', '1')
  })

  it('on a computer, puts the board and the chat side by side', () => {
    vi.spyOn(window, 'matchMedia').mockImplementation(
      (query: string) =>
        ({
          matches: query === '(min-width: 768px)',
          media: query,
          onchange: null,
          addEventListener: () => {},
          removeEventListener: () => {},
          dispatchEvent: () => false,
        }) as unknown as MediaQueryList,
    )
    renderClassroom()
    expect(document.querySelector('[data-demo-classroom]')).toHaveAttribute('data-demo-classroom-layout', 'split')
    expect(document.querySelector('[data-demo-sidebar-toggle]')).not.toBeNull()
    expect(document.querySelector('[data-demo-board]')).toBeVisible()
    expect(document.querySelector('[data-demo-chat]')).toBeVisible()
  })

  it('speaks German with du', async () => {
    await i18n.changeLanguage('de')
    renderClassroom()
    expect(screen.getByRole('note')).toHaveTextContent('deinem Kontingent')
    expect(tool('eraser')).toHaveAccessibleName('Radierer')
    await i18n.changeLanguage('en')
  })
})
