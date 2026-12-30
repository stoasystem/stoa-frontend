import { cn } from '@/lib/utils'

/**
 * A person as an account screen names them: the name over the email, or the
 * email alone when there is no name -- never the same address twice (#790).
 */
export function NameAndEmail({ name, email, className }: { name?: string | null; email: string; className?: string }) {
  const shownName = name?.trim()
  return (
    <div className={cn('min-w-0', className)}>
      <p className="truncate font-semibold text-foreground">{shownName || email}</p>
      {shownName && email && <p className="truncate text-sm text-muted-foreground">{email}</p>}
    </div>
  )
}
