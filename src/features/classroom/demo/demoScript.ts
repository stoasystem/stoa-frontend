/**
 * The demo teacher's script (#787): a few lines about why sin 30° = 1/2, said
 * in order, one for each message the student sends. Deterministic: the same
 * messages always get the same answers. Each line is a key under
 * `chat:classroom.demo.teacher`, so the conversation follows the language.
 */

/** Said when the classroom opens, before the student writes anything. */
export const DEMO_GREETING = 'greeting'

/** Every line the script can say, the greeting first. */
export const DEMO_SCRIPT_LINES = [DEMO_GREETING, 'triangle', 'half', 'right', 'notQuite', 'onlyDemo'] as const
export type DemoScriptLine = (typeof DEMO_SCRIPT_LINES)[number]

/** The answer to the third message: a sum the student is asked to work out. */
const CHECK_TURN = 2

/** "sin 30° · 10" is 5: a 5 standing on its own (5, 5.0, = 5) counts; 15 or 0.5 does not. */
const FIVE = /(^|[^0-9.,])5([.,]0+)?(?![0-9.,]*[0-9])/

/**
 * The line the demo teacher answers the student's `turn`-th message with
 * (counted from 0).
 */
export function demoTeacherReply(turn: number, text: string): DemoScriptLine {
  if (turn === 0) return 'triangle'
  if (turn === 1) return 'half'
  if (turn === CHECK_TURN) return FIVE.test(text.trim()) ? 'right' : 'notQuite'
  return 'onlyDemo'
}

/** How long the demo teacher "types" before an answer shows, in ms. The page may pass 0. */
export const DEMO_TEACHER_DELAY_MS = 900
