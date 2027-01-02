import { createContext, useContext, useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore, type ReactNode, type RefObject } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { createPassage, type Passage, type PassageEnd } from './passage'

const PassageContext = createContext<ReturnType<typeof createPassage> | null>(null)

/**
 * Stands over the routes, so a page going and another coming leave it alone:
 * it holds the progress between them and the two layers a scene is drawn in.
 * One passage at a time.
 */
export function PassageHost({ children }: { children: ReactNode }) {
  const { pathname, search, key } = useLocation()
  const behind = useRef<HTMLDivElement>(null)
  const above = useRef<HTMLDivElement>(null)
  const navigate = useNavigate()
  const goBack = useRef(() => {})
  useLayoutEffect(() => {
    goBack.current = () => void navigate(-1)
  })
  const [passage] = useState(() =>
    createPassage('dive', () => (behind.current && above.current ? { behind: behind.current, above: above.current } : null), () => goBack.current()),
  )
  // Before the paint the new page is first in. By key too: an address left and come back to in one go is a change.
  useLayoutEffect(() => passage.at(pathname + search), [passage, pathname, search, key])
  useEffect(() => () => passage.drop(), [passage])

  return (
    <PassageContext.Provider value={passage}>
      {/* In the page's own order, not under it by z-index: the body paints its ground over that. */}
      <div ref={behind} data-motion-passage="behind" aria-hidden="true" hidden className="pointer-events-none fixed inset-0 isolate z-0 overflow-hidden" />
      {children}
      <div ref={above} data-motion-passage="above" aria-hidden="true" hidden className="pointer-events-none fixed inset-0 z-40 overflow-hidden" />
    </PassageContext.Provider>
  )
}

/** The passage between pages, or null where there is no host (a component on its own). */
export function usePassage(): Passage | null {
  return useContext(PassageContext)
}

const never = () => () => {}

/** Whether a passage (`scene`: only the one of that name) is on its way to `end`: what the page there plays on arrival waits for it. Only that page is drawn again for it. */
export function usePassageTo(end: PassageEnd, scene?: string): boolean {
  const passage = useContext(PassageContext)
  return useSyncExternalStore(passage?.subscribe ?? never, () => passage?.heading === end && (scene === undefined || passage.scene === scene), () => false)
}

/** For a page at one end of a passage: says it is there, each time it is drawn, and that it is about to go, while it is still in the document. */
export function usePassagePage(name: string, element: RefObject<HTMLElement | null>) {
  const passage = useContext(PassageContext)
  useLayoutEffect(() => {
    if (element.current) passage?.page(name, element.current)
  })
  useLayoutEffect(() => {
    const page = element.current
    return () => {
      if (page) passage?.leaving(name, page)
    }
  }, [passage, name, element])
}
