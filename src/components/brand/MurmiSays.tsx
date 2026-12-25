import { Link } from 'react-router-dom'
import { Button } from '@/components/base/Button'
import { BUTTON_SIZES, OPTICAL_PAD_TOP } from '@/components/base/sizes'
import { Murmi } from '@/components/brand/Murmi'
import { cn } from '@/lib/utils'

/** The one thing to do: a way to somewhere, or something done here. */
export type MurmiSaysAction = { label: string } & ({ to: string; /** The router state it goes with. */ state?: unknown; onClick?: () => void } | { to?: undefined; onClick: () => void })

/**
 * Murmi, large, and what it says (#902): a title, a line and the one thing to
 * do. The primary tier's home and its star map say what comes next with it.
 * All its words come from the page, already in the student's language.
 *
 * It takes the width it is given and lays itself out for that, not for the
 * window's: a narrow one has a smaller Murmi and a button across the bubble.
 * Murmi is decorative and holds still under reduced motion (`Murmi`).
 */
export function MurmiSays({
  mood,
  title,
  line,
  action,
  titleAs: Title = 'h2',
  className,
}: {
  mood: 'waving' | 'pointing' | 'steps'
  title: string
  line: string
  action: MurmiSaysAction
  titleAs?: 'h1' | 'h2' | 'h3' | 'p'
  className?: string
}) {
  return (
    <div data-murmi-says={mood} className={cn('@container w-full', className)}>
      <div className="flex items-end gap-1 [--murmi-says:104px] @lg:gap-5 @lg:[--murmi-says:176px]">
        <Murmi mood={mood} size="var(--murmi-says)" animated />
        <div className="relative mb-1.5 min-w-0 flex-1 rounded-[24px] border border-[color:var(--sky-glass-border)] bg-[var(--sky-card)] p-4 text-left text-[color:var(--on-sky-text)] @lg:mb-3.5 @lg:p-6">
          {/* The bubble's tail, towards Murmi. */}
          <span
            aria-hidden="true"
            className="absolute bottom-[34px] -left-[9px] size-4 rotate-45 border-b border-l border-[color:var(--sky-glass-border)] bg-[var(--sky-card)]"
          />
          <Title className="m-0 text-[20px] font-extrabold leading-tight break-words @lg:text-[26px]">{title}</Title>
          <p className="mt-1.5 mb-4 text-[16px] leading-snug break-words text-[color:var(--on-sky-text-body)] @lg:text-[18px]">{line}</p>
          <Button
            variant="onSky"
            size="huge"
            lift
            asChild={action.to !== undefined}
            onClick={action.onClick}
            // A long label takes a second line rather than run out of the bubble.
            className="w-full max-w-full whitespace-normal text-center font-extrabold leading-tight @lg:w-auto"
            style={{ height: 'auto', minHeight: BUTTON_SIZES.huge.height, paddingBlock: `calc(10px + ${OPTICAL_PAD_TOP}) 10px` }}
          >
            {action.to !== undefined ? <Link to={action.to} state={action.state}>{action.label}</Link> : action.label}
          </Button>
        </div>
      </div>
    </div>
  )
}
