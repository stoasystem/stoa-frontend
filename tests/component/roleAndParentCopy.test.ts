import { describe, expect, it } from 'vitest'
import deCommon from '@/i18n/locales/de/common.json'
import enCommon from '@/i18n/locales/en/common.json'
import frCommon from '@/i18n/locales/fr/common.json'
import itCommon from '@/i18n/locales/it/common.json'

const COMMON = { de: deCommon, en: enCommon, fr: frCommon, it: itCommon }

// The account menu, /me and the account chooser look a role up as
// `roles.<role>` (RoleBadge did too, until #315 deleted it), and the role is
// the backend's canonical one. The map was written with `teacher`, the backend
// says `teacher`, and so a signed-in teacher's own header read `roles.teacher`
// on every screen, in all four languages.
const CANONICAL_ROLES = ['student', 'parent', 'teacher', 'admin'] as const

describe('every role the backend can name has a phrase', () => {
  it.each(Object.entries(COMMON))('%s names all four', (_lang, bundle) => {
    const roles = (bundle as unknown as { roles: Record<string, string> }).roles

    const missing = CANONICAL_ROLES.filter((role) => typeof roles[role] !== 'string')

    expect(missing).toEqual([])
  })

  it('would notice a role added to the backend and not to the map', () => {
    // Negative control: the check above is a lookup, so it has to be able to fail.
    const roles = (enCommon as unknown as { roles: Record<string, string> }).roles

    expect(roles['a_role_nobody_translated']).toBeUndefined()
  })
})
