/*
 * An island from inside (#859), for any number of lessons on any land of
 * any planet. Dev server only: /src/dev/island.html, everything by address so that
 * screenshots can be scripted (docs/agents/design-preview.md):
 *
 *   planet=saturn|earth|mars|jupiter
 *   land=<one of its kinds, planetMap/planets/kinds.ts>|moon
 *   lessons=<n>   done=<n>
 *   lang=en|de|fr|it
 *   says=1        Murmi's line on a first visit
 *   bare=1        without this page's own controls
 *
 * "Next lesson done" plays the way on to the next stone. The page with real
 * data and Ask is in the preview: /src/dev/preview.html?surface=chapter.
 * Offline like the other benches (`takePageOffline()`, #135). Not a product
 * screen, so its words are not translated.
 */
import { StrictMode, useMemo, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { takePageOffline } from '@/dev/preview/offline'

const params = new URLSearchParams(window.location.search)
const number = (name: string, fallback: number) => Number(params.get(name) ?? fallback)

const TITLES: Record<string, string[]> = {
  en: ['Make ten', 'Add past ten', 'Take away past ten', 'Number stories', 'Missing numbers'],
  de: ['Ergänzen bis zum nächsten Zehner', 'Zahlen mit Zehnerübergang schrittweise addieren', 'Rechenstrategien vergleichen', 'Subtrahieren', 'Wahrscheinlichkeitsverteilungen beurteilen'],
  fr: ['Compléter à la dizaine', 'Additionner en passant par la dizaine supérieure', 'Soustraire', 'Résoudre des problèmes de comparaison et d’ajout', 'Représenter une situation multiplicative'],
  it: ['Completare la decina', 'Addizionare superando la decina', 'Sottrarre', 'Risolvere problemi di confronto', 'Numeri mancanti'],
}

async function start() {
  await takePageOffline()
  const [, { default: i18n, i18nReady }] = await Promise.all([import('../index.css'), import('@/i18n')])
  await i18nReady
  const lang = params.get('lang') ?? 'en'
  await i18n.changeLanguage(lang)
  const [{ MemoryRouter }, { IslandScene }, { KINDS }] = await Promise.all([import('react-router-dom'), import('@/features/chapter/island/IslandScene'), import('@/features/starmap/planetMap/planets/kinds')])
  const planet = (['earth', 'mars', 'jupiter'] as const).find((one) => one === params.get('planet')) ?? 'saturn'
  const LANDS = [...KINDS[planet], 'moon']
  const titles = TITLES[lang] ?? TITLES.en
  const count = number('lessons', 3)
  const says = params.get('says') === '1'

  function Bench() {
    const [land, setLand] = useState(LANDS.find((one) => one === params.get('land')) ?? LANDS[0])
    const [done, setDone] = useState(number('done', 1))
    const stops = useMemo(
      () =>
        Array.from({ length: count }, (_, i) => {
          const extension = count > 3 && i === count - 1
          return {
            id: `${i}`,
            title: titles[i % titles.length],
            to: `/lesson/${i}`,
            about: '',
            extension,
            state: i < done ? ('done' as const) : i === done ? ('now' as const) : i === done + 2 ? ('review' as const) : ('next' as const),
          }
        }),
      [done],
    )
    const all = done >= count
    return (
      <div data-surface="sky" className="relative flex h-dvh flex-col bg-sky text-on-sky" style={{ '--page-bottom-inset': '68px' } as React.CSSProperties}>
        {params.get('bare') !== '1' && (
          <div className="flex gap-3 p-2 text-sm">
            <select className="text-black" value={land} onChange={(event) => setLand(event.target.value as typeof land)}>
              {LANDS.map((one) => <option key={one}>{one}</option>)}
            </select>
            <button type="button" onClick={() => setDone(all ? 0 : done + 1)}>{all ? 'From the beginning' : 'Next lesson done'}</button>
          </div>
        )}
        <div className="relative flex min-h-0 flex-1">
          <IslandScene
            id="bench"
            planet={planet}
            land={land}
            stops={stops}
            at={Math.min(done, count)}
            mood={all ? 'cheering' : 'calm'}
            goal={all ? { to: '/', label: 'Back to the map' } : null}
            says={says ? { line: 'Finish these stops and the star lights up.', done: () => {} } : null}
            header={
              <>
                <a className="isle-head__back" href="#back">‹ Numbers to 1000</a>
                <h1 className="isle-head__name t-display t-name">Plus &amp; minus to 20</h1>
                <span className="t-number">{done} / {count}</span>
              </>
            }
          />
        </div>
      </div>
    )
  }

  createRoot(document.getElementById('root')!).render(
    <StrictMode>
      <MemoryRouter>
        <Bench />
      </MemoryRouter>
    </StrictMode>,
  )
}

void start()
