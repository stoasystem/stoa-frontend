/**
 * For `addInitScript`: the page's animation frames and `performance.now`, which once held (`__hold()`)
 * move only when stepped (`await __step(ms)`), until let go (`__go()`). `__frames()`: how many wait.
 */
export const HOLDABLE_CLOCK = `(() => {
  const raf = window.requestAnimationFrame.bind(window)
  const caf = window.cancelAnimationFrame.bind(window)
  const now = performance.now.bind(performance)
  let held = false, at = 0, behind = 0, id = 1e9, waiting = new Map()
  const live = new Map()
  performance.now = () => (held ? at : now() - behind)
  window.requestAnimationFrame = (frame) => {
    const own = ++id
    if (held) waiting.set(own, frame)
    else live.set(own, { frame, native: raf((time) => {
      live.delete(own)
      if (held) waiting.set(own, frame)
      else frame(time - behind)
    }) })
    return own
  }
  window.cancelAnimationFrame = (own) => {
    waiting.delete(own)
    if (live.has(own)) caf(live.get(own).native)
    live.delete(own)
  }
  const run = () => {
    const due = [...waiting.values()]
    waiting = new Map()
    for (const frame of due) frame(performance.now())
  }
  window.__hold = () => {
    at = now() - behind
    held = true
    // What was asked for before is stepped too: left to the browser, its frame may come only after the steps.
    for (const [own, { frame, native }] of live) {
      caf(native)
      waiting.set(own, frame)
    }
    live.clear()
  }
  window.__step = async (ms) => {
    for (let left = ms; left > 0; left -= 10) {
      at += Math.min(10, left)
      run()
      // Whatever a frame set off (React, a query) has its turn before the next.
      await new Promise((done) => setTimeout(done, 0))
    }
  }
  window.__go = () => { behind = now() - at; held = false; run() }
  window.__frames = () => waiting.size
})()`
