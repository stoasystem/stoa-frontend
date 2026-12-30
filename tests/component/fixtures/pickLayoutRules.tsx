import { cleanup, fireEvent } from '@testing-library/react'
import { expect, vi } from 'vitest'
import { FakePickWorker } from '../../fakes/pickWorker'
import { drawPickTree } from './pickTree'
import { boxOfNode, ORBIT, sagAt, type Point } from '@/features/starmap/fold/orbitLayout'
import { stepKey } from '@/features/starmap/fold/flightPaths'
import { allLines, pickLayout, type PickJob, type PickLayout } from '@/features/starmap/fold/pickLayout'
import { badness, pointsOfLine, readingOf } from '@/features/starmap/fold/pickReading'

/** What the page asks for every planet of a subject that can be picked, in a window this wide. */
export function jobsOf(subjectId: string, width: number): PickJob[] {
  vi.stubGlobal('Worker', FakePickWorker)
  const { container } = drawPickTree(subjectId, width)
  const worker = FakePickWorker.last
  const ids = [...container.querySelectorAll('[data-tree-node]')].map((node) => node.getAttribute('data-tree-node')!)
  const jobs = ids.map((id) => {
    fireEvent.click(container.querySelector(`[data-tree-node="${id}"]`)!)
    const job = worker.ever.find((one) => one.picked === id)
    fireEvent.keyDown(window, { key: 'Escape' })
    if (!job) throw new Error(`${id} was never asked for`)
    return job
  })
  cleanup()
  vi.unstubAllGlobals()
  return jobs
}

type Box = { left: number; top: number; width: number; height: number }
const shares = (a: Box, b: Box, by = 0.5) => a.left + a.width > b.left + by && b.left + b.width > a.left + by && a.top + a.height > b.top + by && b.top + b.height > a.top + by

/** What a line goes over that it does not join. */
function overs(d: string, ends: readonly string[], { nodes }: PickJob, at: ReadonlyMap<string, Point>): string[] {
  const points = pointsOfLine(d)
  return nodes.filter((node) => {
    if (ends.includes(node.id)) return false
    const p = at.get(node.id)!
    const top = p.y + node.r + ORBIT.nameGap
    return points.some(({ x, y }) => Math.hypot(x - p.x, y - p.y) < node.r || (Math.abs(x - p.x) < node.name.width / 2 && y > top && y < top + node.name.height))
  }).map((node) => node.id)
}

/** Every rule of the tree that holds for the places and lines of a pick (`fold/pickLayout.ts`); what is broken, by name. */
export function broken(job: PickJob, { at, lines }: PickLayout): string[] {
  const { nodes, sky, stage, picked, drawing } = job
  const out: string[] = []
  const home = (id: string) => sky.at.get(id)!
  const stands = job.now ?? sky.at
  const own = at.get(picked)!
  if (own.x !== stands.get(picked)!.x || own.y !== stands.get(picked)!.y) out.push('the picked one moved')
  for (const node of nodes) {
    const p = at.get(node.id)!
    if (Math.abs(p.y - sagAt(p.x, stage.width) - (home(node.id).y - sagAt(home(node.id).x, stage.width))) > 0.01) out.push(`${node.id} left its orbit`)
    const [box, was] = [boxOfNode(node, p), boxOfNode(node, home(node.id))]
    if (box.left < Math.min(stage.left, was.left) - 1 || box.left + box.width > Math.max(stage.width - stage.right, was.left + was.width) + 1) out.push(`${node.id} is out of the stage`)
    for (const need of node.needs ?? []) if (at.has(need) && at.get(need)!.y <= p.y) out.push(`${need} is no lower than ${node.id}`)
    for (const other of nodes) {
      if (other.id <= node.id) continue
      const q = at.get(other.id)!
      const orbit = (id: string) => home(id).y - sagAt(home(id).x, stage.width)
      if (Math.abs(orbit(node.id) - orbit(other.id)) < 1 && (p.x < q.x) !== (home(node.id).x < home(other.id).x)) out.push(`${node.id} and ${other.id} changed sides`)
      if (shares(box, boxOfNode(other, q)) && !shares(was, boxOfNode(other, home(other.id)))) out.push(`${node.id} lies on ${other.id}`)
    }
  }
  if (!lines) return out
  for (const step of [...drawing.routes, ...drawing.faint]) {
    const d = lines.get(stepKey(step))
    if (!d) {
      out.push(`${stepKey(step)} has no line`)
      continue
    }
    for (const over of overs(d, [step.from, step.to], job, at)) out.push(`${stepKey(step)} goes over ${over}`)
    const points = pointsOfLine(d)
    const from = nodes.find((node) => node.id === step.from)
    const to = nodes.find((node) => node.id === step.to)
    if (from && Math.abs(Math.hypot(points[0].x - at.get(from.id)!.x, points[0].y - at.get(from.id)!.y) - from.r - ORBIT.clear) > 2) out.push(`${stepKey(step)} does not start at its planet`)
    const last = points[points.length - 1]
    if (to) {
      const box = boxOfNode(to, at.get(to.id)!)
      const off = Math.hypot(Math.max(box.left - last.x, 0, last.x - box.left - box.width), Math.max(box.top - last.y, 0, last.y - box.top - box.height))
      // One from below stops short of the name; `flightPaths` keeps the most off it.
      if (off > 17) out.push(`${stepKey(step)} ends ${Math.round(off)} px from where it goes`)
    }
  }
  return out
}

/** How badly it reads with everyone where they stood, and now. */
export function readsAs(job: PickJob, { at, lines }: PickLayout): { before: number; after: number } {
  const stands = job.now ?? job.sky.at
  const before = badness(readingOf(job.drawing.routes, allLines(job, stands, new Map()), job.picked, job.nodes, stands))
  return { before, after: lines ? badness(readingOf(job.drawing.routes, lines, job.picked, job.nodes, at)) : before }
}

/** The rules over a whole subject: every planet picked at rest, and some picked after another. */
export function scan(subjectId: string, width: number) {
  const jobs = jobsOf(subjectId, width)
  expect(jobs.length).toBeGreaterThan(5)
  const [bad, worse]: string[][] = [[], []]
  let moved = 0
  const look = (job: PickJob, when: string): PickLayout => {
    const layout = pickLayout(job)
    bad.push(...broken(job, layout).map((one) => `${when}: ${one}`))
    const { before, after } = readsAs(job, layout)
    if (after > before + 0.01) worse.push(`${when}: ${before.toFixed(1)} > ${after.toFixed(1)}`)
    if (layout.lines) moved += 1
    return layout
  }
  jobs.forEach((job, i) => {
    const first = look(job, job.picked)
    // To the next one it is drawn with, from where that stands then.
    if (i % 4 !== 0 || !first.lines) return
    const next = jobs.find((one) => one.picked !== job.picked && Math.abs(first.at.get(one.picked)!.x - job.sky.at.get(one.picked)!.x) > 1)
    if (next) look({ ...next, now: first.at }, `${next.picked} after ${job.picked}`)
  })
  expect(bad).toEqual([])
  expect(worse).toEqual([])
  expect(moved).toBeGreaterThan(1)
}
