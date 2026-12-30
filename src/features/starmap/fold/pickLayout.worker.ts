/*
 * Works out where the planets go for a pick (`pickLayout.ts`), off the page's own
 * thread. The page sends one job after another, those ahead of time one by one;
 * the one it sent last goes first, so what is wanted now does not wait for what may
 * be wanted later. It works in short turns, to hear of that in between.
 */
import { pickLayoutSteps, type PickJob, type PickLayout } from '@/features/starmap/fold/pickLayout'

export type PickAsk =
  | { id: number; job: PickJob; /** The student waits for it: the first good one will do. */ waited: boolean }
  /** One asked for before goes first now. */
  | { id: number; first: true; waited: boolean }
  /** What was asked before is not wanted any more. */
  | 'drop'
export type PickAnswer = { id: number; layout: PickLayout }

/** One turn, ms: how long a pick may have to wait for its own. */
const TURN = 16

type Work = { id: number; waited: boolean; steps: ReturnType<typeof pickLayoutSteps> }
let open: Work[] = []
let going = false

function turn() {
  const work = open[open.length - 1]
  going = work !== undefined
  if (!work) return
  const until = performance.now() + TURN
  let got = work.steps.next()
  while (!got.done && !(work.waited && got.value) && performance.now() < until) got = work.steps.next()
  const layout = got.done || work.waited ? got.value : null
  if (layout) {
    open = open.filter((one) => one !== work)
    self.postMessage({ id: work.id, layout } satisfies PickAnswer)
  }
  setTimeout(turn)
}

self.onmessage = ({ data }: MessageEvent<PickAsk>) => {
  if (data === 'drop') {
    open = []
    return
  }
  const { id } = data
  const before = open.find((work) => work.id === id)
  if ('job' in data) open.push({ id, waited: data.waited, steps: pickLayoutSteps(data.job) })
  else if (before) open = [...open.filter((work) => work !== before), { ...before, waited: before.waited || data.waited }]
  if (!going) {
    going = true
    turn()
  }
}
