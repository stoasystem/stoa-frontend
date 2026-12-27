import type { Page } from '@playwright/test'
import { HOLDABLE_CLOCK } from './support/clock'
import { expect, test } from './support/fixtures'
import { signInAsStudent } from './support/signIn'
import { StudentWorld } from './support/student'

/**
 * The carousel turned to a constellation far off: one picture goes before the
 * other comes. The clock is moved by hand.
 */

const WIDE = { width: 1440, height: 900 }
const PHONE = { width: 390, height: 844 }

const hold = (page: Page) => page.evaluate('__hold()')
const step = (page: Page, ms: number) => page.evaluate(`__step(${ms})`)

async function open(page: Page, backend: ConstructorParameters<typeof StudentWorld>[0], size: typeof WIDE, path: string) {
  const world = new StudentWorld(backend)
  world.neighbours = true
  world.otherSubjects = true
  world.farOnes = true
  world.install()
  await page.addInitScript({ content: HOLDABLE_CLOCK })
  await page.emulateMedia({ reducedMotion: 'no-preference' })
  await page.setViewportSize(size)
  await signInAsStudent(page)
  await page.goto(path)
  await expect(page.locator('[data-starmap-stage]')).toBeVisible()
  await page.waitForTimeout(1500)
  // Murmi's offer of a lighthouse, over the tree on a phone.
  const later = page.getByRole('button', { name: 'Maybe later' })
  if (await later.isVisible()) await later.click()
  await page.waitForTimeout(600)
}

/** The brightness of every other pixel of the star map's canvas, and the colours down its middle. */
const picture = async (page: Page) => {
  // One character a pixel: as a list of numbers it is most of the test's time.
  const { light, ...rest } = await page.evaluate<{ width: number; height: number; light: string; foot: number[] }>(`(() => {
    const from = document.querySelector('[data-starmap-stage] canvas')
    const [width, height] = [from.width >> 1, from.height >> 1]
    const to = Object.assign(document.createElement('canvas'), { width: from.width, height: from.height })
    const ctx = to.getContext('2d', { willReadFrequently: true })
    ctx.drawImage(from, 0, 0)
    const { data } = ctx.getImageData(0, 0, from.width, from.height)
    let light = ''
    for (let y = 0; y < height; y += 1) for (let x = 0; x < width; x += 1) { const i = 4 * (2 * y * from.width + 2 * x); light += String.fromCharCode(Math.round((data[i] + data[i + 1] + data[i + 2]) / 3)) }
    const foot = 4 * ((from.height - 6) * from.width + (from.width >> 1))
    return { width, height, light, foot: [...data.slice(foot, foot + 3)] }
  })()`)
  return { ...rest, light: Uint8Array.from(light, (one) => one.charCodeAt(0)) }
}

for (const [name, size] of [['wide', WIDE], ['on a phone', PHONE]] as const) {
  test(`the carousel to a far constellation, ${name}: never two sets of stars and names, and the sky and the planet below do not dim`, async ({ page, backend }) => {
    await open(page, backend, size, '/map/math?view=carousel')
    const region = () => page.evaluate<string>(`document.querySelector('[data-carousel-title]:not([data-motion-copy] *)')?.dataset.carouselRegion ?? ''`)
    // English begins right beside the last of mathematics: into the middle of those first, or it is a turn to a near one.
    for (let i = 0; i < 6; i += 1) {
      const last = await region()
      await page.locator('[data-carousel-step="prev"]:not([data-motion-copy] *)').click()
      await expect.poll(region).not.toBe(last)
      await page.waitForTimeout(700)
    }
    const from = await region()
    await page.locator('[data-planet-toggle]').click()
    await page.waitForTimeout(500)
    await hold(page)
    const a = await picture(page)
    await page.locator('[data-planet-tab="english"]:not([data-motion-copy] *)').click()
    const frames: Awaited<ReturnType<typeof picture>>[] = []
    const at: number[] = []
    for (let t = 10; t <= 400; t += t < 160 ? 10 : 30) {
      await step(page, t - (at[at.length - 1] ?? 0))
      at.push(t)
      frames.push(await picture(page))
    }
    await step(page, 1500)
    const b = await picture(page)
    // The light round the star to go on with breathes all the while: what it changes says nothing of the picture having come.
    const breaths: Uint8Array[] = []
    for (let i = 0; i < 6; i += 1) {
      await step(page, 350)
      breaths.push((await picture(page)).light)
    }
    const steady = (i: number) => breaths.every((light) => Math.abs(light[i] - b.light[i]) < 4)
    expect(await region()).not.toBe(from)
    // Over the planet, clear of its edge.
    const sky = Array.from({ length: Math.floor(a.height * 0.75) * a.width }, (_, i) => i)
    const dark = Math.min(...sky.slice(0, 5000).map((i) => a.light[i]))
    const onlyA = sky.filter((i) => a.light[i] > dark + 70 && b.light[i] < dark + 12)
    const onlyB = sky.filter((i) => b.light[i] > dark + 70 && a.light[i] < dark + 12 && steady(i))
    const both = sky.filter((i) => a.light[i] > dark + 25 && Math.abs(a.light[i] - b.light[i]) < 3)
    expect(onlyA.length).toBeGreaterThan(30)
    expect(onlyB.length).toBeGreaterThan(30)
    expect(both.length).toBeGreaterThan(20)
    const share = (one: typeof a, at: number[], whole: typeof a) => at.reduce((sum, i) => sum + one.light[i] - dark, 0) / at.reduce((sum, i) => sum + whole.light[i] - dark, 0)
    const middle = (all: number[]) => all.sort((one, other) => one - other)[all.length >> 1]
    const seen = frames.map((one) => ({ old: share(one, onlyA, a), next: share(one, onlyB, b), sky: middle(both.map((i) => (one.light[i] - dark) / (a.light[i] - dark))) }))
    for (const [n, { old, next, sky }] of seen.entries()) {
      expect(Math.min(old, next), `at ${at[n]} ms`).toBeLessThan(0.12)
      expect(sky, `the sky at ${at[n]} ms`).toBeGreaterThan(0.98)
      expect(sky, `the sky at ${at[n]} ms`).toBeLessThan(1.02)
      frames[n].foot.forEach((one, i) => {
        expect(one).toBeGreaterThanOrEqual(Math.min(a.foot[i], b.foot[i]) - 3)
        expect(one).toBeLessThanOrEqual(Math.max(a.foot[i], b.foot[i]) + 3)
      })
    }
    // Gone and come, not cut from one to the other.
    expect(seen[0].old).toBeGreaterThan(0.85)
    expect(seen.some(({ old }) => old > 0.2 && old < 0.8)).toBe(true)
    expect(seen.some(({ next }) => next > 0.2 && next < 0.8)).toBe(true)
    expect(seen[seen.length - 1].next).toBeGreaterThan(0.95)
  })
}
