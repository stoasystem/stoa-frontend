/**
 * The legacy colour names (src/styles/legacy-bridge.css) are on their way out
 * (#991): "Nothing new may use these names", and each page that is touched
 * drops them. This holds the list of files still reading them; it may only
 * shrink. The frozen billing pages keep theirs until billing is restyled.
 */
import { readdirSync, readFileSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'

const BRIDGE = 'src/styles/legacy-bridge.css'

const STILL_READING = [
  'src/components/billing/PlanCard.tsx',
  'src/components/dashboard/StudentPlanAccessSection.tsx',
  'src/components/notifications/NotificationCenter.tsx',
  'src/components/parent/ParentSubscriptionOperationsCard.tsx',
  'src/components/parent/accountOperationsView.ts',
  'src/components/ui/badge.tsx',
  'src/index.css',
  'src/pages/admin/AdminSubscriptionRequestsPage.tsx',
  'src/pages/auth/ActivateAccountPage.tsx',
  'src/pages/auth/TeacherActivatePage.tsx',
  'src/pages/billing/BillingPage.tsx',
  'src/pages/billing/PaymentSettingsPage.tsx',
  'src/styles/platform-theme.css',
  'src/styles/stoa-theme.css',
]

/** The names the bridge defines, but the font family aliases, which are not colours. */
function legacyNames(): string[] {
  const css = readFileSync(BRIDGE, 'utf8')
  return [...css.matchAll(/^\s*(--[\w-]+)\s*:/gm)].map((match) => match[1]).filter((name) => !name.startsWith('--font-'))
}

function files(dir: string): string[] {
  return readdirSync(dir).flatMap((entry) => {
    const path = join(dir, entry)
    return statSync(path).isDirectory() ? files(path) : /\.(tsx?|css)$/.test(path) ? [path.split('\\').join('/')] : []
  })
}

describe('the legacy colour names', () => {
  const names = legacyNames()
  const reads = new RegExp(`var\\((${names.map((name) => name.replace(/[-]/g, '\\-')).join('|')})\\)`)
  const readers = files('src')
    .filter((file) => file !== BRIDGE)
    .filter((file) => reads.test(readFileSync(file, 'utf8')))
    .sort()

  it('are read by no file beyond the ones left', () => {
    expect(readers.filter((file) => !STILL_READING.includes(file))).toEqual([])
  })

  it('keep the list short: a file that stopped reading them leaves it', () => {
    expect(STILL_READING.filter((file) => !readers.includes(file))).toEqual([])
  })
})
