/**
 * The getting-started page's student card (`/onboarding`) tells the map as
 * the new onboarding draws it: the home is the galaxy, a subject has planets,
 * a planet has islands, an island's lessons light its star. It never names the
 * old words: constellations, star clusters, learning routes, sky regions.
 */
import { describe, expect, it } from 'vitest'
import de from '@/i18n/locales/de/support.json'
import en from '@/i18n/locales/en/support.json'
import fr from '@/i18n/locales/fr/support.json'
import it_ from '@/i18n/locales/it/support.json'

const LOCALES = { de, en, fr, it: it_ } as const

/** Per language: the words the card must use (galaxy, planet, island, star) and the old ones it must not. */
const WORDS = {
  en: { must: [/galaxy/i, /planet/i, /island/i, /star/i], never: /constellation|cluster|learning route|sky region|\broute\b/i },
  de: { must: [/Galaxie/, /Planet/, /Insel/, /Stern/], never: /Sternbild|Sternhaufen|Lernweg|Lernroute|Himmelsbereich|Route/i },
  fr: { must: [/galaxie/i, /planète/i, /île/i, /étoile/i], never: /constellation|amas|parcours|région du ciel|itinéraire/i },
  it: { must: [/galassia/i, /pianet/i, /isola/i, /stell/i], never: /costellazion|ammasso|percorso|regione del cielo/i },
} as const

describe('the getting-started student card', () => {
  it.each(Object.keys(LOCALES) as (keyof typeof LOCALES)[])('%s: galaxy, planet, island and star, and none of the old words', (lang) => {
    const card = LOCALES[lang].onboarding.roles.student
    const text = card.steps.map((step) => `${step.title} ${step.description}`).join(' ')
    for (const word of WORDS[lang].must) expect(text, String(word)).toMatch(word)
    expect(`${card.title} ${card.audience} ${text}`).not.toMatch(WORDS[lang].never)
    expect(card.steps).toHaveLength(4)
  })
})
