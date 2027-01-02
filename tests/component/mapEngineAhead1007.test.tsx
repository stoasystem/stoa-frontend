/**
 * #984/#1007: when the home asks for the star map's engine. The home does not
 * draw the map, so its engine loads after the home: as soon as the home has
 * been painted, not when the browser is next idle, and at once when the
 * reader reaches for a way onto the map (a pointer over it, a press, focus).
 */
import { fireEvent, render } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'

const preload = vi.fn()
vi.mock('@/pages/map/starMapRouteChunk', () => ({ StarMapRouteChunk: { preload: () => preload() } }))

const { useMapEngineAhead } = await import('@/pages/map/mapEngineAhead')

function Home({ loading }: { loading: boolean }) {
  useMapEngineAhead(loading)
  return (
    <main>
      <a href="/map/math">Mathematics</a>
      <a href="/ask">Ask</a>
      <a href="/settings">Settings</a>
    </main>
  )
}

/** Two frames: the first paint of what was rendered, and the one after. */
const painted = () => new Promise<void>((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => resolve())))

beforeEach(() => preload.mockClear())

describe("the home's ask for the map's engine", () => {
  it('waits for the home to be read, then asks once it has been painted, without waiting for the browser to be idle', async () => {
    const idle = vi.fn()
    vi.stubGlobal('requestIdleCallback', idle)
    const view = render(<Home loading />)
    await painted()
    expect(preload).not.toHaveBeenCalled()

    view.rerender(<Home loading={false} />)
    expect(preload).not.toHaveBeenCalled()
    await painted()
    await painted()
    expect(preload).toHaveBeenCalled()
    expect(idle).not.toHaveBeenCalled()
    vi.unstubAllGlobals()
  })

  it.each([
    ['a pointer over', (link: Element) => fireEvent.pointerOver(link)],
    ['a press on', (link: Element) => fireEvent.pointerDown(link)],
    ['focus on', (link: Element) => fireEvent.focusIn(link)],
  ])('asks at once on %s a way onto the map or into Ask', (_, reach) => {
    const view = render(<Home loading={false} />)
    reach(view.getByText('Mathematics'))
    expect(preload).toHaveBeenCalledTimes(1)
    reach(view.getByText('Ask'))
    expect(preload).toHaveBeenCalledTimes(2)
  })

  it('does not ask for a way elsewhere, nor while the home is read', () => {
    const view = render(<Home loading />)
    fireEvent.pointerDown(view.getByText('Mathematics'))
    view.rerender(<Home loading={false} />)
    fireEvent.pointerDown(view.getByText('Settings'))
    fireEvent.focusIn(view.getByText('Settings'))
    expect(preload).not.toHaveBeenCalled()
  })

  it('stops listening when the home goes', () => {
    const view = render(<Home loading={false} />)
    const link = view.getByText('Mathematics')
    view.unmount()
    document.body.append(link)
    fireEvent.pointerDown(link)
    expect(preload).not.toHaveBeenCalled()
    link.remove()
  })
})
