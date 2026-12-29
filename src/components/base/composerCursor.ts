/** Where the cursor stood in a composer that is gone, for the one that takes its place. */
export type ComposerCursor = {
  /** What the field said then: in any other text the place means nothing. */
  value: string
  start: number
  end: number
  direction: 'forward' | 'backward' | 'none'
}

export function cursorOf(field: HTMLTextAreaElement): ComposerCursor {
  return { value: field.value, start: field.selectionStart, end: field.selectionEnd, direction: field.selectionDirection }
}

/** "Write", while the three ways to ask (#902) stand where the field is. */
const writeOver = (field: HTMLElement) =>
  field.closest('[data-composer-choices="choosing"]')?.querySelector<HTMLElement>('[data-composer-choice="write"]') ?? null

/**
 * The field ready to write in, with the keyboard in it: behind the three ways
 * to ask, "Write" is pressed for the student, who has just asked for it (#905).
 * In the press itself, or a phone does not raise its keyboard.
 */
export function openFieldToWrite(field: HTMLTextAreaElement) {
  const write = writeOver(field)
  if (write) write.click()
  else field.focus()
}

/**
 * Focuses the field with the cursor (or selection) where it stood in the last
 * one, or else after the text. Behind the three ways to ask (#902) the field
 * takes no focus: "Write" does, which opens it.
 */
export function focusFieldAt(field: HTMLTextAreaElement, cursor: ComposerCursor | null, options?: FocusOptions) {
  const write = writeOver(field)
  if (write) {
    write.focus(options)
    return
  }
  field.focus(options)
  const end = field.value.length
  if (cursor && cursor.value === field.value) field.setSelectionRange(cursor.start, cursor.end, cursor.direction)
  else field.setSelectionRange(end, end)
}
