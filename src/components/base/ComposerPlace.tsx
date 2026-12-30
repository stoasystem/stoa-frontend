import type { CSSProperties } from 'react'
import { COMPOSER } from '@/components/base/sizes'

/**
 * The room of a docked composer that is not on the page just now, box and
 * parts, unseen: what opened from it knows where it stood and goes back there
 * (`src/motion`). `choices`: of one with the three ways to ask (#902), with
 * those up (`choosing`) or its field (`writing`), as it is when it comes back.
 */
export function ComposerPlace({
  adds = false,
  choices,
  className,
  style,
}: {
  /** It has a +. */
  adds?: boolean
  choices?: 'choosing' | 'writing'
  className?: string
  style?: CSSProperties
}) {
  const { height, radius, attach, send } = COMPOSER.docked
  if (choices === 'choosing') {
    return (
      <div
        aria-hidden="true"
        data-composer-place="choices"
        className={className}
        style={{ visibility: 'hidden', pointerEvents: 'none', height: COMPOSER.choices.height, borderRadius: COMPOSER.choices.radius, ...style }}
      />
    )
  }
  if (choices === 'writing') {
    // The way back beside the field, which stands in the middle of its row.
    return (
      <div aria-hidden="true" className={className} style={{ pointerEvents: 'none', display: 'flex', alignItems: 'center', gap: 8, height: COMPOSER.choices.back, ...style }}>
        <span style={{ width: COMPOSER.choices.back }} />
        <ComposerPlace style={{ flex: 1 }} />
      </div>
    )
  }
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
