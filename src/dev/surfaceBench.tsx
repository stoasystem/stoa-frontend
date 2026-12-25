/*
 * The planets' grounds (#859) on their own, before any page draws them. Dev
 * server only: /src/dev/surface.html, everything by address so that
 * screenshots can be scripted (docs/agents/design-preview.md):
 *
 *   region=<constellation>   which one; `overview=<subject>` shows all of a subject's as thumbnails
 *   lang=en|de|fr|it
 *   progress=fresh|start|middle|done
 *   size=1440x900            the canvas; under 768 px wide it is the phone's
 *   select=<n>               the n-th place picked, from 1; 0 for none
 *   bare=1                   without this page's own controls
 *   card=0                   without the stand-ins for header, card and ask bar
 *   landing=1                comes down to the planet first; "Land again" plays it once more
 *   at=<ms>                  with landing: stopped at that moment
 *
 * Offline like the other benches (`takePageOffline()`, #135). Not a product
 * screen, so its words are not translated.
 */
import { StrictMode, useEffect, useRef, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { takePageOffline } from '@/dev/preview/offline'
import type { ProgressExample } from '@/dev/surfaceData'
import type { SupportedLanguage } from '@/i18n/languages'

const params = new URLSearchParams(window.location.search)
const lang = (params.get('lang') ?? 'en') as SupportedLanguage
const example = (params.get('progress') ?? 'start') as ProgressExample
const [width, height] = (params.get('size') ?? '1440x900').split('x').map(Number)
const overview = params.get('overview')

const landing = params.get('landing') === '1'
const at = params.get('at')

const SIZES = ['1440x900', '1280x800', '1024x768', '390x844', '360x640']
const SUBJECTS = ['math', 'english', 'german', 'physics']

function go(changes: Record<string, string | null>) {
  const next = new URLSearchParams(params)
  for (const [key, value] of Object.entries(changes)) {
    if (value === null) next.delete(key)
    else next.set(key, value)
  }
  window.location.search = next.toString()
}

async function start() {
  await takePageOffline()
  const [, { default: i18n, i18nReady }] = await Promise.all([import('../index.css'), import('@/i18n')])
  await i18nReady
  await i18n.changeLanguage(lang)
  const { PlanetSurface } = await import('@/features/starmap/surface/PlanetSurface')
  const { canvasOf, CONSTELLATIONS_859, constellationName, placesOf, PROGRESS_EXAMPLES, progressOf } = await import('@/dev/surfaceData')
  const region = CONSTELLATIONS_859.find(({ id }) => id === (params.get('region') ?? 'math-linear-equations')) ?? CONSTELLATIONS_859[0]
  type Shown = (typeof CONSTELLATIONS_859)[number]

  function Choice({ name, value, options, onChange }: { name: string; value: string; options: readonly string[]; onChange: (value: string) => void }) {
    return (
      <label className="flex items-center gap-1.5">
        {name}
        <select className="rounded border px-1 py-0.5" value={value} onChange={(event) => onChange(event.target.value)}>
          {options.map((option) => (
            <option key={option}>{option}</option>
          ))}
        </select>
      </label>
    )
  }

  function Controls({ onLand }: { onLand: () => void }) {
    return (
      <div className="flex flex-wrap gap-4 p-3 text-sm">
        {overview ? (
          <Choice name="Subject" value={overview} options={SUBJECTS} onChange={(value) => go({ overview: value })} />
        ) : (
          <Choice name="Constellation" value={region.id} options={CONSTELLATIONS_859.map(({ id }) => id)} onChange={(value) => go({ region: value, select: null })} />
        )}
        <Choice name="Language" value={lang} options={['en', 'de', 'fr', 'it']} onChange={(value) => go({ lang: value })} />
        <Choice name="Progress" value={example} options={Object.keys(PROGRESS_EXAMPLES)} onChange={(value) => go({ progress: value })} />
        <Choice name="Canvas" value={`${width}x${height}`} options={SIZES} onChange={(value) => go({ size: value })} />
        <button type="button" className="underline" onClick={() => go({ overview: overview ? null : region.subjectId })}>
          {overview ? 'One constellation' : 'All of this subject'}
        </button>
        {overview ? null : (
          <button type="button" className="underline" onClick={onLand}>
            {landing && at === null ? 'Land again' : 'Land'}
          </button>
        )}
      </div>
    )
  }

  /** Stand-ins that take the room the real header, card and ask bar will. */
  function Header({ name, learned, total }: { name: string; learned: number; total: number }) {
    const phone = width < 768
    return (
      <div className="absolute" style={{ left: phone ? 16 : 30, top: phone ? 70 : 76 }}>
        <p className="text-sm font-bold">‹ Galaxy</p>
        <p style={{ font: `600 ${phone ? 25 : 32}px/1.3 Fraunces, serif` }}>{name}</p>
        {phone ? null : (
          <p className="text-sm">
            {learned} / {total}
          </p>
        )}
      </div>
    )
  }

  function Slab({ style, children }: { style: React.CSSProperties; children: string }) {
    return (
      <div className="absolute flex items-center rounded-2xl border border-white/15 px-5 text-sm font-bold" data-surface="sky" style={{ background: 'var(--sky-card)', color: 'var(--on-sky-text)', ...style }}>
        {children}
      </div>
    )
  }

  function Ground({ shown, still = false }: { shown: Shown; still?: boolean }) {
    const places = placesOf(shown, lang)
    const { progress, currentId } = progressOf(places, example)
    const asked = params.get('select')
    const [selected, setSelected] = useState(asked === null ? currentId : (places[Number(asked) - 1]?.id ?? null))
    const name = constellationName(shown.id, lang)
    const furnished = params.get('card') !== '0' && !still
    const phone = width < 768
    const lands = landing && !still
    const [landed, setLanded] = useState(!lands)
    const box = useRef<HTMLDivElement>(null)
    // Every beat of the landing is an animation of the browser's own, on one clock: all of them stopped at one moment are that frame.
    useEffect(() => {
      if (!lands || at === null) return
      for (const animation of box.current?.getAnimations({ subtree: true }) ?? []) {
        if (animation.id !== 'landing') continue
        animation.pause()
        animation.currentTime = Number(at)
      }
    }, [lands])
    return (
      <div ref={box} className="relative" data-landed={landed || undefined} style={{ width, height }}>
        <PlanetSurface
          {...canvasOf(width, height)}
          subjectId={shown.subjectId}
          name={name}
          places={places}
          progress={progress}
          selectedId={still ? null : selected}
          currentId={currentId}
          onSelect={setSelected}
          landing={lands}
          onLanded={() => setLanded(true)}
        >
          <Header name={name} learned={places.filter(({ id }) => progress[id].state === 'lit').length} total={places.length} />
        </PlanetSurface>
        {furnished && landed && selected ? (
          <Slab style={phone ? { left: 12, right: 12, bottom: 72, height: 88 } : { right: 24, top: 236, width: 340, height: 320 }}>{places.find(({ id }) => id === selected)?.name ?? ''}</Slab>
        ) : null}
        {furnished ? <Slab style={phone ? { left: 12, right: 12, bottom: 12, height: 48 } : { left: '27.8%', right: '27.8%', bottom: 20, height: 48 }}>Ask</Slab> : null}
      </div>
    )
  }

  function Overview({ subject }: { subject: string }) {
    const scale = width < 768 ? 0.5 : 0.3
    return (
      <div className="flex flex-wrap gap-4 p-4">
        {CONSTELLATIONS_859.filter(({ subjectId }) => subjectId === subject).map((shown) => (
          <figure key={shown.id} style={{ width: width * scale }}>
            <a href={`?region=${shown.id}&lang=${lang}&progress=${example}&size=${width}x${height}`} style={{ display: 'block', height: height * scale, overflow: 'hidden' }}>
              <div inert style={{ transform: `scale(${scale})`, transformOrigin: '0 0', width }}>
                <Ground shown={shown} still />
              </div>
            </a>
            <figcaption className="pt-1 text-xs">
              {shown.id} · {shown.units.length}
            </figcaption>
          </figure>
        ))}
      </div>
    )
  }

  function Bench() {
    const [turn, setTurn] = useState(0)
    // From a still picture the address changes, so that it can be passed on; after that it only plays again.
    const land = () => (landing && at === null ? setTurn(turn + 1) : go({ landing: '1', at: null }))
    return (
      <>
        {params.get('bare') === '1' ? null : <Controls onLand={land} />}
        {overview ? <Overview subject={overview} /> : <Ground key={turn} shown={region} />}
      </>
    )
  }

  createRoot(document.getElementById('root')!).render(
    <StrictMode>
      <Bench />
    </StrictMode>,
  )
}

void start()
