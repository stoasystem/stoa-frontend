import { useAskStore } from '@/store/askStore'

/*
 * Whether the reader holds something not sent yet, which only this document
 * has (#1007): a question typed into Ask, files picked on its dock, photos in
 * a tray. A page whose module failed to load reloads the tab (chunkReload.ts),
 * and that reload threw such work away. While any is held, the page shows its
 * error with its reload button instead, and the reader decides.
 *
 * Only "is there something" is asked, never what it is. Each holder answers
 * from its own state when asked, so the answer is no again as soon as the work
 * is sent, emptied, or signed out of (resetAsk), and the tab can recover.
 */
type Holder = () => boolean

const holders = new Set<Holder>()

/** Ask's question and the files picked on its dock, for the account signed in on this tab. */
holders.add(() => {
  const ask = useAskStore.getState()
  return ask.ownerId !== null && (ask.draft.trim() !== '' || ask.added !== null)
})

/** Registers something that may hold unsent work; returns a function that lets go of it. */
export function holdUnsent(holder: Holder): () => void {
  holders.add(holder)
  return () => void holders.delete(holder)
}

export function holdsUnsentWork(): boolean {
  for (const holder of holders) if (holder()) return true
  return false
}
