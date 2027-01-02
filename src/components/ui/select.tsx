import * as React from 'react'
import { cn } from '@/lib/utils'

/*
 * The select box of the teacher and admin pages (#991), drawn as the text
 * field beside it (`./input`): 40 high, the same rule, ground and type, so a
 * form's fields line up. Still the platform's select, for the keyboard,
 * screen reader and phone wheel every platform already has. Its width is the
 * page's to give (`w-full` in a form column, nothing in a toolbar).
 */
export const Select = React.forwardRef<HTMLSelectElement, React.SelectHTMLAttributes<HTMLSelectElement>>(
  ({ className, ...props }, ref) => (
    <select
      className={cn(
        'stoa-type-input h-10 min-w-0 cursor-pointer rounded-md border border-border/90 bg-card/75 px-3 text-sm text-foreground focus-visible:border-primary/45 disabled:cursor-not-allowed disabled:opacity-50',
        className,
      )}
      ref={ref}
      {...props}
    />
  ),
)
Select.displayName = 'Select'
