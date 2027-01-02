/*
 * The first screen carries no library that only a later page needs (#415,
 * #456).
 *
 * vite.config.ts names a chunk for each group of packages it keeps together
 * on purpose (React, the router and state, i18n, the UI kit, HTTP) and puts
 * every other installed package in one more, `vendor`. The first screen needs
 * every one of them, so whatever else lands in one loads for every visitor as
 * well: zod did in `vendor`, about 16 kB gzip that only the sign-in form used,
 * in a signed-in student's first screen too (#415); Radix's dialog, tabs and
 * label in the UI kit's, and zustand's `persist` in the router and state's,
 * about 3 kB gzip that only later pages use (#456).
 *
 * This builds the application with a report of what the first screen imports
 * (fixtures/firstScreen.vite.config.mjs) and holds that no first-screen chunk,
 * named group or not, carries a package module the first screen never imports.
 *
 * What a package's index re-exports counts as imported wherever the index is
 * (the fixture says why), so this does not see a later page's lucide-react
 * icons in the UI kit's chunk.
 */
import { execFileSync } from 'node:child_process'
import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'

/** One chunk of the build, as the fixture reports it. */
type FirstScreenChunk = {
  name: string
  fileName: string
  /** Loaded before the first render. */
  firstScreen: boolean
  /** Installed packages' modules in the chunk that the first screen never imports, as `package/path`. */
  notImported: string[]
  /** The project's own modules in the chunk, as `src/...`. */
  sources: string[]
}

const ROOT = path.resolve(__dirname, '../..')

describe('the first screen of a production build', () => {
  const scratch = mkdtempSync(path.join(os.tmpdir(), 'stoa-first-screen-'))
  let report: FirstScreenChunk[] = []
  afterAll(() => rmSync(scratch, { recursive: true, force: true }))

  beforeAll(() => {
    const reportFile = path.join(scratch, 'report.json')
    execFileSync(
      process.execPath,
      [
        'scripts/vite.mjs',
        'build',
        '--config',
        'tests/component/fixtures/firstScreen.vite.config.mjs',
        '--outDir',
        path.join(scratch, 'dist'),
        '--emptyOutDir',
        '--logLevel',
        'error',
      ],
      { cwd: ROOT, stdio: 'pipe', env: { ...process.env, FIRST_SCREEN_REPORT: reportFile } },
    )
    report = JSON.parse(readFileSync(reportFile, 'utf8')) as FirstScreenChunk[]
  }, 120_000)

  const chunk = (name: string) => report.find((candidate) => candidate.name === name)

  it('is told apart from what loads later', () => {
    // The catch-all and React load first; the entry page and KaTeX on demand.
    expect(chunk('vendor')?.firstScreen).toBe(true)
    expect(chunk('vendor-react')?.firstScreen).toBe(true)
    expect(chunk('EntryPage')?.firstScreen).toBe(false)
    expect(chunk('katexLoader')?.firstScreen).toBe(false)
    // The report does see a package the first screen never imports.
    expect(chunk('katexLoader')?.notImported.some((module) => module.startsWith('katex/'))).toBe(true)
  })

  it('carries no package module it never imports, in a named group or not', () => {
    const carried = report
      .filter((candidate) => candidate.firstScreen)
      .filter((candidate) => candidate.notImported.length > 0)
      .map(({ name, notImported }) => ({ chunk: name, notImported }))
    expect(carried).toEqual([])
  })

  // #984: placing the sky as constellations (the tables, about 46 kB gzip)
  // is a student's star map's, not every visitor's first screen.
  it('leaves the constellations to the star map', () => {
    const constellation = (candidate: FirstScreenChunk) =>
      candidate.sources.filter((source) => source.startsWith('src/features/starmap/constellation/'))
    // The report does see them, in a chunk that loads later.
    expect(report.some((candidate) => !candidate.firstScreen && constellation(candidate).length > 0)).toBe(true)
    const carried = report
      .filter((candidate) => candidate.firstScreen)
      .map((candidate) => ({ chunk: candidate.name, constellation: constellation(candidate) }))
      .filter((candidate) => candidate.constellation.length > 0)
    expect(carried).toEqual([])
  })

  // #985: the start-up code is asked for while the release is checked, and
  // the page is not blank meanwhile.
  describe('its index.html', () => {
    const html = () => readFileSync(path.join(scratch, 'dist', 'index.html'), 'utf8')
    const linked = (fileName: string) =>
      new RegExp(`<(?:script type="module" crossorigin src|link rel="modulepreload" crossorigin href)="/${fileName}"`).test(html())

    it('asks for every first-screen chunk at once, the ones the entry imports on demand too', () => {
      const missing = report
        .filter((candidate) => candidate.firstScreen && existsSync(path.join(scratch, 'dist', candidate.fileName)))
        .filter((candidate) => !linked(candidate.fileName))
        .map((candidate) => candidate.name)
      expect(missing).toEqual([])
      expect(linked(chunk('App')!.fileName)).toBe(true)
    })

    // The release check's two small requests come after these, and its time
    // limit runs meanwhile (bootstrap.ts): the code asked for ahead gives way.
    it('asks for the start-up code ahead at low priority, never the entry or the font', () => {
      const tag = (fileName: string) => html().match(new RegExp(`<[^>]*"/${fileName}"[^>]*>`))?.[0] ?? ''
      expect(tag(chunk('App')!.fileName)).toContain('fetchpriority="low"')
      const ahead = html().match(/<link rel="(?:modulepreload|preload" as="style)"[^>]*>/g) ?? []
      const vitesOwn = ahead.filter((link) => !link.includes('fetchpriority="low"'))
      // Vite's own: the entry's static imports, which the entry needs to run at all.
      expect(ahead.length).toBeGreaterThan(vitesOwn.length)
      expect(html()).not.toMatch(/<script[^>]*fetchpriority/)
      expect(html()).not.toMatch(/as="font"[^>]*fetchpriority/)
    })

    it('leaves the other languages and later pages to be asked for when needed', () => {
      for (const name of ['de', 'fr', 'it', 'EntryPage', 'katexLoader']) {
        expect(linked(chunk(name)!.fileName), name).toBe(false)
      }
    })

    it('shows a placeholder in #root until the application draws', () => {
      expect(html()).toMatch(/<div id="root"><div class="stoa-boot" aria-hidden="true">/)
    })

    it('preloads only the latin subset of Nunito, under a name made from its content', () => {
      const fonts = [...html().matchAll(/<link rel="preload" href="([^"]+)" as="font"/g)].map(([, href]) => href)
      expect(fonts).toHaveLength(1)
      expect(fonts[0]).toMatch(/^\/assets\/nunito-latin-[\w-]{8}\.woff2$/)
      expect(existsSync(path.join(scratch, 'dist', fonts[0]))).toBe(true)
      expect(existsSync(path.join(scratch, 'dist', 'fonts'))).toBe(false)
    })
  })
})
