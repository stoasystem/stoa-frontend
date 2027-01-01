/**
 * The avatar menu (#13 point 4, #46, built in #18): the fixed items every role
 * gets, a role's extras between Help and Sign out, every link a registered
 * route, the menu keyboard model, and the one shared sign-out.
 *
 * "Switch account" and "Add account" are gone: one account per browser, and
 * to switch person you sign out and sign in again (#320, ADR 0003).
 */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, matchPath, useLocation } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { isAdmitted } from '@/app/router/AppRoutes'
import { navAreaForRole, pageRoutes, type AppNavArea } from '@/app/router/routeManifest'
import { shellNavigationFor } from '@/components/shell/shellNavigation'
import { AccountMenu } from '@/components/shell/AccountMenu'
import { accountMenuFor, isRegisteredPage } from '@/components/shell/accountMenuTargets'
import { type CurrentUser, useAuthStore } from '@/store/authStore'
import type { UserRole } from '@/types/user'

const i18n = vi.hoisted(() => ({ language: 'en', changeLanguage: vi.fn(async () => {}) }))
vi.mock('react-i18next', () => ({
  useTranslation: () => ({ t: (key: string) => key, i18n }),
}))

const { signOut, updateLocale } = vi.hoisted(() => ({
  signOut: vi.fn(async () => {}),
  updateLocale: vi.fn(),
}))
vi.mock('@/hooks/auth/useSignOut', () => ({ useSignOut: () => ({ signOut, isSigningOut: false }) }))
vi.mock('@/hooks/auth/useUpdateLocalePreferenceMutation', () => ({
  useUpdateLocalePreferenceMutation: () => ({ mutate: updateLocale }),
}))

// Lets one test pretend billing is back (card 007 withdrew its routes).
const registry = vi.hoisted(() => ({ everything: false }))
vi.mock('@/components/shell/accountMenuTargets', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/components/shell/accountMenuTargets')>()
  return {
    ...actual,
    accountMenuFor: (area: AppNavArea, isRegistered?: (path: string) => boolean) =>
      actual.accountMenuFor(area, registry.everything ? () => true : isRegistered),
  }
})

beforeEach(() => {
  signOut.mockClear()
  updateLocale.mockClear()
  i18n.changeLanguage.mockClear()
  registry.everything = false
})
afterEach(() => useAuthStore.setState({ user: null, accessToken: null, isAuthenticated: false }))

let pathname = ''
function LocationProbe() {
  pathname = useLocation().pathname
  return null
}

function renderMenu(role: UserRole, onSky = false) {
  useAuthStore.setState({
    user: { id: 'u-1', name: 'Lina Meier', email: 'lina@example.com', role } as CurrentUser,
    accessToken: 'token',
    isAuthenticated: true,
  })
  render(
    <QueryClientProvider client={new QueryClient()}>
      <MemoryRouter>
        <button type="button">before</button>
        <AccountMenu onSky={onSky} />
        <LocationProbe />
      </MemoryRouter>
    </QueryClientProvider>,
  )
  return screen.getByRole('button', { name: 'accountMenu.open' })
}

async function openWithMouse(role: UserRole) {
  await userEvent.click(renderMenu(role))
  return screen.getByRole('menu', { name: 'accountMenu.open' })
}

const itemNames = (menu: HTMLElement) =>
  within(menu)
    .getAllByRole('menuitem')
    .map((item) => item.textContent?.replace(/language\.english$/, '').trim())

// Change password is a teacher's and a parent's only: everyone else changes it
// on /me, which the Profile item already opens.
const FIXED = ['navigation.profile', 'language.label', 'accountMenu.help']
const WITH_PASSWORD = ['navigation.profile', 'language.label', 'actions.changePassword', 'accountMenu.help']
// A parent's profile is "Account and family", the page's own title (#790).
const PARENT_ACCOUNT = 'routes.parentAccountOperations.title'
const PARENT_FIXED = [PARENT_ACCOUNT, ...WITH_PASSWORD.slice(1)]
const profileLabel = (role: UserRole) => (role === 'parent' ? PARENT_ACCOUNT : 'navigation.profile')

describe('the account menu over a sky page (card 136)', () => {
  // Portalled out of the sky bar, it carried the light card's white face onto the night sky.
  it('is a dark flat card in its own sky scope on a student sky page', async () => {
    await userEvent.click(renderMenu('student', true))
    const menu = screen.getByRole('menu', { name: 'accountMenu.open' })
    expect(menu).toHaveAttribute('data-surface', 'sky')
    expect(menu).toHaveAttribute('data-sky-menu')
    expect(menu.className).toContain('bg-card')
    expect(menu.className).toContain('shadow-[var(--shadow-hard)]')
    expect(menu.className).not.toMatch(/rgba\(255,255,255|backdrop-blur-\[/)
  })

  it('keeps the light card on a light page', async () => {
    await userEvent.click(renderMenu('teacher'))
    const menu = screen.getByRole('menu', { name: 'accountMenu.open' })
    expect(menu).not.toHaveAttribute('data-surface')
    expect(menu).not.toHaveAttribute('data-sky-menu')
    expect(menu.className).toContain('bg-[rgba(255,255,255,0.96)]')
  })
})

describe('the account menu', () => {
  it.each([
    ['teacher', WITH_PASSWORD],
    ['parent', PARENT_FIXED],
  ] as const)('offers a %s the fixed items and Change password, sign-out last', async (role, fixed) => {
    const menu = await openWithMouse(role)
    expect(itemNames(menu)).toEqual([...fixed, 'actions.logOut'])
  })

  it.each(['admin', 'organization_admin'] as const)('offers a %s the fixed items, sign-out last', async (role) => {
    const menu = await openWithMouse(role)
    expect(itemNames(menu)).toEqual([...FIXED, 'actions.logOut'])
  })

  // The backend sends no assignment notification, so the bell never led a
  // student to /assignments; the menu does (#400).
  it('puts the student Assignments item between Help and Sign out (#400)', async () => {
    const menu = await openWithMouse('student')
    expect(itemNames(menu)).toEqual([...FIXED, 'accountMenu.assignments', 'actions.logOut'])
  })

  it('takes a student to /assignments from the Assignments item (#400)', async () => {
    const menu = await openWithMouse('student')
    const item = within(menu).getByRole('menuitem', { name: 'accountMenu.assignments' })
    expect(item).toHaveAttribute('href', '/assignments')
    expect(item).toHaveStyle({ height: '34px', borderRadius: '7px' })

    await userEvent.click(item)

    expect(pathname).toBe('/assignments')
    await waitFor(() => expect(screen.queryByRole('menu')).toBeNull())
  })

  it.each(['teacher', 'parent', 'admin', 'organization_admin', 'school_teacher', 'school_viewer'] as const)(
    'offers a %s no Assignments item (#400)',
    async (role) => {
      const menu = await openWithMouse(role)
      expect(within(menu).queryByRole('menuitem', { name: 'accountMenu.assignments' })).toBeNull()
      expect(menu.querySelector('a[href="/assignments"]')).toBeNull()
    },
  )

  it.each([
    ['student', '/me', null],
    ['teacher', '/teacher/profile', '/settings/password'],
    ['parent', '/parent/account-operations', '/settings/password'],
    ['admin', '/me', null],
    ['organization_admin', '/me', null],
    ['school_teacher', '/me', null],
    ['school_viewer', '/me', null],
  ] as const)('sends a %s to %s for the profile and %s for the password', async (role, profile, password) => {
    const menu = await openWithMouse(role)

    expect(within(menu).getByRole('menuitem', { name: profileLabel(role) })).toHaveAttribute('href', profile)
    const item = within(menu).queryByRole('menuitem', { name: 'actions.changePassword' })
    if (password === null) expect(item).toBeNull()
    else expect(item).toHaveAttribute('href', password)
    expect(within(menu).getByRole('menuitem', { name: 'accountMenu.help' })).toHaveAttribute('href', '/support')
  })

  // #18 left these disabled: administrators and the organisation roles had no
  // profile page. /me is theirs now (#46), so no item is ever a dead end.
  it.each(['admin', 'organization_admin'] as const)('gives a %s a profile item that can be chosen', async (role) => {
    const menu = await openWithMouse(role)
    const profile = within(menu).getByRole('menuitem', { name: 'navigation.profile' })

    expect(profile).toHaveAttribute('href', '/me')
    expect(profile).not.toHaveAttribute('aria-disabled')
  })

  it('names the person and their role at the top', async () => {
    const menu = await openWithMouse('teacher')
    expect(within(menu).getByText('Lina Meier')).toBeInTheDocument()
    expect(within(menu).getByText('roles.teacher')).toBeInTheDocument()
  })

  it('leads only to pages the router registers', () => {
    for (const area of ['student', 'teacher', 'parent', 'admin', 'organization'] as const) {
      const targets = accountMenuFor(area)
      const paths = [targets.profile, targets.password, targets.help, ...targets.extras.map((extra) => extra.to)]
      expect(paths.filter((path): path is string => path !== null).filter((path) => !isRegisteredPage(path))).toEqual([])
    }
  })

  it('holds each item at 34 high, radius 7, in a 260 menu (Components: Account menu)', async () => {
    const menu = await openWithMouse('teacher')

    expect(menu).toHaveStyle({ width: '260px' })
    for (const item of within(menu).getAllByRole('menuitem')) {
      expect(item).toHaveStyle({ height: '34px', borderRadius: '7px' })
    }
  })

  it('keeps the parent billing item out while billing is withdrawn (card 007)', async () => {
    expect(accountMenuFor('parent').extras).toEqual([])
    const menu = await openWithMouse('parent')
    expect(within(menu).queryByRole('menuitem', { name: 'accountMenu.billing' })).toBeNull()
  })

  it('puts the parent billing item between Help and Sign out once its route is back (#46)', async () => {
    registry.everything = true
    const menu = await openWithMouse('parent')

    expect(itemNames(menu)).toEqual([...PARENT_FIXED, 'accountMenu.billing', 'actions.logOut'])
    expect(within(menu).getByRole('menuitem', { name: 'accountMenu.billing' })).toHaveAttribute('href', '/billing')
  })

  it.each([
    ['teacher', WITH_PASSWORD],
    ['admin', FIXED],
  ] as const)('gives a %s no extra item even then', async (role, fixed) => {
    registry.everything = true
    const menu = await openWithMouse(role)
    expect(itemNames(menu)).toEqual([...fixed, 'actions.logOut'])
  })

  it('gives a student only Assignments even then', async () => {
    registry.everything = true
    const menu = await openWithMouse('student')
    expect(itemNames(menu)).toEqual([...FIXED, 'accountMenu.assignments', 'actions.logOut'])
  })

  it('signs out through the one shared sign-out', async () => {
    const menu = await openWithMouse('student')
    await userEvent.click(within(menu).getByRole('menuitem', { name: 'actions.logOut' }))
    expect(signOut).toHaveBeenCalledOnce()
  })

  it('switches the language from its submenu and records the choice', async () => {
    const menu = await openWithMouse('student')
    await userEvent.click(within(menu).getByRole('menuitem', { name: /language\.label/ }))
    const german = await screen.findByRole('menuitemradio', { name: 'language.german' })
    expect(screen.getByRole('menuitemradio', { name: 'language.english' })).toHaveAttribute('aria-checked', 'true')

    await userEvent.click(german)
    expect(i18n.changeLanguage).toHaveBeenCalledWith('de')
    expect(updateLocale).toHaveBeenCalledWith('de')
  })

  // On a phone the languages open over the menu, at its width; there is no
  // arrow key to close them with, and before #791 no way back but closing.
  it('on a phone, leads back from the languages to the menu, still open', async () => {
    useAuthStore.setState({
      user: { id: 'u-1', name: 'Lina Meier', email: 'lina@example.com', role: 'parent' } as CurrentUser,
      accessToken: 'token',
      isAuthenticated: true,
    })
    render(
      <QueryClientProvider client={new QueryClient()}>
        <MemoryRouter>
          <AccountMenu touch />
        </MemoryRouter>
      </QueryClientProvider>,
    )
    await userEvent.click(screen.getByRole('button', { name: 'accountMenu.open' }))
    const menu = screen.getByRole('menu', { name: 'accountMenu.open' })
    const languages = within(menu).getByRole('menuitem', { name: /language\.label/ })
    await userEvent.click(languages)
    await screen.findByRole('menuitemradio', { name: 'language.german' })

    await userEvent.click(screen.getByRole('menuitem', { name: 'actions.back' }))

    await waitFor(() => expect(screen.queryByRole('menuitemradio', { name: 'language.german' })).toBeNull())
    // Past Radix's 100 ms hover-open, which the click on Languages could arm:
    // the languages must not come back over the menu on their own.
    await act(() => new Promise((resolve) => setTimeout(resolve, 150)))
    expect(screen.queryByRole('menuitemradio', { name: 'language.german' })).toBeNull()
    expect(screen.getByRole('menu', { name: 'accountMenu.open' })).toBeInTheDocument()
    expect(languages).toHaveFocus()
    expect(i18n.changeLanguage).not.toHaveBeenCalled()
  })

  it('has no back item beside the menu at desktop widths, where the languages open beside it', async () => {
    const menu = await openWithMouse('parent')
    await userEvent.click(within(menu).getByRole('menuitem', { name: /language\.label/ }))
    await screen.findByRole('menuitemradio', { name: 'language.german' })

    expect(screen.queryByRole('menuitem', { name: 'actions.back' })).toBeNull()
  })
})

// A link that leads into another role's area would only end on the guard's
// refusal. Each target, the menu's and the bar's alike, must be a page whose
// manifest access admits the very role it is offered to.
const ALL_ROLES: UserRole[] = [
  'student',
  'parent',
  'teacher',
  'admin',
  'organization_admin',
  'school_teacher',
  'school_viewer',
]

// A `#section` never reaches the router; the page is what must admit the role.
function routeFor(path: string) {
  const pathname = path.split('#')[0]
  return pageRoutes.find((route) => route.path !== '*' && matchPath({ path: route.path, end: true }, pathname))
}

describe('every link the shell offers a role admits that role', () => {
  it.each(ALL_ROLES)('holds for a %s', (role) => {
    const menu = accountMenuFor(navAreaForRole(role), () => true)
    const navigation = shellNavigationFor(role)
    const targets = [
      menu.profile,
      menu.password,
      menu.help,
      ...menu.extras.map((extra) => extra.to).filter(isRegisteredPage),
      ...(navigation.kind === 'none' ? [] : navigation.items.map((item) => item.path)),
    ].filter((path): path is string => path !== null)

    const refused = targets.filter((path) => {
      const route = routeFor(path)
      return !route || !isAdmitted(route.access, { role }, true)
    })
    expect(refused).toEqual([])
    expect(targets.length).toBeGreaterThanOrEqual(2)
  })
})

describe('the account menu from the keyboard', () => {
  it('opens on Enter, moves with the arrows, and closes on Escape back to the avatar', async () => {
    const user = userEvent.setup()
    const trigger = renderMenu('teacher')

    await user.tab()
    await user.tab()
    expect(trigger).toHaveFocus()
    await user.keyboard('{Enter}')
    const menu = await screen.findByRole('menu', { name: 'accountMenu.open' })
    await waitFor(() => expect(within(menu).getByRole('menuitem', { name: 'navigation.profile' })).toHaveFocus())

    await user.keyboard('{ArrowDown}')
    expect(within(menu).getByRole('menuitem', { name: /language\.label/ })).toHaveFocus()
    await user.keyboard('{ArrowUp}')
    expect(within(menu).getByRole('menuitem', { name: 'navigation.profile' })).toHaveFocus()

    await user.keyboard('{Escape}')
    await waitFor(() => expect(screen.queryByRole('menu')).toBeNull())
    expect(trigger).toHaveFocus()
  })

  it('signs out from the keyboard', async () => {
    const user = userEvent.setup()
    const trigger = renderMenu('parent')
    trigger.focus()

    await user.keyboard('{Enter}')
    await screen.findByRole('menu')
    await user.keyboard('{End}{Enter}')
    expect(signOut).toHaveBeenCalledOnce()
  })
})

describe('no other account from the menu (#320)', () => {
  it('offers neither switching nor adding an account, whatever an old browser saved', async () => {
    localStorage.setItem(
      'stoa_dev_sessions',
      JSON.stringify([{ email: 'other@example.com', role: 'parent', name: 'Other One', accessToken: 'b', savedAt: '' }]),
    )

    const menu = await openWithMouse('student')

    expect(within(menu).queryByText('accountMenu.switchAccount')).toBeNull()
    expect(within(menu).queryByText('accountMenu.addAccount')).toBeNull()
    expect(screen.queryByText('Other One')).toBeNull()
    expect(menu.querySelector('[data-account-switch]')).toBeNull()
  })
})
