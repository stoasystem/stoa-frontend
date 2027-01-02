import { expect, test } from './support/fixtures'
import { begin, letGo, SCENES, SIZES, type Scene, type Size } from './support/bubbles'

/**
 * Murmi in the bubbles it speaks in: the whole figure, head and shoulders over
 * the bubble's edge. At rest the head is whole, over nothing that is pressed
 * and under no page header; the words start clear of the figure; beside the
 * head what is behind is still pressed.
 */
for (const [name, scene] of Object.entries(SCENES) as [string, Scene][]) {
  for (const size of Object.keys(SIZES) as Size[]) {
    test(`${name}, ${size}: Murmi's head is out over the bubble, whole`, async ({ page, backend }) => {
      await begin(page, size)
      await scene.open(page, backend, size)
      await letGo(page)
      await expect(page.locator(`${scene.bubble}[data-motion-travelling]`)).toHaveCount(0)
      const at = await page.evaluate((selector) => {
        const bubble = document.querySelector<HTMLElement>(selector)!
        const box = (element: Element) => {
          const { left, top, right, bottom } = element.getBoundingClientRect()
          return { left, top, right, bottom }
        }
        const figure = box(bubble.querySelector('.murmi-stands')!)
        const ground = box(bubble.querySelector('[data-motion-plate="top"], .murmi-ground')!)
        const words = document.createRange()
        words.selectNodeContents(bubble.querySelector('.murmi-beside, .murmi-above')!)
        const head = { x: (figure.left + figure.right) / 2, y: (figure.top + ground.top) / 2 }
        const beside = document.elementFromPoint(ground.right - 40, ground.top - 20)
        const header = document.querySelector('header')
        // Whatever cuts it: a scroller or a clip round it.
        const cutBy: string[] = []
        for (let up: HTMLElement | null = bubble; up; up = up.parentElement) {
          const style = getComputedStyle(up)
          const cuts = style.clipPath !== 'none' || style.overflowY !== 'visible'
          if (cuts && up !== document.body && up !== document.documentElement && up.getBoundingClientRect().top > figure.top + 4) cutBy.push(up.className)
        }
        // What would be pressed where the head is, were the bubble not there.
        const pressed = new Set<string | null>()
        const covering = bubble.style.visibility
        bubble.style.visibility = 'hidden'
        for (let y = figure.top + 8; y < ground.top; y += 4) {
          for (let x = head.x - 20; x <= head.x + 20; x += 4) {
            const under = document.elementFromPoint(x, y)?.closest('button, a[href]')
            // Of an island, its name: the land round it is wide and empty.
            if (under?.matches('.planet-map__place') && !document.elementsFromPoint(x, y).some((one) => one.closest('.planet-map__label'))) continue
            if (under) pressed.add(under.getAttribute('aria-label') ?? under.textContent)
          }
        }
        bubble.style.visibility = covering
        return {
          figure,
          ground,
          surface: box(bubble),
          words: Array.from(words.getClientRects()).filter((one) => one.width > 1).map(({ left, top, right, bottom }) => ({ left, top, right, bottom })),
          over: [...pressed],
          throughTheRoom: beside !== null && !bubble.contains(beside),
          header: header ? header.getBoundingClientRect().bottom : 0,
          cutBy,
        }
      }, scene.bubble)
      await page.screenshot({ path: test.info().outputPath('at-rest.png') })
      expect(at.figure.right - at.figure.left).toBeCloseTo(88, 0)
      // The room for the head is part of the bubble as it is placed and measured.
      expect(at.ground.top - at.surface.top).toBeCloseTo(38, 0)
      expect(at.cutBy).toEqual([])
      expect(at.figure.top + 4).toBeGreaterThanOrEqual(at.header)
      expect(at.over).toEqual([])
      expect(at.throughTheRoom).toBe(true)
      for (const line of at.words) {
        const clear = line.left >= at.ground.left + 62 || line.top >= at.ground.top + 43
        expect(clear, `words at ${JSON.stringify(line)}`).toBe(true)
      }
    })
  }
}
