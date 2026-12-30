/**
 * A constellation opened from the subject's tree, as a student does: picked,
 * then its card's way in. The sky's own links are not under the tree (#976),
 * so this is the one way in on the whole view.
 */
import { fireEvent, waitFor } from '@testing-library/react'
import { expect } from 'vitest'

export async function openOnTree(container: ParentNode, id: string) {
  const node = () => container.querySelector<HTMLElement>(`[data-tree-node="${CSS.escape(id)}"]:not([data-motion-copy] *)`)
  const open = () => document.querySelector<HTMLElement>(`[data-tree-open="${CSS.escape(id)}"]:not([data-motion-copy] *)`)
  await waitFor(() => expect(node()).not.toBeNull())
  fireEvent.click(node()!)
  await waitFor(() => expect(open()).not.toBeNull())
  fireEvent.click(open()!)
}
