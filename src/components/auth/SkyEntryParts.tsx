/*
 * What the pages before sign-in are built from, on the sky (#980): a notice, a
 * field with its error under it, and a button whose label may take two lines.
 */
import type { ComponentProps, ReactNode, Ref } from 'react'
import { CircleAlert, Info } from 'lucide-react'
import { Button } from '@/components/base/Button'
import { OPTICAL_PAD_TOP } from '@/components/base/sizes'
import { skyErrorClass, skyInputClass, skyInvalidInputClass, skyLabelClass } from '@/components/auth/skyFields'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { cn } from '@/lib/utils'

/** An error on the sky: white, with a glyph, never red (skyFields.ts). */
export function SkyFieldAlert({ id, className, children }: { id?: string; className?: string; children: ReactNode }) {
  return (
    <p id={id} className={cn(skyErrorClass, className)} role="alert">
      <CircleAlert aria-hidden="true" size={16} strokeWidth={1.6} className="mt-px shrink-0" />
      <span>{children}</span>
    </p>
  )
}

/** A sentence about the whole page, in a glass box. An `alert` carries the warning glyph. */
export function SkyNotice({
  role,
  ref,
  children,
  ...rest
}: {
  role?: 'alert' | 'status'
  ref?: Ref<HTMLParagraphElement>
  id?: string
  tabIndex?: number
  children: ReactNode
}) {
  const Icon = role === 'alert' ? CircleAlert : Info
  return (
    <p
      ref={ref}
      role={role}
      className="mt-6 mb-0 flex items-start gap-2.5 rounded-[12px] border border-[color:var(--sky-glass-border)] bg-[var(--sky-card)] px-4 py-3 text-[15px] leading-[1.45] text-[color:var(--on-sky-text)]"
      {...rest}
    >
      <Icon aria-hidden="true" size={18} strokeWidth={1.8} className="mt-[2px] shrink-0 text-[color:var(--lit)]" />
      <span className="min-w-0 break-words">{children}</span>
    </p>
  )
}

/**
 * A labelled field. Its error stands under it and is read with it, before its
 * own help (#409). An error that only repeats the help takes the help's place.
 */
export function SkyField({
  id,
  label,
  error,
  hint,
  className,
  ...input
}: Omit<ComponentProps<typeof Input>, 'id'> & { id: string; label: string; error?: string; hint?: string }) {
  const errorId = `${id}-error`
  const hintId = `${id}-hint`
  const shownHint = hint !== error ? hint : undefined
  const describedBy = [error && errorId, shownHint && hintId].filter(Boolean).join(' ')
  return (
    <div>
      <Label htmlFor={id} className={skyLabelClass}>{label}</Label>
      <Input
        id={id}
        aria-invalid={error ? true : undefined}
        aria-describedby={describedBy || undefined}
        className={cn(skyInputClass, 'mt-2', error && skyInvalidInputClass, className)}
        {...input}
      />
      {error && <SkyFieldAlert id={errorId} className="mt-2 mb-0">{error}</SkyFieldAlert>}
      {shownHint && (
        <p id={hintId} className="mt-2 mb-0 text-[13px] leading-[1.4] text-[color:var(--on-sky-text-caption)]">
          {shownHint}
        </p>
      )}
    </div>
  )
}

/** The page's one filled button. Its label may name an account, so it can take a second line. */
export function SkyEntryButton(props: Omit<ComponentProps<typeof Button>, 'variant' | 'size' | 'fullWidth'>) {
  return (
    <Button
      {...props}
      variant="onSky"
      size="large"
      fullWidth
      className={cn('max-w-full whitespace-normal text-center leading-tight', props.className)}
      style={{ height: 'auto', minHeight: 50, paddingBlock: `calc(10px + ${OPTICAL_PAD_TOP}) 10px`, ...props.style }}
    />
  )
}
