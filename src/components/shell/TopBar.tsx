import { ChevronLeft } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router-dom'
import { SegmentedNav, type SegmentedNavItem } from '@/components/base/Segmented'
import { TOP_BAR, TOP_BAR_PHONE, TOUCH_TARGET } from '@/components/base/sizes'
import { StoaLogo } from '@/components/common/StoaLogo'
import { NotificationCenter } from '@/components/notifications/NotificationCenter'
import { AccountMenu } from '@/components/shell/AccountMenu'
import { cn } from '@/lib/utils'

/*
 * The one top bar (Sizes: 56 high; logo 48, bell 36, avatar 30, gap 6, side
 * padding 20. Placement, phone: 44 below the safe area, 16 / 8 from the edges,
 * logo 40, avatar 28). The logo's box is taller than its drawing (37, phone 31). Surface at 86% under a blur, a separator underneath.
 * The logo is the home button; there is no separate Home (canvas rule 6).
 *
 * On a phone every control is a 44 target (Sizes) while drawn at its board
 * size. The targets sit side by side with no gap, and the avatar's reaches
 * into the 8 px edge padding, so the drawn avatar stays 8 from the edge and no
 * two targets overlap.
 *
 * Over a sky page (`sky`) the bar is the sky too, solid and flat since card
 * 136, with the logo in white and the bell and avatar in their sky values: a
 * white bar over the night sky read as a different product (#183 review). The
 * light pages keep the light bar under its blur.
 *
 * `seamless` leaves the separator out, for a page whose top is one surface
 * with the bar (the star map, #649). Over the sky it also lays the map's mist
 * (--sky-mist) on the bar, since the map's canvas never shows bare --sky.
 */
export function TopBar({
  homePath,
  homeState,
  wide,
  segments,
  activeIndex,
  bell,
  covered = false,
  sky = false,
  seamless = false,
  slotRef,
}: {
  homePath: string
  /** The state the logo's link carries (a forced password change keeps its page in it). */
  homeState?: unknown
  wide: boolean
  /** A teacher's or parent's pages; below the bar on a phone. */
  segments?: readonly SegmentedNavItem[]
  activeIndex: number
  /** The notification bell, for a signed-in account. */
  bell: boolean
  /** Under a modal (the phone Ask sheet): dimmed with the page, and inert. */
  covered?: boolean
  /** Over a sky page: the bar is the sky as well. */
  sky?: boolean
  /** No separator under the bar: the page below continues its surface. */
  seamless?: boolean
  /** The place left of the bell a page can fill (`TopBarSlotContext`). */
  slotRef?: (element: HTMLElement | null) => void
}) {
  const { t } = useTranslation('common')
  const bar = wide ? TOP_BAR : TOP_BAR_PHONE
  const touch = !wide
  const avatarOverhang = touch ? (TOUCH_TARGET - TOP_BAR_PHONE.avatar) / 2 : 0
  const segmented = segments && segments.length > 0 && (
    <SegmentedNav
      items={segments}
      activeIndex={activeIndex}
      label={t('navigation.primary')}
      fullWidth={touch}
      hitHeight={touch ? TOUCH_TARGET : undefined}
    />
  )

  return (
    <header
      data-top-bar
      data-surface={sky ? 'sky' : undefined}
      inert={covered || undefined}
      className={cn(
        'sticky top-0 z-30',
        !seamless && 'border-b',
        !seamless && (sky ? 'border-[color:var(--sky-glass-border)]' : 'border-separator'),
      )}
      style={{
        background: sky
          ? seamless
            ? 'linear-gradient(var(--sky-mist), var(--sky-mist)), var(--sky)'
            : 'var(--sky)'
          : 'var(--bar)',
        ...(sky ? {} : { backdropFilter: 'blur(var(--bar-blur))', WebkitBackdropFilter: 'blur(var(--bar-blur))' }),
        paddingTop: 'env(safe-area-inset-top)',
      }}
    >
      <div
        data-top-bar-row
        className="grid items-center"
        style={{
          height: bar.height,
          gridTemplateColumns: '1fr auto 1fr',
          paddingLeft: wide ? TOP_BAR.paddingX : TOP_BAR_PHONE.paddingLeft,
          paddingRight: wide ? TOP_BAR.paddingX : Math.max(0, TOP_BAR_PHONE.paddingRight - avatarOverhang),
        }}
      >
        <Link
          to={homePath}
          state={homeState}
          aria-label={t('navigation.logoHome')}
          data-logo-link
          className="flex items-center justify-self-start"
          // A target at least 44 wide whatever the logo's width.
          style={{ height: bar.height, minWidth: touch ? TOUCH_TARGET : undefined }}
        >
          <StoaLogo height={bar.logo} variant={sky ? 'light' : 'dark'} />
        </Link>
        <div className="justify-self-center">{wide && segmented}</div>
        <div className="flex items-center justify-self-end" style={{ gap: touch ? 0 : bar.gap }}>
          {/* No box of its own (`contents`): empty, it adds no gap; filled, its controls sit in the row. */}
          {slotRef && <div ref={slotRef} data-top-bar-slot className="contents" />}
          {bell && <NotificationCenter hitSize={touch ? TOUCH_TARGET : undefined} onSky={sky} />}
          <AccountMenu avatarSize={bar.avatar} touch={touch} onSky={sky} />
        </div>
      </div>
      {!wide && segmented && <div className="px-4 pb-[3px]">{segmented}</div>}
      {covered && (
        <div
          aria-hidden="true"
          data-top-bar-dim
          data-ask-motion="dim"
          className="pointer-events-none absolute inset-0"
          style={{ background: 'rgba(0, 0, 0, 0.25)' }}
        />
      )}
    </header>
  )
}

/*
 * The way up from a student's sky page (card 136): no border, "‹ the level
 * above", in the star map's breadcrumb size and colour.
 */
export function SkyBackLink({ to, label }: { to: string; label: string }) {
  return (
    <Link
      to={to}
      data-sky-back
      className="t-label inline-flex min-h-11 min-w-0 max-w-full items-center gap-1 self-start text-[color:var(--on-sky-plain)] no-underline hover:opacity-70 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
    >
      <ChevronLeft size={18} strokeWidth={1.6} aria-hidden="true" className="shrink-0" />
      <span className="t-clamp-1 min-w-0" title={label}>
        {label}
      </span>
    </Link>
  )
}
