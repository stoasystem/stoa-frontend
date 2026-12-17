/*
 * How a root zone looks in the learning network (#832, ADR 0008 decision 4).
 *
 *   gap       a root zone left out of the fold: its usual star glyph inside a
 *             broken ring -- a ring with gaps in it -- so it reads as a gap by
 *             its shape, not by colour alone (ADR 0008 decisions 7 and 9);
 *   presumed  a folded root zone, shown when the student opens the fold: a
 *             small hollow diamond, no star and no ring. Not the hollow circle
 *             of a star ready to learn, and never gold: gold is only for lit.
 *
 * Gold stays for what is lit: a root zone whose stars are all lit keeps the
 * lit star glyph when its fold is open.
 */
import type { GapEvidence, RootStarStanding } from '@/features/learningNetwork/rootFold'

/** How a whole root zone stands: a gap if one of its stars is, lit if all are, else presumed. */
export type ZoneRootStanding = { standing: 'gap'; evidence: GapEvidence[] } | { standing: 'presumed' } | { standing: 'lit' }

const EVIDENCE_ORDER: readonly GapEvidence[] = ['wrong_answer', 'star_quiz_lost', 'unlit_prerequisite']

export function zoneRootStanding(
  unitIds: readonly string[],
  rootStars: ReadonlyMap<string, RootStarStanding>,
): ZoneRootStanding | null {
  const standings = unitIds.map((id) => rootStars.get(id)).filter((s): s is RootStarStanding => s !== undefined)
  if (standings.length === 0) return null
  const evidence = new Set<GapEvidence>()
  for (const star of standings) if (star.standing === 'gap') star.evidence.forEach((kind) => evidence.add(kind))
  if (evidence.size > 0) return { standing: 'gap', evidence: EVIDENCE_ORDER.filter((kind) => evidence.has(kind)) }
  return standings.every((star) => star.standing === 'lit') ? { standing: 'lit' } : { standing: 'presumed' }
}

/** The broken ring drawn around a gap zone's glyph, centred on (x, y). */
export function GapRing({ x, y, radius }: { x: number; y: number; radius: number }) {
  // Four arcs with four gaps between them, the gaps on the diagonals.
  const circumference = 2 * Math.PI * radius
  const arc = circumference / 4
  return (
    <circle
      data-root-glyph="gap"
      cx={x}
      cy={y}
      r={radius}
      fill="none"
      stroke="var(--accent-on-sky)"
      strokeWidth={2}
      strokeLinecap="round"
      strokeDasharray={`${(arc * 0.6).toFixed(2)} ${(arc * 0.4).toFixed(2)}`}
      strokeDashoffset={(arc * 0.3).toFixed(2)}
    />
  )
}

/** A presumed root zone: a small hollow diamond, centred on (x, y). */
export function PresumedGlyph({ x, y, size }: { x: number; y: number; size: number }) {
  const r = size * 0.32
  return (
    <polygon
      data-root-glyph="presumed"
      points={`${x},${y - r} ${x + r},${y} ${x},${y + r} ${x - r},${y}`}
      fill="var(--starmap-star-fill)"
      stroke="var(--on-sky-text-body)"
      strokeWidth={1.25}
      opacity={0.7}
    />
  )
}
