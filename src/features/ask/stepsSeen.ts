/*
 * The simple tier's Ask (ADR 0009, #905) shows an answer one step at a time:
 * how far the student has got in the answers they have not finished.
 *
 * - One entry per unfinished answer: its message id and which step is up
 *   (from 0). An answer with no entry is shown whole. So an answer read to its
 *   end, one asked before this tier, and any answer on another device or
 *   browser are all there at once, with nothing to press through again.
 * - An answer is entered while this browser waits for it, before there is
 *   anything of it to show (`noteWaiting`). Ask closed meanwhile, it still
 *   opens on its first step.
 * - In localStorage, one key per account, like Ask's other notes
 *   (`askGuide.ts`): ids and numbers only, never a word of the answer.
 *   Storage refused: kept in this tab's memory.
 */
import { useSyncExternalStore } from 'react'

/** Message id -> the step that is up, from 0. */
export type StepPlaces = Readonly<Record<string, number>>

const KEY = 'stoa.ask.steps'
/** The most unfinished answers kept; the oldest go first and are then shown whole. */
const MOST = 50
export const NO_PLACES: StepPlaces = {}

export const stepsKey = (ownerId: string) => `${KEY}.${ownerId}`

const listeners = new Set<() => void>()
/** What was last read for each account, so the same text gives the same object; and all there is when storage refuses. */
const held = new Map<string, { raw: string | null; places: StepPlaces }>()

function parse(raw: string | null): StepPlaces {
  if (!raw) return NO_PLACES
  try {
    const value: unknown = JSON.parse(raw)
    if (!value || typeof value !== 'object' || Array.isArray(value)) return NO_PLACES
    return Object.fromEntries(
      Object.entries(value).filter((entry): entry is [string, number] => Number.isInteger(entry[1]) && entry[1] >= 0),
    )
  } catch {
    return NO_PLACES
  }
}

export function stepPlaces(ownerId: string | null | undefined): StepPlaces {
  if (!ownerId) return NO_PLACES
  const known = held.get(ownerId)
  let raw: string | null
  try {
    raw = localStorage.getItem(stepsKey(ownerId))
  } catch {
    return known?.places ?? NO_PLACES
  }
  if (known && known.raw === raw) return known.places
  const places = parse(raw)
  held.set(ownerId, { raw, places })
  return places
}

function write(ownerId: string, entries: [string, number][]) {
  const places = Object.fromEntries(entries.slice(-MOST))
  const raw = entries.length > 0 ? JSON.stringify(places) : null
  try {
    if (raw === null) localStorage.removeItem(stepsKey(ownerId))
    else localStorage.setItem(stepsKey(ownerId), raw)
    held.set(ownerId, { raw, places })
  } catch {
    // Not kept: what storage still says must not come back over it in this tab.
    let stored: string | null = null
    try {
      stored = localStorage.getItem(stepsKey(ownerId))
    } catch {
      // Refused altogether.
    }
    held.set(ownerId, { raw: stored, places })
  }
  for (const listener of [...listeners]) listener()
}

/** This browser is waiting for this answer: it will open on its first step. */
export function noteWaiting(ownerId: string, messageId: string) {
  const places = stepPlaces(ownerId)
  if (messageId in places) return
  write(ownerId, [...Object.entries(places), [messageId, 0]])
}

/** The student went on to `step`; `null` once the answer is whole (or turned out to have no steps). */
export function setStepPlace(ownerId: string, messageId: string, step: number | null) {
  const places = stepPlaces(ownerId)
  if (step === null ? !(messageId in places) : places[messageId] === step) return
  if (step === null) write(ownerId, Object.entries(places).filter(([id]) => id !== messageId))
  else write(ownerId, Object.entries({ ...places, [messageId]: step }))
}

function subscribe(listener: () => void) {
  listeners.add(listener)
  // Another tab of the same browser went on.
  const onStorage = (event: StorageEvent) => {
    if (event.key === null || event.key.startsWith(KEY)) listener()
  }
  window.addEventListener('storage', onStorage)
  return () => {
    listeners.delete(listener)
    window.removeEventListener('storage', onStorage)
  }
}

export function useStepPlaces(ownerId: string | null | undefined): StepPlaces {
  return useSyncExternalStore(subscribe, () => stepPlaces(ownerId))
}
