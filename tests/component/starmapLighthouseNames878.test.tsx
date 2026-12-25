/*
 * One name for each place on the subject's map (stoa-frontend#878): what stands under the planet is what
 * Murmi's lighthouse card, "My lighthouses", a screen reader and the picked card say. Every constellation
 * and horizon chapter that can be a lighthouse, in the four languages.
 */
import { cleanup, fireEvent, render, waitFor } from '@testing-library/react'
import { I18nextProvider } from 'react-i18next'
import { afterAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { fakeLighthouseServer } from '@/dev/demo/lighthouseChat'
import { DEMO_HORIZON_CHAPTERS, withDemoYears } from '@/dev/demo/mapYears'
import { demoKnowledgeMap } from '@/dev/preview/lighting'
import { ConstellationTree } from '@/features/starmap/components/ConstellationTree'
import { regionsOf } from '@/features/starmap/constellation/regions'
import { MapExtrasValue } from '@/features/starmap/fold/mapExtras'
import { GUIDE_SEEN_KEY } from '@/features/starmap/lighthouse/LighthousePanel'
import { LighthouseServerProvider } from '@/features/starmap/lighthouse/lighthouseServer'
import { projectStarMap } from '@/features/starmap/readModelSource'
import i18n from '@/i18n'
import { onEveryRoute, showRoute } from './starmapTreeRoutes'

const SUBJECTS = ['math', 'physics', 'german', 'english'] as const
const LANGUAGES = ['de', 'en', 'fr', 'it'] as const
type Language = (typeof LANGUAGES)[number]

beforeEach(() => window.localStorage.setItem(GUIDE_SEEN_KEY, '1'))
afterAll(async () => {
  await i18n.changeLanguage('en')
})

/** The subject's map without school years, so nothing is folded away, with Murmi's panel open. */
function draw(subjectId: string, language: Language, lighthouses: string[] = []) {
  const server = fakeLighthouseServer(lighthouses)
  const map = projectStarMap(withDemoYears(demoKnowledgeMap(1000), null), { subjectId, language })
  const { container } = render(
    <I18nextProvider i18n={i18n}>
      <MapExtrasValue value={{ studentYear: null, lighthouses, horizonChapters: DEMO_HORIZON_CHAPTERS, provided: true }}>
        <LighthouseServerProvider value={server}>
          <ConstellationTree map={map} subjectId={subjectId} subjectName={subjectId} wide width={1440} top={0} bottom={582} reducedMotion onOpen={vi.fn()} />
        </LighthouseServerProvider>
      </MapExtrasValue>
    </I18nextProvider>,
  )
  fireEvent.click(container.querySelector('[data-lighthouse-toggle]')!)
  return { container, server }
}

/** The name under each planet, by id. */
const planetNames = (container: HTMLElement) =>
  new Map(onEveryRoute((route) => [...container.querySelectorAll('[data-tree-name]')].map((node) => [node.getAttribute('data-tree-name')!, { name: node.textContent!, route }] as const), container).flat())

describe('a lighthouse has the name of its planet (#878)', () => {
  describe.each(SUBJECTS)('%s', (subjectId) => {
    it.each(LANGUAGES)('in %s, every one', async (language) => {
      await i18n.changeLanguage(language)
      const { container, server } = draw(subjectId, language)
      const planets = planetNames(container)
      const names = new Map([...planets].map(([id, { name }]) => [id, name]))
      const ids = [...names.keys()]
      const horizons = DEMO_HORIZON_CHAPTERS.filter((chapter) => chapter.subjectId === subjectId).map((chapter) => chapter.chapterId)
      expect([...ids].sort()).toEqual([...regionsOf(subjectId).map((region) => region.regionId), ...horizons].sort())
      expect(new Set(names.values()).size).toBe(ids.length)
      const pairs = ids.flatMap((id, i) => (i % 2 === 0 ? [ids.slice(i, i + 2)] : []))

      // Murmi's cards. The name the server sends along is never what is shown.
      const line = container.querySelector<HTMLInputElement>('#starmap-lighthouse-input')!
      for (const pair of pairs) {
        server.answer = () => ({ reply: 'ok', recommendations: pair.map((id) => ({ kind: 'zone', id, subjectId, name: 'SERVER NAME', why: '' })), source: 'model' })
        fireEvent.change(line, { target: { value: 'hi' } })
        fireEvent.submit(line.form!)
        await waitFor(() => expect(container.querySelector(`[data-lighthouse-card="${pair[pair.length - 1]}"]`)).not.toBeNull())
        for (const id of pair) {
          const card = container.querySelector(`[data-lighthouse-card="${id}"]`)!
          expect(card.querySelector('span')!.textContent).toBe(names.get(id))
          expect(card.querySelector('button')).toHaveAccessibleName(i18n.t('starmap:lighthouse.setLabel', { name: names.get(id) }))
        }
      }
      expect(container).not.toHaveTextContent('SERVER NAME')

      // The planet for a screen reader, and the card of the one picked.
      for (const id of ids) {
        showRoute(planets.get(id)!.route, container)
        const node = container.querySelector(`[data-tree-node="${id}"]`)!
        expect(node.getAttribute('aria-label')).toContain(names.get(id))
        fireEvent.click(node)
        const open = container.querySelector(`[data-tree-open="${id}"]`)
        if (!horizons.includes(id)) expect(open!.querySelector('span')!.textContent).toBe(names.get(id))
        for (const link of container.querySelectorAll('[data-tree-needs], [data-tree-leads], [data-tree-needs-elsewhere], [data-tree-leads-elsewhere]')) {
          const to = ['needs', 'leads', 'needs-elsewhere', 'leads-elsewhere'].map((key) => link.getAttribute(`data-tree-${key}`)).find(Boolean)!
          if (names.has(to)) expect(link).toHaveTextContent(names.get(to)!)
        }
      }
      cleanup()

      // Set: "My lighthouses", Murmi's first line and the mark on the planet.
      for (const pair of pairs) {
        const { container: set } = draw(subjectId, language, pair)
        const tags = [...set.querySelectorAll('[data-lighthouse-current] li')]
        expect(tags.map((tag) => tag.querySelector('span')!.textContent)).toEqual(pair.map((id) => names.get(id)))
        expect(set.querySelector('[data-chat="murmi"]')!.textContent).toBe(
          i18n.t('starmap:lighthouse.openerHas', { names: pair.map((id) => names.get(id)).join(', '), interpolation: { escapeValue: false } }),
        )
        for (const [i, id] of pair.entries()) {
          expect(tags[i].querySelector('button')).toHaveAccessibleName(i18n.t('starmap:lighthouse.removeLabel', { name: names.get(id) }))
          showRoute(planets.get(id)!.route, set)
          expect(set.querySelector(`[data-tree-node="${id}"]`)!.getAttribute('aria-label')).toContain(i18n.t('starmap:tree.lighthouse', { name: names.get(id) }))
        }
        cleanup()
      }
    }, 60_000)
  })

  it.each([
    ['en', 'Sine & cosine'],
    ['de', 'Sinus & Kosinus'],
    ['fr', 'Sinus & cosinus'],
    ['it', 'Seno & coseno'],
  ] as const)('the one of the report, in %s: %s', async (language, name) => {
    await i18n.changeLanguage(language)
    const { container } = draw('math', language, ['math-trig-functions'])
    expect(planetNames(container).get('math-trig-functions')!.name).toBe(name)
    expect(container.querySelector('[data-lighthouse-current] li span')!.textContent).toBe(name)
  })
})
