import type { ComponentProps } from 'react'

/** The knowledge point as its chapter draws it: a core, and a ring as full as the route is flown. Its size is the caller's. */
export function ChapterStar({ progress, lit, ...rest }: { progress: number; lit: boolean } & ComponentProps<'svg'>) {
  const filled = Math.round(Math.max(0, Math.min(1, progress)) * 100)
  return (
    <svg viewBox="0 0 100 100" aria-hidden="true" focusable="false" data-star-lit={lit ? '' : undefined} {...rest}>
      <circle cx="50" cy="50" r="46" fill="none" stroke="var(--constellation-ahead)" strokeWidth="5" />
      <circle
        cx="50"
        cy="50"
        r="46"
        fill="none"
        stroke="var(--lit)"
        strokeWidth="5"
        strokeLinecap="round"
        pathLength={100}
        strokeDasharray={`${filled} 100`}
        transform="rotate(-90 50 50)"
        data-flight-star-ring={filled}
      />
      <circle cx="50" cy="50" r="22" fill={lit ? 'var(--lit)' : 'var(--sky-2)'} stroke="var(--lit)" strokeWidth="4" />
    </svg>
  )
}
