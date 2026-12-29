/**
 * The getting-started page's student card (`/onboarding`) tells the map as
 * the new onboarding draws it: the home is the galaxy, a planet is a subject,
 * a constellation is a chapter, a star is one thing to learn. It never names
 * the old words: star clusters, learning routes, sky regions.
 */
import { describe, expect, it } from 'vitest'
import de from '@/i18n/locales/de/support.json'
import en from '@/i18n/locales/en/support.json'
import fr from '@/i18n/locales/fr/support.json'
import it_ from '@/i18n/locales/it/support.json'

const LOCALES = { de, en, fr, it: it_ } as const

/** Per language: the words the card must use (galaxy, planet, constellation, star) and the old ones it must not. */
const WORDS = {
  en: { must: [/galaxy/i, /planet/i, /constellation/i, /star/i], never: /cluster|learning route|sky region|\broute\b/i },
  de: { must: [/Galaxie/, /Planet/, /Sternbild/, /Stern/], never: /Sternhaufen|Lernweg|Lernroute|Himmelsbereich|Route/i },
  fr: { must: [/galaxie/i, /planète/i, /constellation/i, /étoile/i], never: /amas|parcours|région du ciel|itinéraire/i },
  it: { must: [/galassia/i, /pianeta/i, /costellazion/i, /stell/i], never: /ammasso|percorso|regione del cielo/i },
} as const

describe('the getting-started student card', () => {
  it.each(Object.keys(LOCALES) as (keyof typeof LOCALES)[])('%s: galaxy, planet, constellation and star, and none of the old words', (lang) => {
    const card = LOCALES[lang].onboarding.roles.student
    const text = card.steps.map((step) => `${step.title} ${step.description}`).join(' ')
    for (const word of WORDS[lang].must) expect(text, String(word)).toMatch(word)
    expect(`${card.title} ${card.audience} ${text}`).not.toMatch(WORDS[lang].never)
    expect(card.steps).toHaveLength(4)
  })
})
