import * as Menu from '@radix-ui/react-dropdown-menu'
import { Check, ChevronLeft, ChevronRight, CircleHelp, ClipboardList, CreditCard, Globe, KeyRound, LogOut, UserRound, type LucideIcon } from 'lucide-react'
import { createContext, useContext, useRef, useState, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, useLocation } from 'react-router-dom'
import { navAreaForRole } from '@/app/router/routeManifest'
import { Avatar, type AvatarSize } from '@/components/base/Avatar'
import { ACCOUNT_MENU, ICON, TOUCH_TARGET } from '@/components/base/sizes'
import { accountMenuFor } from '@/components/shell/accountMenuTargets'
import { DropdownMenu, DropdownMenuPanel, DropdownMenuTrigger } from '@/components/ui/dropdown-menu'
import { useSignOut } from '@/hooks/auth/useSignOut'
import { languageNameKeys, useChangeLanguage } from '@/hooks/i18n/useChangeLanguage'
import { supportedLanguages } from '@/i18n/languages'
import { cn } from '@/lib/utils'
import { useAuthStore } from '@/store/authStore'

/*
 * Components board, "Account menu": language, password, support and sign-out
 * live behind the avatar. Radix gives it the menu keyboard model: Enter, Space
 * or the arrow keys open it, the arrows move, Escape closes it and focus goes
 * back to the avatar. It works the same at every width (#2, #20).
 */

/** PANEL's 1px border and p-1.5: how far in from the panel's edge an item starts. */
const PANEL_INSET = 7
const PANEL =
  'z-50 flex flex-col border border-[color:var(--float-border)] bg-[rgba(255,255,255,0.96)] p-1.5 text-ink shadow-[var(--shadow-float)] backdrop-blur-[20px] outline-none'
// Over a sky page (card 136): a dark flat card with the hard offset cast; brand-tokens.css remaps its names.
const SKY_PANEL = cn(PANEL, 'bg-card shadow-[var(--shadow-hard)] backdrop-blur-none')
const skyScope = { 'data-surface': 'sky', 'data-sky-menu': '' }
const ITEM =
  'flex w-full cursor-pointer select-none items-center gap-2.5 border-0 bg-transparent px-2.5 text-left text-[14px] text-ink no-underline data-[highlighted]:bg-fill data-[disabled]:cursor-default data-[disabled]:opacity-40'

function ItemBody({ icon: Icon, children, tone }: { icon: LucideIcon; children: ReactNode; tone?: 'red' }) {
  return (
    <>
      <Icon
        aria-hidden="true"
        size={ACCOUNT_MENU.glyph}
        strokeWidth={ICON.stroke}
        className={cn('shrink-0', tone === 'red' ? 'text-red' : 'text-caption')}
      />
      <span className="flex-1">{children}</span>
    </>
  )
}

// 34 as drawn; 44 on a phone, where each item is a touch target (Sizes).
const ItemHeight = createContext<number>(ACCOUNT_MENU.item)
// Told when an item opens a page, so the page, not the avatar, keeps focus.
const ChosePage = createContext<() => void>(() => {})
function useItemStyle() {
  return { height: useContext(ItemHeight), borderRadius: ACCOUNT_MENU.itemRadius }
}

function LinkItem({
  to,
  state,
  icon,
  children,
}: {
  to: string | null
  state?: unknown
  icon: LucideIcon
  children: ReactNode
}) {
  const itemStyle = useItemStyle()
  const chosePage = useContext(ChosePage)
  if (!to) {
    return (
      <Menu.Item disabled className={ITEM} style={itemStyle}>
        <ItemBody icon={icon}>{children}</ItemBody>
      </Menu.Item>
    )
  }
  return (
    <Menu.Item asChild className={ITEM} style={itemStyle} onSelect={chosePage}>
      <Link to={to} state={state}>
        <ItemBody icon={icon}>{children}</ItemBody>
      </Link>
    </Menu.Item>
  )
}

const extraIcons: Record<string, LucideIcon> = { assignments: ClipboardList, billing: CreditCard }

export function AccountMenu({
  avatarSize = 30,
  touch = false,
  onSky = false,
}: {
  avatarSize?: AvatarSize
  /** A phone: the avatar and every item get a 44 target; what is drawn stays the same. */
  touch?: boolean
  /** In the bar over a sky page: the avatar takes the bar's sky values and the menu is a dark card. */
  onSky?: boolean
}) {
  const { t } = useTranslation('common')
  const user = useAuthStore((state) => state.user)
  const location = useLocation()
  const { signOut, isSigningOut } = useSignOut()
  const { current, changeLanguage } = useChangeLanguage()
  const openedPage = useRef(false)
  const [languagesOpen, setLanguagesOpen] = useState(false)
  const languageTrigger = useRef<HTMLDivElement>(null)

  if (!user) return null

  const targets = accountMenuFor(navAreaForRole(user.role))
  // Under a forced password change (an administrator reset) the change is the
  // one page the account can use: every other sends it back there (#412). So
  // the menu leaves out the pages and keeps Language (the screen switches;
  // useChangeLanguage stores nothing then), Help, a public page, and Sign out.
  const forcedChange = Boolean(user.mustChangePassword)
  const itemHeight = touch ? TOUCH_TARGET : ACCOUNT_MENU.item
  const itemStyle = { height: itemHeight, borderRadius: ACCOUNT_MENU.itemRadius }
  // Beside the menu there is no room on a phone: at 375 a submenu flipped to
  // the left of the 260 panel and opened at -152, half off the screen, where
  // nothing in it could be tapped (#162). There it opens over the panel, at
  // the panel's width; Radix keeps a submenu on its side, so the offset is the
  // panel's width back, less the panel's border and padding the item sits
  // inside, so the two lie edge on edge (#184).
  const panel = onSky ? SKY_PANEL : PANEL
  const scope = onSky ? skyScope : {}
  const subPlacement = touch
    ? { sideOffset: -(ACCOUNT_MENU.width - PANEL_INSET), width: ACCOUNT_MENU.width }
    : { sideOffset: 6, width: undefined }

  return (
    <DropdownMenu onOpenChange={(open) => !open && setLanguagesOpen(false)}>
      <DropdownMenuTrigger asChild>
        <button
          type="button"
          aria-label={t('accountMenu.open')}
          title={t('accountMenu.open')}
          data-account-trigger
          data-bar-control={onSky || undefined}
          className="group inline-flex shrink-0 cursor-pointer items-center justify-center border-0 bg-transparent p-0 focus-visible:outline-none"
          style={touch ? { width: TOUCH_TARGET, height: TOUCH_TARGET } : { width: avatarSize, height: avatarSize }}
        >
          <span className="inline-flex rounded-full group-focus-visible:outline-2 group-focus-visible:outline-offset-2 group-focus-visible:outline-ring">
            <Avatar name={user.name} size={avatarSize} />
          </span>
        </button>
      </DropdownMenuTrigger>
      <ItemHeight.Provider value={itemHeight}>
      <ChosePage.Provider value={() => (openedPage.current = true)}>
        <DropdownMenuPanel
          align="end"
          sideOffset={8}
          collisionPadding={8}
          aria-label={t('accountMenu.open')}
          className={panel}
          {...scope}
          // Escape or a click outside hands focus back to the avatar. An item
          // that opened a page leaves focus to that page (/me#password moves
          // it to the password section).
          onCloseAutoFocus={(event) => {
            if (!openedPage.current) return
            openedPage.current = false
            event.preventDefault()
          }}
          style={{ width: ACCOUNT_MENU.width, maxWidth: 'calc(100vw - 16px)', borderRadius: 12 }}
        >
          <div className="mb-1.5 flex items-center gap-2.5 border-b border-hairline px-2.5 pt-1.5 pb-2.5">
            {/* The board draws 34 here; the Sizes board has no 34, so it is 36. */}
            <Avatar name={user.name} size={36} />
            <div className="flex min-w-0 flex-col">
              <span className="truncate text-[14px] leading-[1.3] font-semibold">{user.name}</span>
              <span className="truncate text-[12px] leading-[1.3] text-caption">{t(`roles.${user.role}`)}</span>
            </div>
          </div>

          {!forcedChange && (
            <LinkItem to={targets.profile} icon={UserRound}>
              {t(targets.profileLabelKey)}
            </LinkItem>
          )}

          <Menu.Sub open={languagesOpen} onOpenChange={setLanguagesOpen}>
            <Menu.SubTrigger
              ref={languageTrigger}
              className={ITEM}
              style={itemStyle}
              // Where the languages lie over the menu, only a tap opens them. A
              // mouse resting on the item would arm Radix's 100 ms hover-open,
              // which fires after Back and lays them over the menu again (#791).
              onPointerMove={touch ? (event) => event.preventDefault() : undefined}
            >
              <ItemBody icon={Globe}>{t('language.label')}</ItemBody>
              <span className="text-[13px] text-caption">{t(languageNameKeys[current])}</span>
              <ChevronRight aria-hidden="true" size={14} strokeWidth={2} className="shrink-0 text-tertiary" />
            </Menu.SubTrigger>
            <Menu.Portal>
              <Menu.SubContent
                sideOffset={subPlacement.sideOffset}
                collisionPadding={8}
                className={panel}
                {...scope}
                style={{ minWidth: 180, width: subPlacement.width, borderRadius: 12 }}
              >
                {/* On a phone the languages lie over the menu, which has no
                    arrow key to go back with: this is the way back (#791). */}
                {touch && (
                  <>
                    <Menu.Item
                      className={ITEM}
                      style={itemStyle}
                      data-account-menu-back
                      onSelect={(event) => {
                        // Back to the menu, which stays open.
                        event.preventDefault()
                        setLanguagesOpen(false)
                        languageTrigger.current?.focus()
                      }}
                    >
                      <ChevronLeft aria-hidden="true" size={ACCOUNT_MENU.glyph} strokeWidth={ICON.stroke} className="shrink-0 text-caption" />
                      <span className="flex-1">{t('actions.back')}</span>
                    </Menu.Item>
                    <Menu.Separator className="mx-0 my-1.5 h-px bg-hairline" />
                  </>
                )}
                <Menu.RadioGroup value={current}>
                  {supportedLanguages.map((code) => (
                    <Menu.RadioItem
                      key={code}
                      value={code}
                      lang={code}
                      onSelect={() => changeLanguage(code)}
                      className={ITEM}
                      style={itemStyle}
                    >
                      <span className="flex-1">{t(languageNameKeys[code])}</span>
                      <Menu.ItemIndicator>
                        <Check aria-hidden="true" size={16} strokeWidth={ICON.stroke} className="text-accent" />
                      </Menu.ItemIndicator>
                    </Menu.RadioItem>
                  ))}
                </Menu.RadioGroup>
              </Menu.SubContent>
            </Menu.Portal>
          </Menu.Sub>

          {!forcedChange && targets.password && (
            <LinkItem to={targets.password} icon={KeyRound}>
              {t('actions.changePassword')}
            </LinkItem>
          )}
          {/* Help keeps what the change carries, for the logo to bring it back. */}
          <LinkItem to={targets.help} state={forcedChange ? location.state : undefined} icon={CircleHelp}>
            {t('accountMenu.help')}
          </LinkItem>
          {!forcedChange &&
            targets.extras.map((extra) => (
              <LinkItem key={extra.key} to={extra.to} icon={extraIcons[extra.key] ?? CircleHelp}>
                {t(extra.labelKey)}
              </LinkItem>
            ))}

          <Menu.Separator className="mx-0 my-1.5 h-px bg-hairline" />
          <Menu.Item
            className={cn(ITEM, 'text-red')}
            style={itemStyle}
            disabled={isSigningOut}
            onSelect={() => void signOut()}
          >
            <ItemBody icon={LogOut} tone="red">
              {t('actions.logOut')}
            </ItemBody>
          </Menu.Item>
        </DropdownMenuPanel>
      </ChosePage.Provider>
      </ItemHeight.Provider>
    </DropdownMenu>
  )
}
