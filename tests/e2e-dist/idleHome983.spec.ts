import type { Page } from '@playwright/test'
import { expect, test } from './support/fixtures'
import { signInAsStudent } from './support/signIn'
import { StudentWorld } from './support/student'

/**
 * The home page at rest (#983): the sun turning, the ring going out from the
 * last planet and the beacon are moved by the graphics card, so the page is not
 * laid out again on every frame. Counted in layouts, not milliseconds. And when
 * Ask covers the page, its little motions stop.
 */

/** Five subjects, one star each: a full single column on a phone. */
const fiveSubjects = () => {
  const subjects = ['english', 'german', 'physics', 'math', 'chemistry']
  return {
    view: 'skeleton',
    subjectId: 'math',
    galaxies: subjects.map((subjectId) => ({ subjectId, name: subjectId, lit: 18, total: 99, enrolled: true })),
    nebulae: subjects.map((subjectId, order) => ({ topicId: `${subjectId}-topic`, name: `${subjectId} topic`, order, subjectId })),
    stars: subjects.map((subjectId, order) => ({
      unitId: `${subjectId}-star`, name: `${subjectId} star`, nebulaId: `${subjectId}-topic`, order, state: 'in_progress', progress: 0.5,
      unmetExercises: 2, reviewDue: 0, recommendation: { source: 'system' }, x: 0.5, y: 0.5, skills: [],
      chapter: { lessonCount: 2, lessonsDone: 1, nextLesson: null },
    })),
    prerequisites: [],
    summary: { lit: 47, total: 270, streakDays: 5, score: 0 },
  }
}

/** Every ring that goes out stopped where it is widest: the ripple at 70 %, the beacon at its end. */
const widest = (page: Page) =>
  page.evaluate(() => {
    for (const animation of document.getAnimations()) {
      const name = (animation as CSSAnimation).animationName
      animation.pause()
      if (name === 'attn-ripple') animation.currentTime = 2800 * 0.7
      if (name === 'attn-beacon') animation.currentTime = 1999
    }
  })

const layoutsPerSecond = async (page: Page) => {
  const cdp = await page.context().newCDPSession(page)
  await cdp.send('Performance.enable')
  const layouts = async () => (await cdp.send('Performance.getMetrics')).metrics.find((metric) => metric.name === 'LayoutCount')!.value
  const before = await layouts()
  await page.waitForTimeout(2000)
  const after = await layouts()
  await cdp.detach()
  return (after - before) / 2
}

for (const [name, size] of [['wide', { width: 1280, height: 800 }], ['phone', { width: 375, height: 667 }]] as const) {
  test(`the ${name} home at rest is not laid out on every frame`, async ({ page, backend }) => {
    const world = new StudentWorld(backend)
    world.neighbours = true
    world.otherSubjects = true
    world.install()
    await page.emulateMedia({ reducedMotion: 'no-preference' })
    await page.setViewportSize(size)
    await signInAsStudent(page)
    await page.goto('/')
    await expect(page.locator('[data-solar-home]')).toBeVisible()
    await page.waitForTimeout(3000)
    // The motions are there and running…
    expect(await page.evaluate(() => document.getAnimations().filter((animation) => animation.playState === 'running').length)).toBeGreaterThan(0)
    // …and cost no layout. Before the change this was about 60 a second.
    expect(await layoutsPerSecond(page)).toBeLessThan(5)
  })
}

test('Ask over the home page stops its motions, and closing it starts them again', async ({ page, backend }) => {
  new StudentWorld(backend).install()
  await page.emulateMedia({ reducedMotion: 'no-preference' })
  await page.setViewportSize({ width: 390, height: 844 })
  await signInAsStudent(page)
  await page.goto('/')
  const home = page.locator('[data-solar-home]')
  await expect(home).toBeVisible()
  await expect(home).not.toHaveAttribute('data-attn-paused')

  await page.locator('[data-ask-docked] [data-composer-field]').fill('Why')
  await expect(page.locator('[data-ask-surface]')).toBeVisible()
  await expect(home).toHaveAttribute('data-attn-paused', 'true')

  await page.keyboard.press('Escape')
  await expect(page.locator('[data-ask-surface]')).toHaveCount(0)
  await expect(home).not.toHaveAttribute('data-attn-paused')
})

for (const [name, size] of [['wide', { width: 1280, height: 800 }], ['phone', { width: 375, height: 667 }]] as const) {
  test(`the ${name} home's rings going out, at their widest, take no tap from any planet`, async ({ page, backend }) => {
    new StudentWorld(backend).install()
    backend.on('GET', '/practice/knowledge-map', () => ({ status: 200, body: fiveSubjects() }))
    await page.emulateMedia({ reducedMotion: 'no-preference' })
    await page.setViewportSize(size)
    await signInAsStudent(page)
    await page.goto('/')
    await expect(page.locator('[data-solar-home] [data-solar-planet]')).toHaveCount(5)
    await expect(page.locator('[data-solar-ripple]')).toHaveCount(1)
    await page.waitForTimeout(1000)
    await widest(page)
    const hits = await page.evaluate(() => {
      const found: string[] = []
      for (const link of Array.from(document.querySelectorAll<HTMLElement>('[data-solar-planet]'))) {
        const glyph = link.querySelector('.solar-planet-glyph')!.getBoundingClientRect()
        const hit = document.elementFromPoint(glyph.x + glyph.width / 2, glyph.y + glyph.height / 2)
        if (hit?.closest('[data-solar-planet]') !== link) found.push(`${link.dataset.solarPlanet} centre: ${hit?.closest('[data-solar-planet]')?.getAttribute('data-solar-planet') ?? hit?.tagName}`)
      }
      // Anywhere on the ripple's widest circle, the tap goes through it.
      for (const ring of Array.from(document.querySelectorAll('[data-solar-ripple], [data-solar-beacon] > svg'))) {
        const box = ring.getBoundingClientRect()
        for (let step = 0; step < 16; step += 1) {
          const angle = (step / 16) * 2 * Math.PI
          const x = box.x + box.width / 2 + Math.cos(angle) * box.width * 0.38
          const y = box.y + box.height / 2 + Math.sin(angle) * box.height * 0.38
          if (document.elementFromPoint(x, y)?.closest('[data-solar-ripple], [data-solar-beacon]')) found.push(`ring at ${Math.round(x)},${Math.round(y)}`)
        }
      }
      return found
    })
    expect(hits).toEqual([])
  })
}

test('the simple home (primary school) turns its sun too', async ({ page, backend }) => {
  const world = new StudentWorld(backend)
  world.install()
  // The student chose the simple screens (#901).
  backend.on('GET', '/students/me/profile', () => ({ status: 200, body: { ...world.profile(), interfaceMode: 'simple' } }))
  await page.emulateMedia({ reducedMotion: 'no-preference' })
  await page.setViewportSize({ width: 1280, height: 800 })
  await signInAsStudent(page)
  await page.goto('/')
  await expect(page.locator('.junior-sun')).toBeVisible()
  await expect
    .poll(() => page.evaluate(() => document.getAnimations().some((animation) => (animation as CSSAnimation).animationName === 'attn-spin' && (animation.effect as KeyframeEffect).target?.closest('.junior-sun') != null)))
    .toBe(true)
})

test('reduced motion: the rings going out keep no square frame', async ({ page, backend }) => {
  new StudentWorld(backend).install()
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.setViewportSize({ width: 1280, height: 800 })
  await signInAsStudent(page)
  await page.goto('/')
  await expect(page.locator('[data-solar-home]')).toBeVisible()
  // The rings' own pictures, laid on the page as they would be for a new student's beacon.
  const outlines = await page.evaluate(() => {
    const glyph = document.querySelector('.solar-planet-glyph')!
    const probe = document.createElement('span')
    probe.setAttribute('data-solar-beacon', '')
    probe.innerHTML = '<svg class="attn-beacon" data-attn-ring="1" viewBox="-72 -72 144 144"><circle class="solar-last-ring" r="56"/></svg><svg class="attn-ripple" data-solar-ripple viewBox="-72 -72 144 144"><circle class="solar-last-ring" r="56"/></svg>'
    glyph.append(probe)
    const result = Array.from(probe.querySelectorAll('svg')).map((svg) => [getComputedStyle(svg).outlineStyle, getComputedStyle(svg.querySelector('circle')!).strokeWidth])
    probe.remove()
    return result
  })
  const still = await page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue('--attn-still-stroke').trim())
  expect(outlines.map(([outline]) => outline)).toEqual(['none', 'none'])
  // Still, the ring itself is drawn heavier, as every still ring of the motion library is.
  for (const [, stroke] of outlines) expect(stroke).toBe(still)
})

for (const tier of ['full', 'simple'] as const) {
  for (const width of [320, 375]) {
    test(`the ${tier} home at ${width} px cannot be moved sideways while its rings are at their widest`, async ({ page, backend }) => {
      const world = new StudentWorld(backend)
      world.install()
      backend.on('GET', '/practice/knowledge-map', () => ({ status: 200, body: fiveSubjects() }))
      if (tier === 'simple') backend.on('GET', '/students/me/profile', () => ({ status: 200, body: { ...world.profile(), interfaceMode: 'simple' } }))
      await page.emulateMedia({ reducedMotion: 'no-preference' })
      await page.setViewportSize({ width, height: 700 })
      await signInAsStudent(page)
      await page.goto('/')
      await expect(page.locator('[data-solar-home] [data-solar-box]')).toBeVisible()
      await expect(page.locator('.solar-planet-glyph').first()).toBeVisible()
      await page.waitForTimeout(1000)
      // Whichever planet has them (the last one learned, a new student's first): the rings as the home draws them, on every planet.
      await page.evaluate(() => {
        for (const glyph of Array.from(document.querySelectorAll('.solar-planet-glyph'))) {
          const size = glyph.querySelector('svg')!.getAttribute('width')
          const ring = (attrs: string) => `<svg aria-hidden="true" viewBox="-72 -72 144 144" width="${size}" height="${size}" ${attrs}><circle class="solar-last-ring" r="56"/></svg>`
          glyph.insertAdjacentHTML('beforeend', ring('class="attn-ripple" data-solar-ripple') + `<span data-solar-beacon class="contents">${ring('class="attn-beacon" data-attn-ring="1"')}</span>`)
        }
      })
      await widest(page)
      const box = await page.locator('[data-solar-box]').evaluate((element) => ({ scroll: element.scrollWidth, client: element.clientWidth, page: document.documentElement.scrollWidth }))
      expect(box.scroll, 'the home\'s own box').toBeLessThanOrEqual(box.client)
      expect(box.page, 'the page').toBeLessThanOrEqual(width)
    })
  }
}
