/**
 * What the student does in the demo classroom (#787), told to whoever listens:
 * the guided tour's stages 4 and 5 move on when the student has drawn, picked
 * a colour, rubbed something out, put a photo on the board or written to the
 * demo teacher. Nothing here leaves the tab.
 *
 * Two ways to listen: the `onEvent` prop of `DemoClassroom`, or, for a guide
 * drawn outside the page, `onDemoClassroomEvent`, which every demo classroom
 * on screen also reports to.
 */

/** The board's tools that stay selected. Clear, undo and photo are actions. */
export type DemoTool = 'pen' | 'eraser'

/** The pen's colours, by name; `DEMO_COLORS` has their ink. */
export type DemoColor = 'ink' | 'blue' | 'red' | 'green'

export const DEMO_COLORS: Readonly<Record<DemoColor, string>> = {
  ink: '#1d1d1f',
  blue: '#0a63d1',
  red: '#d42a1f',
  green: '#16803c',
}

export const DEMO_COLOR_ORDER: readonly DemoColor[] = ['ink', 'blue', 'red', 'green']

export type DemoClassroomEvent =
  /** A line finished on the board (a tap leaves a dot and counts too). */
  | { type: 'stroke'; tool: DemoTool; color: DemoColor }
  /** The pen or the eraser picked. */
  | { type: 'tool'; tool: DemoTool }
  /** A colour picked; it also picks the pen. */
  | { type: 'color'; color: DemoColor }
  /** Everything on the board wiped, the photo included. */
  | { type: 'clear' }
  /** The last line, or the last photo, taken back. */
  | { type: 'undo' }
  /** A picture from this device put on the board. Not uploaded. */
  | { type: 'photo' }
  /** The student sent the demo teacher a message. */
  | { type: 'chatSent'; text: string }
  /** The demo teacher answered, with the script line it answered with. */
  | { type: 'chatReply'; reply: string }
  /** The phone layout switched to the board or the chat. */
  | { type: 'tab'; tab: 'board' | 'chat' }

export type DemoClassroomListener = (event: DemoClassroomEvent) => void

const listeners = new Set<DemoClassroomListener>()

/** Hears every demo classroom on screen; returns the way to stop. */
export function onDemoClassroomEvent(listener: DemoClassroomListener): () => void {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

/** Tells the global listeners. A listener that throws does not stop the others, or the classroom. */
export function emitDemoClassroomEvent(event: DemoClassroomEvent): void {
  for (const listener of [...listeners]) {
    try {
      listener(event)
    } catch (error) {
      console.error('demo classroom listener failed', error)
    }
  }
}
