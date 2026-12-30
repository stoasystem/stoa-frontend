import { beforeEach, describe, expect, it, vi } from 'vitest'

/*
 * "Try again" for a sky whose constellation layout could not be fetched (#984).
 *
 * Chromium keeps a failed import for the rest of the document, and the
 * layout's chunk imports five of its own, so importing it again in place
 * would fail again for good (#447). The retry asks chunkReload.ts first, as a
 * page whose chunk failed does; only where its rules reload nothing does it
 * import again in place.
 */

const reloadForFailedPage = vi.fn<(error: unknown, askedAt?: string) => Promise<string>>()
vi.mock('@/app/chunkReload', () => ({ reloadForFailedPage: (...args: [unknown, string?]) => reloadForFailedPage(...args) }))

let fail = true
const lost = new Error('Failed to fetch dynamically imported module: /assets/readModelSource-x.js')
vi.mock('@/features/starmap/readModelSource', async () => {
  if (fail) throw lost
  const provider = await import('@/features/starmap/readModelSourceProvider')
  provider.provideProjection(() => ({}) as never)
  return {}
})

type Provider = typeof import('@/features/starmap/readModelSourceProvider')

async function freshProvider(): Promise<Provider> {
  vi.resetModules()
  return import('@/features/starmap/readModelSourceProvider')
}

describe('retrying the constellation layout', () => {
  beforeEach(() => {
    fail = true
    reloadForFailedPage.mockReset()
  })

  it('reloads the tab for the failure, by chunkReload’s rules, and waits for the new document', async () => {
    reloadForFailedPage.mockResolvedValue('reloading')
    const { loadProjection, retryProjection } = await freshProvider()
    await expect(loadProjection()).rejects.toBeTruthy()

    let settled = false
    void retryProjection().then(
      () => (settled = true),
      () => (settled = true),
    )
    await vi.waitFor(() => expect(reloadForFailedPage).toHaveBeenCalledTimes(1))
    const [error, askedAt] = reloadForFailedPage.mock.calls[0]
    expect(error).toBeTruthy()
    expect(askedAt).toBe(window.location.pathname)
    await new Promise((resolve) => setTimeout(resolve, 20))
    expect(settled, 'the map keeps waiting while the tab reloads').toBe(false)
  })

  it('imports again in place where those rules reload nothing', async () => {
    reloadForFailedPage.mockResolvedValue('failed')
    const { loadProjection, retryProjection } = await freshProvider()
    await expect(loadProjection()).rejects.toBeTruthy()

    fail = false
    await expect(retryProjection()).resolves.toBeUndefined()
    expect(reloadForFailedPage).toHaveBeenCalledTimes(1)
  })

  it('asks nothing of chunkReload when nothing failed', async () => {
    fail = false
    const { retryProjection } = await freshProvider()
    await retryProjection()
    expect(reloadForFailedPage).not.toHaveBeenCalled()
  })
})
