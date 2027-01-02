import * as React from 'react'
import { cn } from '@/lib/utils'

/*
 * The checkbox of the teacher and admin pages (#991): the platform's own,
 * one size (20), ticked in the accent colour rather than each browser's blue.
 * The label around it is the page's.
 */
export const Checkbox = React.forwardRef<HTMLInputElement, Omit<React.InputHTMLAttributes<HTMLInputElement>, 'type'>>(
  ({ className, ...props }, ref) => (
    <input
      type="checkbox"
      className={cn('h-5 w-5 shrink-0 cursor-pointer accent-primary disabled:cursor-not-allowed disabled:opacity-50', className)}
      ref={ref}
      {...props}
    />
  ),
)
Checkbox.displayName = 'Checkbox'
