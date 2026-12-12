/**
 * An invitation link that lost its token says so in plain words (#791).
 *
 * The line read "This invitation link is missing a token" -- a word from the
 * code, not one an invited parent or teacher knows -- in every language (the
 * French "jeton" too). It now says the link is incomplete and to open it again
 * from the email.
 */
import { describe, expect, it } from 'vitest'

const LANGUAGES = ['de', 'en', 'fr', 'it'] as const

describe('the line for an invitation link without its token', () => {
  it.each(LANGUAGES)('names no token in %s, on either activation page', async (lng) => {
    const auth = (await import(`@/i18n/locales/${lng}/auth.json`)).default
    const admin = (await import(`@/i18n/locales/${lng}/admin.json`)).default
    for (const line of [auth.activate.missingToken, admin.activation.missingToken]) {
      expect(typeof line === 'string' && line.length > 0).toBe(true)
      expect(line).not.toMatch(/token|jeton/i)
    }
  })
})
