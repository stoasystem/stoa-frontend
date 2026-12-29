import { useState } from 'react'
import { orderOf } from './words'

/**
 * The `order` for `MotionTurn` and `MotionSwap` where there is no row to give,
 * only what comes after what: every other `id` is the next one (`way` 1), even
 * one that was here before.
 */
export function useOnward(id: string, way: 1 | -1 = 1): readonly string[] {
  const [at, setAt] = useState<{ id: string; order: readonly string[] }>({ id, order: [id] })
  if (at.id === id) return at.order
  const order = orderOf(at.id, id, way)
  setAt({ id, order })
  return order
}
