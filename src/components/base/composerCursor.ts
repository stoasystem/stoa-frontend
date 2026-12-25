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

/**
 * Focuses the field with the cursor (or selection) where it stood in the last
 * one, or else after the text. Behind the three ways to ask (#902) the field
 * takes no focus: "Write" does, which opens it.
 */
export function focusFieldAt(field: HTMLTextAreaElement, cursor: ComposerCursor | null, options?: FocusOptions) {
  const write = field.closest('[data-composer-choices="choosing"]')?.querySelector<HTMLElement>('[data-composer-choice="write"]')
  if (write) {
    write.focus(options)
    return
  }
  field.focus(options)
  const end = field.value.length
  if (cursor && cursor.value === field.value) field.setSelectionRange(cursor.start, cursor.end, cursor.direction)
  else field.setSelectionRange(end, end)
}
