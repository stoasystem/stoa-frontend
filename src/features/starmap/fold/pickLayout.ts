/*
 * Where the planets of the tree stand while one is picked, and the lines of its
 * routes there (the user, 2026-12-30: they may go as far as it takes, what
 * matters is that the drawing is clear).
 *
 *   - The picked one stays where it is. Every other goes along its own orbit as
 *     far as a clear drawing needs: those on its routes for their own lines, the
 *     faded ones only to open a way. Who is on which orbit, in what order, and
 *     what is lower than what: as `orbitLayout.ts` has it.
 *   - Nothing moves for a drawing that reads no better (`pickReading.ts`), room
 *     for the whole card beside it counted in.
 *
 * Pure, and slow: `pickLayout.worker.ts` runs it bit by bit, and
 * `components/usePickLayout.ts` asks for it ahead.
 */
import { hasClearPlace, type CardRoom } from '@/features/starmap/fold/cardPlace'
import { flightPaths, stepKey } from '@/features/starmap/fold/flightPaths'
import { boxOfNode, type OrbitLayout, type OrbitNode, type OrbitStage, type Point } from '@/features/starmap/fold/orbitLayout'
import { badness, pointsOfLine, readingOf } from '@/features/starmap/fold/pickReading'
import { search } from '@/features/starmap/fold/pickSearch'
import type { RouteStep } from '@/features/starmap/lighthouse/treeRoute'

/** The lines to be drawn while it is picked. */
export type PickDrawing = {
  /** The ways in to it, and out to what it leads to. */
  routes: readonly RouteStep[]
  /** What stays drawn behind them, faded: a lighthouse's route, the way to the next one. */
  faint: readonly RouteStep[]
}

export type PickJob = {
  nodes: readonly OrbitNode[]
  sky: OrbitLayout
  stage: OrbitStage
  picked: string
  drawing: PickDrawing
  /** Where everyone stands now, when it stands elsewhere than at rest because of another pick; it stays there. */
  now: ReadonlyMap<string, Point> | null
  /** A phone's planets have less far to go. */
  wide: boolean
  /** The card that stands beside it, and where it may; null on a phone, where it is under the tree. */
  card: CardRoom | null
}

export type PickLayout = {
  at: ReadonlyMap<string, Point>
  /** Every line there, by its step. Null when nothing moves: they are the ones it has. */
  lines: ReadonlyMap<string, string> | null
}

export const PICK = {
  /** How much better it must read for anything to move, and how well it reads already when nothing is looked for. */
  worth: 0.1,
  well: 0.2,
  /** From how many seeds it is looked for, and how well one reads that is good enough to stop at. */
  tries: 6,
  good: 0.8,
  /** What the faded lines count for. */
  faint: 0.4,
  /** A line for which no clear way was found; a card that has to be made lower. */
  unclear: 1.5,
  lowCard: 1.5,
} as const

/** Every line of the drawing: those found with the places, and round them the ones that start at the ground or at Foundations, or found no clear way. */
export function allLines({ nodes, stage, drawing }: PickJob, at: ReadonlyMap<string, Point>, found: ReadonlyMap<string, string>): Map<string, string> {
  const flights = flightPaths(nodes, at, stage)
  const lines = new Map(found)
  for (const steps of [drawing.routes, drawing.faint]) {
    const missing = steps.filter((step) => !lines.has(stepKey(step)))
    for (const [key, d] of flights(missing, new Map(lines))) lines.set(key, d)
  }
  return lines
}

/** Whether the whole card has a place off the planets on the routes and the lines straight in and out. */
function cardFits({ nodes, picked, drawing, card }: PickJob, at: ReadonlyMap<string, Point>, lines: ReadonlyMap<string, string>): boolean {
  if (!card) return true
  const onRoutes = new Set([picked, ...drawing.routes.flatMap(({ from, to }) => [from, to])])
  const direct = drawing.routes.filter(({ from, to }) => from === picked || to === picked)
  return hasClearPlace(
    card,
    nodes.filter(({ id }) => onRoutes.has(id)).map((node) => boxOfNode(node, at.get(node.id)!)),
    direct.map((step) => pointsOfLine(lines.get(stepKey(step)) ?? '')),
  )
}

/** Works it out bit by bit; what it yields is the best so far, null until there is one. */
export function* pickLayoutSteps(job: PickJob): Generator<PickLayout | null, PickLayout> {
  const { nodes, sky, picked, drawing, now } = job
  const readsAt = (at: ReadonlyMap<string, Point>, lines: ReadonlyMap<string, string>) => badness(readingOf(drawing.routes, lines, picked, nodes, at))
  /** What its drawing costs besides: the faded lines, and the room for the card. */
  const besides = (at: ReadonlyMap<string, Point>, lines: ReadonlyMap<string, string>) =>
    PICK.faint * badness(readingOf(drawing.faint, lines, picked, nodes, at)) +
    (cardFits(job, at, lines) ? 0 : PICK.lowCard)
  const stands: PickLayout = { at: now ?? sky.at, lines: null }
  const standing = allLines(job, stands.at, new Map())
  const reads = readsAt(stands.at, standing)
  const before = reads + besides(stands.at, standing)
  if (before < PICK.well) return stands
  let best = stands
  let least = before - PICK.worth
  for (let time = 0; time < PICK.tries && (best === stands || least > PICK.good); time += 1) {
    const looking = search(job, time)
    let got = looking.next()
    for (; !got.done; got = looking.next()) yield best === stands ? null : best
    const { at, lines: found, unclear } = got.value
    const lines = allLines(job, at, found)
    const read = readsAt(at, lines)
    const cost = read + besides(at, lines) + unclear * PICK.unclear
    // Its own routes never read worse for it, whatever else that would bring.
    if (read <= reads && cost < least) [best, least] = [{ at, lines }, cost]
  }
  return best
}

/** The same in one go. */
export function pickLayout(job: PickJob): PickLayout {
  const steps = pickLayoutSteps(job)
  let got = steps.next()
  while (!got.done) got = steps.next()
  return got.value
}
