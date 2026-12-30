/**
 * Whether the last thing the user did was press a key: what a role with
 * `byKey: 'instant'` asks. Watched from the first import on, before anything
 * on the page can stop the event.
 */
let byKey = false

if (typeof document !== 'undefined') {
  document.addEventListener('keydown', () => void (byKey = true), true)
  document.addEventListener('pointerdown', () => void (byKey = false), true)
}

export const lastInputWasKey = () => byKey
