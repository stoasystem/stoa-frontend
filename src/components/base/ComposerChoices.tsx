import { ChevronLeft, type LucideIcon } from 'lucide-react'
import { forwardRef, useLayoutEffect, useRef, type ButtonHTMLAttributes, type ReactNode, type RefObject } from 'react'
import { ICON, COMPOSER } from '@/components/base/sizes'
import { cn } from '@/lib/utils'
import { useMotionSurface } from '@/motion'

const SPEC = COMPOSER.choices

const PRESS =
  'cursor-pointer transition-[background-color] duration-[var(--motion-press)] ease-out motion-reduce:transition-none disabled:cursor-not-allowed disabled:opacity-[var(--disabled-opacity)] aria-disabled:opacity-[var(--disabled-opacity)]'

export interface ChoiceButtonProps extends Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'children'> {
  icon: LucideIcon
  /** The word on the button, and its name. */
  label: string
  /** Said after the name, not shown; a dot on the icon stands for it. */
  note?: string
}

/** One way to ask: an icon and its name (#902). As wide as its word needs, and what is left shared out. */
export const ChoiceButton = forwardRef<HTMLButtonElement, ChoiceButtonProps>(function ChoiceButton(
  { icon: Icon, label, note, className, style, ...props },
  ref,
) {
  return (
    <button
      ref={ref}
      type="button"
      className={cn(
        PRESS,
        'flex min-w-0 flex-auto items-center justify-center gap-1.5 border-0 bg-fill px-1.5 text-[16px] font-extrabold leading-none whitespace-nowrap text-ink sm:gap-2.5 sm:text-[18px]',
        // A very narrow phone: the word under its icon, rather than cut.
        'max-[359px]:flex-col max-[359px]:text-[15px]',
        'hover:bg-[color-mix(in_srgb,var(--fill),var(--ink)_8%)] active:bg-[color-mix(in_srgb,var(--fill),var(--ink)_14%)]',
        className,
      )}
      style={{ height: SPEC.button, borderRadius: SPEC.radius - SPEC.padding, ...style }}
      {...props}
    >
      <span aria-hidden="true" className="relative shrink-0 text-[color:var(--lit)]">
        <Icon size={SPEC.glyph} strokeWidth={ICON.stroke + 0.4} />
        {note && <span data-choice-dot className="absolute -top-0.5 -right-1 size-2.5 rounded-full bg-[var(--lit)]" />}
      </span>
      <span>{label}</span>
      {note && <span className="sr-only">, {note}</span>}
    </button>
  )
})

/**
 * The primary tier's way into the composer (#902): the ways to ask as big
 * buttons, or, once the child writes, the composer itself with a way back.
 *
 * Both stay mounted, one of them out of sight, out of the tab order and out
 * of reach (`inert`): the field keeps its text and its cursor while the
 * buttons are up, and it opens out of "Write" and goes back into it
 * (`src/motion`). Whichever has the keyboard hands it to the other.
 */
export function ComposerChoices({
  writing,
  entrance,
  label,
  describedBy,
  disabled,
  notices,
  buttons,
  writeButton,
  field,
  backLabel,
  onBack,
  className,
  children,
}: {
  /** The field is up instead of the buttons. */
  writing: boolean
  /** False where the field is simply there: it came with a draft. */
  entrance: boolean
  label: string
  describedBy?: string
  disabled: boolean
  /** The composer's lines and bubbles, over whichever is up. */
  notices: ReactNode
  buttons: ReactNode
  writeButton: RefObject<HTMLButtonElement | null>
  field: RefObject<HTMLTextAreaElement | null>
  backLabel: string
  onBack: () => void
  className?: string
  /** The composer's own form. */
  children: ReactNode
}) {
  const tray = useRef<HTMLDivElement>(null)
  const row = useRef<HTMLDivElement>(null)
  const surface = useRef<HTMLDivElement>(null)
  const motion = useMotionSurface({
    role: 'menu',
    open: writing,
    surface,
    origin: writeButton,
    entrance,
    linger: true,
    onClose: () => {},
  })

  // In the layout phase the one put away still holds the focus it had.
  useLayoutEffect(() => {
    const focused = document.activeElement
    if (writing && tray.current?.contains(focused)) field.current?.focus()
    else if (!writing && row.current?.contains(focused)) writeButton.current?.focus()
  }, [writing, field, writeButton])

  return (
    <div data-composer-choices={writing ? 'writing' : 'choosing'} className={cn('relative w-full', className)}>
      {notices}
      <div
        ref={tray}
        role="group"
        aria-label={label}
        aria-describedby={describedBy}
        // What Ask opens from and is held over (`src/motion`): the one in sight.
        data-composer={writing ? undefined : 'choices'}
        inert={writing}
        className={cn(
          'flex border border-[color:var(--float-border)]',
          writing ? 'invisible absolute inset-x-0 bottom-0' : 'w-full',
          disabled ? 'bg-fill' : 'bg-surface',
        )}
        style={{
          visibility: writing ? 'hidden' : undefined,
          height: SPEC.height,
          borderRadius: SPEC.radius,
          padding: SPEC.padding,
          gap: SPEC.gap,
          boxShadow: disabled ? 'none' : 'var(--shadow-float)',
        }}
      >
        {buttons}
      </div>
      <div
        ref={row}
        inert={!writing}
        className={cn('flex items-center gap-2', !writing && 'absolute inset-x-0 bottom-0')}
        style={{ display: motion.present ? undefined : 'none' }}
      >
        <button
          type="button"
          aria-label={backLabel}
          title={backLabel}
          data-composer-choices-back
          onClick={onBack}
          className={cn(
            PRESS,
            'flex shrink-0 items-center justify-center border border-[color:var(--float-border)] bg-surface p-0 text-[color:var(--lit)] shadow-[var(--shadow-float)]',
            'hover:bg-[color-mix(in_srgb,var(--surface),var(--ink)_8%)] active:bg-[color-mix(in_srgb,var(--surface),var(--ink)_14%)]',
          )}
          style={{
            width: SPEC.back,
            height: SPEC.back,
            borderRadius: SPEC.radius - SPEC.padding,
            visibility: writing ? undefined : 'hidden',
          }}
        >
          <ChevronLeft size={SPEC.glyph} strokeWidth={ICON.stroke + 0.4} aria-hidden="true" />
        </button>
        <div
          ref={surface}
          {...motion.surfaceProps}
          className="min-w-0 flex-1"
          style={{ borderRadius: COMPOSER.docked.radius }}
        >
          {children}
        </div>
      </div>
    </div>
  )
}
