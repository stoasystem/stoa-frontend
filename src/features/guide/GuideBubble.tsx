/*
 * What Murmi's bubble says and points at, from the screen the student is on
 * (#787): every step and every talk between stages, on the star map, over Ask
 * and in the demo classroom. It draws nothing here. The guide has one bubble,
 * which stays as the screens change under it (`GuideLayer.tsx`, mounted above
 * the routes); this hands it on, and takes it back when the screen goes.
 */
import { useLayoutEffect, type ReactNode } from 'react'
import type { Dock } from '@/features/guide/guidePlace'
import type { Box } from '@/features/starmap/fold/edgeHints'
import { useGuideBubble } from '@/store/guideStore'

/** What a step points at now. */
export type GuideTarget = {
  /** Ringed. */
  els: readonly HTMLElement[]
  /** Where that is, in the window's px, when the elements are only put there a moment later: a star, drawn on the canvas. */
  at?: Box | null
  /** Kept clear of as well, in the window's px: a planet's name, the chosen star. */
  clear?: readonly Box[]
  /** Kept off where there is another place: a constellation's stars. */
  stars?: readonly Box[]
  /** A word on what to do first: the phone's tab the control is under. */
  note?: string
}

export type GuideBubbleProps = {
  /** `<stage>.<step>`, or which talk it is. */
  id: string
  title: string
  body: string
  /** Read out as the bubble comes; without one, its title and body. */
  announce?: string
  /** A small picture, given whether what the step points at is on screen. */
  figure?: (found: boolean) => ReactNode
  /** What it points at, or null while that is not on the page. */
  find: () => GuideTarget | null
  /** What it points at may be scrolled out of sight: brought in as the step begins. */
  reveal?: boolean
  /** Its one place, given whether what it points at is on screen; null: beside that, wherever there is room. */
  dock?: (found: boolean) => Dock | null
  /** It sets out for its place, this high: what makes room for it does so now. */
  onSetOff?: (height: number) => void
  /** The step is passed when there is nothing to point at (a device with no microphone). */
  onAbsent?: () => void
  /** The step is on Ask, or stands over it: Ask open does not hide it. */
  overAsk?: boolean
  /** Beside the title. */
  aside?: ReactNode
  /** Its buttons. The same `kind` from one step to the next are the same buttons; the first choice is `data-guide-first`. */
  ways: { kind: string; buttons: ReactNode }
  /** The screen it is about is still on its way: its words are there, the bubble stays where it is. */
  pending?: boolean
  /** Escape. */
  onLeave: () => void
}

export function GuideBubble(props: GuideBubbleProps) {
  // Before paint: the words answer the press they come from.
  useLayoutEffect(() => useGuideBubble.setState({ bubble: props }))
  useLayoutEffect(() => () => useGuideBubble.setState({ bubble: null }), [])
  return null
}
