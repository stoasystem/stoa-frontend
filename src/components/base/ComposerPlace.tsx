import type { CSSProperties } from 'react'
import { COMPOSER } from '@/components/base/sizes'

/**
 * The room of a docked composer that is not on the page just now, box and
 * parts, unseen: what opened from it knows where it stood and goes back there
 * (`src/motion`).
 */
export function ComposerPlace({ adds = false, className, style }: { /** It has a +. */ adds?: boolean; className?: string; style?: CSSProperties }) {
  const { height, radius, attach, send } = COMPOSER.docked
  return (
    <div
      aria-hidden="true"
      data-composer-place
      className={className}
      style={{
        visibility: 'hidden',
        pointerEvents: 'none',
        display: 'flex',
        alignItems: 'center',
        gap: 8,
        height,
        borderRadius: radius,
        border: '1px solid transparent',
        padding: '6px 6px 6px 8px',
        ...style,
      }}
    >
      {adds && <span data-motion-twin="add" style={{ width: attach }} />}
      <span data-motion-twin="field" style={{ flex: 1 }} />
      <span data-motion-twin="mic" style={{ width: attach }} />
      <span data-motion-twin="send" style={{ width: send }} />
    </div>
  )
}
