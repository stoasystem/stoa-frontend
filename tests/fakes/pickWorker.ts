import { pickLayout, type PickJob, type PickLayout } from '@/features/starmap/fold/pickLayout'
import type { PickAnswer, PickAsk } from '@/features/starmap/fold/pickLayout.worker'

/**
 * The worker that works out where the planets go for a pick, in the test's own
 * hands: it keeps what the page asks, and answers when told to. jsdom has none.
 */
export class FakePickWorker {
  static all: FakePickWorker[] = []
  static get last() {
    return FakePickWorker.all[FakePickWorker.all.length - 1]
  }
  onmessage: ((event: MessageEvent<PickAnswer>) => void) | null = null
  onerror: (() => void) | null = null
  terminated = false
  /** What it has in hand, the first to do last; everything it was ever asked. */
  open: { id: number; job: PickJob; waited: boolean }[] = []
  ever: PickJob[] = []
  dropped = 0
  constructor() {
    FakePickWorker.all.push(this)
  }
  postMessage(ask: PickAsk) {
    if (ask === 'drop') {
      this.open = []
      this.dropped += 1
    } else if ('job' in ask) {
      this.open.push(ask)
      this.ever.push(ask.job)
    } else {
      const before = this.open.find((one) => one.id === ask.id)!
      this.open = [...this.open.filter((one) => one !== before), { ...before, waited: before.waited || ask.waited }]
    }
  }
  terminate() {
    this.terminated = true
  }
  /** Tells the page of one asked for, also of one it does not want any more. */
  tell(id: number, layout: PickLayout) {
    this.open = this.open.filter((one) => one.id !== id)
    this.onmessage?.({ data: structuredClone({ id, layout }) } as MessageEvent<PickAnswer>)
  }
  /** Answers what it was asked for `picked`. */
  answer(picked: string) {
    const one = this.open.find(({ job }) => job.picked === picked)
    if (!one) throw new Error(`not asked for ${picked}, but for ${this.open.map(({ job }) => job.picked).join(' ') || 'nothing'}`)
    this.tell(one.id, pickLayout(one.job))
  }
}
