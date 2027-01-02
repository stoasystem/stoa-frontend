/*
 * Parts of a page's copy, each on its own over everything else: with empty
 * shells of what it stood in, so that it keeps the styles it had there, and at
 * the place it had on the screen.
 */
import { layer } from '@/features/solarSystem/landing/ground'
import { takeCopy } from '@/motion'

const BARE: Partial<CSSStyleDeclaration> = {
  position: 'absolute', display: 'block', inset: 'auto', left: '0', top: '0', width: '0', height: '0', minWidth: '0', minHeight: '0',
  margin: '0', padding: '0', border: '0', overflow: 'visible', background: 'none', boxShadow: 'none', transform: 'none', maskImage: 'none',
  isolation: 'auto', zIndex: 'auto', animation: 'none', transition: 'none', contain: 'none', containerType: 'normal',
}

export type Box = { left: number; top: number; width: number; height: number }

export const at = (element: HTMLElement, { left, top, width, height }: Box) => {
  Object.assign(element.style, {
    position: 'absolute', inset: 'auto', left: `${left}px`, top: `${top}px`, width: `${width}px`, height: `${height}px`,
    minWidth: '0', minHeight: '0', maxWidth: 'none', maxHeight: 'none', margin: '0',
  })
  return element
}

/** An empty one of the same kind, drawing nothing of its own. */
export function shellOf(element: HTMLElement): HTMLElement {
  const shell = element.cloneNode(false) as HTMLElement
  Object.assign(shell.style, BARE)
  return shell
}

export type PageCopy = {
  page: HTMLElement
  root: HTMLElement
  /** The copy of something on the page. */
  of: <E extends Element>(original: E) => E
}

export function copyPage(page: HTMLElement, pictures: boolean): (PageCopy & { place: (into: HTMLElement) => void }) | null {
  const copy = takeCopy(page, [], { pictures })
  if (!copy) return null
  const box = page.getBoundingClientRect()
  const copies = new Map<Element, Element>([[page, copy.surface]])
  const all = copy.surface.querySelectorAll('*')
  page.querySelectorAll('*').forEach((element, index) => copies.set(element, all[index]))
  return {
    page,
    root: copy.surface,
    of: <E extends Element>(original: E) => copies.get(original) as E,
    place(into) {
      copy.place(into)
      at(copy.surface, box)
    },
  }
}

/** Takes parts out of a copy, into one layer. */
export function createLift({ page, of }: PageCopy) {
  const element = layer()
  const shells = new Map<Element, HTMLElement>()
  /** The shell of something on the page; in it, places are the window's. */
  const shell = (original: HTMLElement): HTMLElement => {
    const known = shells.get(original)
    if (known) return known
    const made = shellOf(of(original))
    shells.set(original, made)
    ;(original === page || !original.parentElement ? element : shell(original.parentElement)).append(made)
    return made
  }
  return {
    element,
    shell,
    /** `original`'s copy, where that is on the screen. False: it cannot be seen there. */
    add(original: HTMLElement): boolean {
      const box = original.getBoundingClientRect()
      if (!(box.width > 0) || !(box.height > 0) || getComputedStyle(original).visibility === 'hidden') return false
      shell(original.parentElement!).append(at(of(original), box))
      return true
    },
  }
}
