/**
 * The composer beside an exercise is narrow on a phone: at 375 px the French
 * placeholder "Pose une question sur cet exercice…" lost its second half
 * (#991). German and English fit at 24 and 25 characters; every language stays
 * about that long.
 */
import { describe, expect, it } from 'vitest'
import de from '@/i18n/locales/de/chat.json'
import en from '@/i18n/locales/en/chat.json'
import fr from '@/i18n/locales/fr/chat.json'
import it_ from '@/i18n/locales/it/chat.json'

const FITS = 26

describe('the placeholder of Ask beside an exercise', () => {
  it.each([
    ['de', de],
    ['en', en],
    ['fr', fr],
    ['it', it_],
  ])('fits a phone in %s', (_language, copy) => {
    const placeholder = (copy as { ask: { practice: { placeholder: string } } }).ask.practice.placeholder
    expect(placeholder.length).toBeLessThanOrEqual(FITS)
  })
})
