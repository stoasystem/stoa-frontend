/** French and Italian counts read right when only one thing is done. */
import { describe, expect, it } from 'vitest'
import i18n from '@/i18n'

describe('a count of one, in French and Italian', () => {
  it.each([
    ['fr', 'chapter:chapter.lessons', 'Leçons terminées : 1 sur 4'],
    ['it', 'chapter:chapter.lessons', 'Lezioni completate: 1 su 4'],
    ['fr', 'starmap:star.lessons', 'Leçons faites : 1 sur 4'],
    ['it', 'starmap:star.lessons', 'Lezioni svolte: 1 su 4'],
  ])('%s %s keeps the noun off the number', async (lng, key, text) => {
    await i18n.changeLanguage(lng)
    expect(i18n.t(key, { done: 1, total: 4 })).toBe(text)
    await i18n.changeLanguage('en')
  })

  it.each([
    [0, '0 non lue'],
    [1, '1 non lue'],
    [3, '3 non lues'],
  ])('French counts %i unread as "%s"', async (count, text) => {
    await i18n.changeLanguage('fr')
    expect(i18n.t('common:notifications.unread', { count })).toBe(text)
    expect(i18n.t('common:notifications.openLabelUnread', { count })).toBe(`Notifications, ${text}`)
    await i18n.changeLanguage('en')
  })
})
