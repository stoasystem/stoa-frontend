import * as React from 'react'

/** One callback ref for a ref of our own and one the caller may give. */
export function useBothRefs<T>(own: React.Ref<T>, given: React.Ref<T> | undefined) {
  return React.useCallback(
    (node: T | null) => {
      for (const ref of [own, given]) {
        if (typeof ref === 'function') ref(node)
        else if (ref) ref.current = node
      }
    },
    [own, given],
  )
}
