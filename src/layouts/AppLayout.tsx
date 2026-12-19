import { useState, type ReactNode } from 'react'
import {
  BarChart3,
  BookMarked,
  BookOpen,
  CreditCard,
  GraduationCap,
  HelpCircle,
  History,
  LayoutDashboard,
  LibraryBig,
  MessageCircle,
  Route,
  Settings,
  ShieldCheck,
  TicketCheck,
  User,
  Users,
  type LucideIcon,
} from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { useLocation } from 'react-router-dom'
import { CHANGE_PASSWORD_PATH, type AppNavIcon } from '@/app/router/routeManifest'
import { InternalDebugPanel } from '@/components/internal/InternalDebugPanel'
import { activeNavIndex, shellNavigationFor } from '@/components/shell/shellNavigation'
import { SourceList } from '@/components/shell/SourceList'
import { TopBar } from '@/components/shell/TopBar'
import { UsagePeriodBanner } from '@/components/shell/UsagePeriodBanner'
import { SOURCE_LIST_QUERY, WIDE_QUERY, useMediaQuery } from '@/hooks/layout/useMediaQuery'
import { getDefaultRouteForRole } from '@/lib/authRoutes'
import type { AppNavItem } from '@/lib/navigation'
import { ShellCoverContext } from '@/layouts/shellCover'
import { TopBarSlotContext } from '@/layouts/topBarSlot'
import { cn } from '@/lib/utils'
import { useAuthStore } from '@/store/authStore'

const navIcons: Record<AppNavIcon, LucideIcon> = {
  analytics: BarChart3,
  billing: CreditCard,
  chat: MessageCircle,
  curriculum: BookMarked,
  dashboard: LayoutDashboard,
  history: History,
  moderation: ShieldCheck,
  profile: User,
  practice: Route,
  questionBank: LibraryBig,
  reports: BookOpen,
  requests: TicketCheck,
  settings: Settings,
  students: Users,
  support: HelpCircle,
  teachers: GraduationCap,
}

export type AppSurface = 'light' | 'sky'

/*
 * The app shell (#18; #13 points 5 and 6). A 56 top bar with the logo, the
 * bell and the avatar, for every role; no sidebar and no bottom tab bar. A
 * teacher or parent gets their pages as a segmented control, an administrator
 * a source list. Everything the account needs (profile, language, password,
 * help, sign-out) is behind the avatar, at every width.
 *
 * `surface="sky"` paints the page area as the dark sky (the planet, the stage)
 * and scopes the sky tokens to it, and the bar goes with it: the boards drew
 * it light everywhere, and over the sky that read as another product (#183
 * review), so a sky page has a sky bar. Light pages keep the light bar.
 *
 * `bleed` hands the page area to the page whole: no padding, exactly the height
 * under the bar, nothing scrolls. The planet uses it, with Ask beside or over
 * it (#49); the page then paints its own surfaces.
 *
 * On a sky page the whole shell is the sky, not only the page area: the bar is
 * the sky at 86%, and what showed through the rest was the light ground, so
 * the bar came out a shade lighter than the sky under it (#649).
 *
 * `seamlessBar` drops the line under the bar, so bar and page read as one
 * sky. Only the star map asks for it: nothing scrolls under its bar, and the
 * subject row below is part of the same sky (#649). The other sky pages keep
 * the line, because their content scrolls under the sticky bar.
 */
export function AppLayout({
  children,
  surface = 'light',
  bleed = false,
  seamlessBar = false,
}: {
  children: ReactNode
  surface?: AppSurface
  bleed?: boolean
  /** No separator under the bar (the star map, #649). */
  seamlessBar?: boolean
}) {
  const { t } = useTranslation('common')
  const location = useLocation()
  const user = useAuthStore((state) => state.user)
  const wide = useMediaQuery(WIDE_QUERY)
  const roomForSourceList = useMediaQuery(SOURCE_LIST_QUERY)
  // Under a forced password change every page but the change sends the
  // account back to it (ProtectedRoute), and the backend refuses everything
  // else (#412). The shell offers no page and no bell, which could only be
  // refused. The logo, the way home, leads to the change, which is this
  // account's home for now, with the state the page has: the page the change
  // carries stays carried through a look at Help and back.
  const forcedChange = Boolean(user?.mustChangePassword)
  const homePath = forcedChange ? CHANGE_PASSWORD_PATH : user ? getDefaultRouteForRole(user.role) : '/'
  const navigation = user && !forcedChange ? shellNavigationFor(user.role) : ({ kind: 'none' } as const)
  const items: readonly AppNavItem[] = navigation.kind === 'none' ? [] : navigation.items
  const activeIndex = activeNavIndex(items, location.pathname, user?.role, location.search)
  const [covered, setCovered] = useState(false)
  // The bar's place left of the bell, for the page to fill (the star map's search).
  const [topBarSlot, setTopBarSlot] = useState<HTMLElement | null>(null)
  const label = (item: AppNavItem) => t(item.labelKey ?? item.label, { defaultValue: item.label })

  const page = (
    <main
      data-surface={surface === 'sky' ? 'sky' : undefined}
      className={cn(
        'min-w-0 flex-1',
        bleed && 'relative flex min-h-0 flex-col overflow-hidden',
        surface === 'sky' ? 'bg-sky text-on-sky' : 'bg-ground text-ink',
      )}
    >
      {bleed ? (
        children
      ) : (
        /* Placement: page padding 36 top and 48 at the sides; 8 and 16 on a phone. */
        <div className={cn(wide ? 'px-12 pt-9 pb-12' : 'px-4 pt-2 pb-8')}>{children}</div>
      )}
    </main>
  )

  return (
    <ShellCoverContext.Provider value={setCovered}>
      <TopBarSlotContext.Provider value={topBarSlot}>
        <div
          data-app-shell
          data-surface={surface === 'sky' ? 'sky' : undefined}
          className={cn(
            'flex flex-col',
            surface === 'sky' ? 'bg-sky text-on-sky' : 'bg-ground text-ink',
            bleed ? 'h-dvh overflow-hidden' : 'min-h-screen',
          )}
        >
          <TopBar
            covered={covered}
            sky={surface === 'sky'}
            seamless={seamlessBar}
            homePath={homePath}
            homeState={forcedChange ? location.state : undefined}
            wide={wide}
            bell={Boolean(user) && !forcedChange}
            segments={
              navigation.kind === 'segmented'
                ? navigation.items.map((item) => ({ to: item.path, label: label(item) }))
                : undefined
            }
            activeIndex={activeIndex}
            slotRef={setTopBarSlot}
          />
          {/* A student's or parent's usage period nearing its end or over (#616). */}
          {user && !forcedChange && <UsagePeriodBanner sky={surface === 'sky'} />}
          {navigation.kind === 'sourceList' ? (
            <div className={cn('flex flex-1', roomForSourceList ? 'flex-row' : 'flex-col')}>
              <SourceList
                wide={roomForSourceList}
                activeIndex={activeIndex}
                items={navigation.items.map((item) => ({ to: item.path, label: label(item), icon: navIcons[item.icon] }))}
              />
              {page}
            </div>
          ) : (
            <div className={cn('flex flex-1', bleed && 'min-h-0')}>{page}</div>
          )}
          <InternalDebugPanel />
        </div>
      </TopBarSlotContext.Provider>
    </ShellCoverContext.Provider>
  )
}
