import { createContext, useContext } from 'react'

/**
 * A place in the top bar's row, left of the bell, that a page can fill (card
 * 138 D follow-up: the star map's search). `AppLayout` provides the element
 * once the bar has drawn it; a page portals into it and keeps its own state
 * and logic. Outside the app shell (a test, the bench) there is none: the
 * page draws the control where it would otherwise stand.
 */
export const TopBarSlotContext = createContext<HTMLElement | null>(null)

export function useTopBarSlot(): HTMLElement | null {
  return useContext(TopBarSlotContext)
}
