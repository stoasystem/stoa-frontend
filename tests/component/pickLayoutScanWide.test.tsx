import { beforeAll, describe, it } from 'vitest'
import { scan } from './fixtures/pickLayoutRules'
import i18n from '@/i18n'

/*
 * Every planet of the four subjects picked, and some after another, as the page
 * asks for it: the rules of `fold/pickLayout.ts`, and none reads worse than with
 * nothing moved. Three files, for the time it takes.
 */
beforeAll(async () => {
  await i18n.changeLanguage('en')
})

describe.each([1280,1024])('where the planets go for a pick, %i wide', (width) => {
  it.each(['math', 'physics', 'german', 'english'])('%s', { timeout: 120_000 }, (subjectId) => scan(subjectId, width))
})
