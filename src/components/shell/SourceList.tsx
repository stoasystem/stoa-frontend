import type { LucideIcon } from 'lucide-react'
import { useLayoutEffect, useRef } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router-dom'
import { ICON, SOURCE_LIST, TOP_BAR, TOUCH_TARGET } from '@/components/base/sizes'
import { cn } from '@/lib/utils'

// Where the sticky list starts: under the bar, its separator and the safe area.
const BELOW_BAR = `calc(${TOP_BAR.height + TOP_BAR.border}px + env(safe-area-inset-top))`

export type SourceListItem = { to: string; label: string; icon: LucideIcon }

/*
 * The administrator's source list (Admin board: 240 wide on the sidebar
 * colour, items 34 high, radius 8, text 14, glyph 18; the open page in the
 * navy tint). On a phone the same links scroll sideways under the bar, each
 * a 44 target.
 */
export function SourceList({
  items,
  activeIndex,
  wide,
}: {
  items: readonly SourceListItem[]
  activeIndex: number
  wide: boolean
}) {
  const { t } = useTranslation('common')
  const strip = useRef<HTMLElement>(null)

  // On a phone, the open page is brought into the strip's view, centred if it
  // was out of it (#991): opened far along, it used to stay off to the right.
  useLayoutEffect(() => {
    const nav = strip.current
    const link = nav?.children[activeIndex]
    if (wide || !nav || !(link instanceof HTMLElement)) return
    const { offsetLeft: left, offsetWidth: width } = link
    if (left >= nav.scrollLeft && left + width <= nav.scrollLeft + nav.clientWidth) return
    nav.scrollLeft = Math.max(0, left - (nav.clientWidth - width) / 2)
  }, [activeIndex, wide])

  return (
    <nav
      ref={strip}
      aria-label={t('navigation.administration')}
      data-source-list={wide ? 'column' : 'strip'}
      className={cn(
        'shrink-0 bg-sidebar',
        wide
          ? 'sticky flex flex-col gap-1 self-start overflow-y-auto border-r border-separator px-3 py-4'
          : 'relative flex gap-1 overflow-x-auto border-b border-separator px-3 py-[3px]',
      )}
      style={wide ? { width: SOURCE_LIST.width, top: BELOW_BAR, height: `calc(100dvh - ${BELOW_BAR})` } : undefined}
    >
      {items.map((item, index) => {
        const active = index === activeIndex
        const Icon = item.icon
        return (
          <Link
            key={item.to}
            to={item.to}
            aria-current={active ? 'page' : undefined}
            className="group flex shrink-0 items-center no-underline"
            // On a phone the strip's links are 44 targets around the 34 drawn item (Sizes).
            style={{ height: wide ? SOURCE_LIST.item : TOUCH_TARGET }}
          >
            <span
              data-source-item
              className={cn(
                'flex w-full items-center gap-2.5 px-2.5 text-[14px] whitespace-nowrap transition-colors duration-[var(--motion-press)] ease-out',
                active ? 'bg-accent-tint font-semibold text-accent' : 'font-medium text-ink group-hover:bg-fill',
              )}
              style={{ height: SOURCE_LIST.item, borderRadius: SOURCE_LIST.itemRadius }}
            >
              <Icon
                aria-hidden="true"
                size={SOURCE_LIST.glyph}
                strokeWidth={ICON.stroke}
                className={active ? 'text-accent' : 'text-caption'}
              />
              <span>{item.label}</span>
            </span>
          </Link>
        )
      })}
    </nav>
  )
}
