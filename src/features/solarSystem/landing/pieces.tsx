/* What stands on a landing's ground: the drawings of the planets' own maps and islands, by name. */
import { flushSync } from 'react-dom'
import { createRoot } from 'react-dom/client'
import type { ComponentType } from 'react'
import { PlanetGlyph } from '@/features/solarSystem/PlanetGlyph'
import type { PlanetBody } from '@/features/solarSystem/planetArt'
import type { PieceName } from '@/features/solarSystem/landing/lands'
import { Cactus, Pine, SnowPeak, Volcano } from '@/features/starmap/islands/scenery'
import { Icebergs } from '@/features/starmap/planetMap/planets/earth/back'
import { Fir, Hut, Palm, RoundTree, Windmill } from '@/features/starmap/planetMap/planets/earth/scenery'
import { BentTree, IceHills } from '@/features/starmap/planetMap/planets/jupiter/beside'
import { Crystals, Tornado } from '@/features/starmap/planetMap/planets/jupiter/scenery'
import { Pillars } from '@/features/starmap/planetMap/planets/mars/camp'
import { Olympus, Rover } from '@/features/starmap/planetMap/planets/mars/scenery'
import '@/features/starmap/planetMap/planets/colours.css'

const PIECES: Record<PieceName, ComponentType> = {
  SnowPeak, Volcano, Cactus, Pine, Windmill, RoundTree, Fir, Hut, Palm, Icebergs,
  Olympus, Pillars, Rover, IceHills, Crystals, BentTree, Tornado,
}

export type Drawings = { planet: SVGSVGElement; piece: (name: PieceName) => SVGGElement }

const drawn = new Map<PlanetBody, Drawings>()

/** The planet and these pieces as elements to copy, drawn once. */
export function drawingsOf(body: PlanetBody, names: Iterable<PieceName>): Drawings {
  const known = drawn.get(body)
  if (known) return known
  const host = document.createElement('div')
  const root = createRoot(host)
  flushSync(() =>
    root.render(
      <>
        <PlanetGlyph body={body} size="100%" />
        <svg>
          {[...new Set(names)].map((name) => {
            const Piece = PIECES[name]
            return <g key={name} data-piece={name}><Piece /></g>
          })}
        </svg>
      </>,
    ),
  )
  const planet = host.querySelector<SVGSVGElement>('svg[data-planet]')!
  const pieces = new Map([...host.querySelectorAll<SVGGElement>('[data-piece]')].map((piece) => [piece.dataset.piece, piece]))
  const made = { planet, piece: (name: PieceName) => pieces.get(name)!.cloneNode(true) as SVGGElement }
  drawn.set(body, made)
  return made
}
