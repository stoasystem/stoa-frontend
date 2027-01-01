import { PlanetGlyph } from '@/features/solarSystem/PlanetGlyph'
import type { PlanetBody } from '@/features/solarSystem/planetArt'
import { cn } from '@/lib/utils'
import type { RouteErrorKind } from '@/pages/error/RouteErrorPage'

/*
 * The picture beside an error on the sky (#980): a small planetary system,
 * with an empty dashed place where a planet should be (not found), a planet
 * shut behind its ring (no access), or the system whole round a larger sun
 * (sign in first). The planets are the app's own. Nothing moves.
 */

type Placed = { body: PlanetBody; x: number; y: number; r: number; dim?: boolean }

/** Where the page the reader asked for would be. */
const SPOT = { x: 296, y: 104 }

const AROUND: Placed[] = [
  { body: 'earth', x: 127, y: 242, r: 19 },
  { body: 'jupiter', x: 104, y: 41, r: 28 },
  { body: 'mars', x: 352, y: 306, r: 18 },
]

export function OrbitScene({ kind, className }: { kind: RouteErrorKind; className?: string }) {
  const planets: Placed[] = [{ body: 'sun', x: 200, y: 200, r: kind === 'unauthorized' ? 54 : 46 }, ...AROUND]
  if (kind !== 'notFound') planets.push({ body: 'saturn', ...SPOT, r: 27, dim: kind === 'forbidden' })

  return (
    <div className={cn('relative aspect-square', className)} aria-hidden="true" data-orbit-scene={kind}>
      <svg viewBox="0 0 400 400" className="absolute inset-0 size-full" fill="none" focusable="false">
        {[84, 136, 186].map((radius) => (
          <circle key={radius} cx="200" cy="200" r={radius} style={{ stroke: 'var(--on-sky-text)' }} strokeOpacity={0.16} />
        ))}
        {kind === 'notFound' && (
          <circle cx={SPOT.x} cy={SPOT.y} r="30" style={{ fill: 'var(--sky)', stroke: 'var(--lit)' }} strokeWidth="2" strokeLinecap="round" strokeDasharray="5 8" />
        )}
        {kind === 'forbidden' && (
          <circle cx={SPOT.x} cy={SPOT.y} r="42" style={{ fill: 'var(--sky)', stroke: 'var(--lit)' }} strokeWidth="2" />
        )}
      </svg>
      {planets.map(({ body, x, y, r, dim }) => {
        // The glyph's box is 144 wide; 50 of it, planet and shadow, is drawn as `r`.
        const box = (r * 144) / 50 / 4
        return (
          <span
            key={body}
            className={cn('absolute', dim && 'opacity-45')}
            style={{ left: `${x / 4 - box / 2}%`, top: `${y / 4 - box / 2}%`, width: `${box}%` }}
          >
            <PlanetGlyph body={body} size="100%" className="block" />
          </span>
        )
      })}
    </div>
  )
}
