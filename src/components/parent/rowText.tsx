import type { ReactNode } from 'react'
import { Stats, type Stat } from '@/components/base'
import { cn } from '@/lib/utils'

/*
 * `Row` cuts its title and subtitle to one line, right for a value or a
 * status. A parent page also puts sentences there -- a recommendation, what a
 * child asked, why an exercise was given -- which have to be read whole (#790).
 */
export function Wrapped({ children, className, id }: { children: ReactNode; className?: string; id?: string }) {
  return (
    <span id={id} className={cn('block whitespace-normal [overflow-wrap:anywhere]', className)}>
      {children}
    </span>
  )
}

/** Running text inside a `Group`: "nothing yet", a summary, a note. */
export function GroupText({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <div className={cn('px-4 py-3 text-[15px] leading-[1.45] text-caption [overflow-wrap:anywhere]', className)}>
      {children}
    </div>
  )
}

/** Figures inside a `Group`: two columns on a phone, one line above it, every figure at the top of its cell. */
export function GroupStats({ items }: { items: readonly Stat[] }) {
  return (
    <div className="px-4 py-2.5">
      <Stats items={items} className="grid grid-cols-2 gap-x-6 sm:flex sm:gap-x-10 [&>div]:justify-end" />
    </div>
  )
}

/** The small line under a group or a header: a date, a status, what a list counts. */
export function Caption({ children, className }: { children: ReactNode; className?: string }) {
  return <p className={cn('m-0 px-4 text-[13px] leading-[1.4] text-caption', className)}>{children}</p>
}
