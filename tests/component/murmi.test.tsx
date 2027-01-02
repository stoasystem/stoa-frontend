import { readdirSync, readFileSync, statSync } from 'node:fs'
import path from 'node:path'
import { act, render } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { forgetDownloadedLoops, Murmi, MURMI_MOODS, type MurmiMood } from '@/components/brand/Murmi'
import { MurmiStands } from '@/components/brand/MurmiStands'

// Murmi is decorative: everything it is used to say is in text beside it, so a
// reader who never sees the figure misses nothing. These tests hold that, and
// that every mood has its pictures and shows the right one for its size.

const MOODS: readonly MurmiMood[] = MURMI_MOODS

// Every name in the union is in the list: a mood added to the type and not to
// MURMI_MOODS would never be rendered by these tests or the gallery.
const EVERY_MOOD: Record<MurmiMood, true> = {
  calm: true,
  watching: true,
  delighted: true,
  thinking: true,
  waving: true,
  pointing: true,
  guiding: true,
  cheering: true,
  clapping: true,
  reading: true,
  sleeping: true,
  curious: true,
  calling: true,
  steps: true,
  offering: true,
  storytelling: true,
  hourglass: true,
  letter: true,
}

const PICTURES = path.resolve(__dirname, '../../src/components/brand/murmi')
const MURMI_CSS = readFileSync(path.resolve(__dirname, '../../src/components/brand/murmi.css'), 'utf8')

/** Every `selector { … }` rule in murmi.css whose selector mentions `needle`, outside @keyframes. */
function rulesFor(needle: string) {
  const rules: { selector: string; body: string }[] = []
  const withoutKeyframes = MURMI_CSS.replace(/\/\*[\s\S]*?\*\//g, '').replace(/@keyframes[^{]+\{(?:[^{}]*\{[^{}]*\})*[^{}]*\}/g, '')
  for (const match of withoutKeyframes.matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
    const selector = match[1].trim()
    if (selector.includes(needle)) rules.push({ selector, body: match[2] })
  }
  return rules
}

describe('Murmi', () => {
  it('is hidden from the accessibility tree in every mood', () => {
    for (const mood of MOODS) {
      const { container } = render(<Murmi mood={mood} />)
      const svg = container.querySelector('svg')!

      expect(svg.getAttribute('aria-hidden')).toBe('true')
      expect(svg.getAttribute('focusable')).toBe('false')
      // Nothing inside may be reachable either.
      expect(svg.querySelector('title, [role="img"]')).toBeNull()
    }
  })

  it('has a picture of every mood at every distance, and a blink where the eyes are open', () => {
    const files = readdirSync(PICTURES)
    const shut: MurmiMood[] = ['cheering', 'sleeping', 'offering', 'clapping']
    for (const mood of MOODS) {
      for (const kind of ['bust', 'full', 'large']) expect(files, mood).toContain(`${mood}.${kind}.webp`)
      // A mood with its own loop blinks in it.
      if (!shut.includes(mood) && !files.includes(`${mood}.loop.webp`)) expect(files, mood).toContain(`${mood}.blink.webp`)
    }
    // Nothing left over from a mood that no longer exists.
    for (const file of files) expect(MOODS as readonly string[]).toContain(file.split('.')[0])
  })

  it('keeps every picture light', () => {
    // A loop is a whole performance, loaded only where that mood is animated and large enough.
    // A loop was about 0.9 MB (#900); now about 330 kB: the same performance at the size it is shown, half its frames,
    // every blink frame kept.
    const limit = { bust: 12, full: 24, large: 80, blink: 80, loop: 350 } as const
    for (const file of readdirSync(PICTURES)) {
      const kind = file.split('.')[1] as keyof typeof limit
      expect(statSync(path.join(PICTURES, file)).size / 1024, file).toBeLessThan(limit[kind])
    }
  })

  it('shows its own mood, close up when small and whole when there is room', () => {
    const shown = (mood: MurmiMood, size: number | string) => {
      const svg = render(<Murmi mood={mood} size={size} />).container.querySelector('svg')!
      const images = svg.querySelectorAll('image')
      expect(images).toHaveLength(1)
      return [svg.getAttribute('data-murmi-picture'), images[0].getAttribute('href')]
    }
    for (const mood of MOODS) {
      for (const [size, kind] of [
        [22, 'bust'],
        [36, 'bust'],
        ['var(--murmi-inline)', 'bust'],
        [40, 'full'],
        [72, 'full'],
        ['var(--murmi-state)', 'full'],
        ['var(--murmi-stands)', 'full'],
        [160, 'large'],
        ['var(--murmi-says)', 'large'],
      ] as const) {
        const [picture, href] = shown(mood, size)
        expect(picture, `${mood} ${size}`).toBe(kind)
        expect(href, `${mood} ${size}`).toContain(`${mood}.${kind}`)
      }
    }
  })

  it('is the size it is asked for', () => {
    const { container } = render(<Murmi size={40} />)
    const svg = container.querySelector('svg')!

    expect(svg.getAttribute('width')).toBe('40')
    expect(svg.getAttribute('height')).toBe('40')
  })

  it('lists every mood, and renders each with its name and hidden', () => {
    expect([...MOODS].sort()).toEqual(Object.keys(EVERY_MOOD).sort())
    for (const mood of MOODS) {
      const { container } = render(<Murmi mood={mood} />)
      const svg = container.querySelector('svg')!

      expect(svg.getAttribute('data-murmi')).toBe(mood)
      expect(svg).toHaveAttribute('aria-hidden', 'true')
    }
  })

  it('stands still unless asked to move', () => {
    for (const mood of MOODS) {
      const still = render(<Murmi mood={mood} />).container.querySelector('svg')!
      expect(still).not.toHaveClass('murmi--animated')
      expect(still.hasAttribute('data-murmi-animated')).toBe(false)

      const moving = render(<Murmi mood={mood} animated />).container.querySelector('svg')!
      expect(moving).toHaveClass('murmi--animated')
      expect(moving.hasAttribute('data-murmi-animated')).toBe(true)
      // Its own rendered performance, or a part for the CSS to move; never both.
      const performs = readdirSync(PICTURES).includes(`${mood}.loop.webp`)
      expect(moving.querySelector('.murmi-part') === null, mood).toBe(performs)
    }
  })

  it('stands in its still pose until its performance has arrived, then shows only that', () => {
    const fetched: { src: string; onload: (() => void) | null }[] = []
    vi.stubGlobal(
      'Image',
      class {
        src = ''
        onload: (() => void) | null = null
        constructor() {
          fetched.push(this)
        }
      },
    )
    try {
      for (const mood of ['waving', 'pointing'] as const) {
        const svg = render(<Murmi mood={mood} size={160} animated />).container.querySelector('svg')!
        const hrefs = () => [...svg.querySelectorAll('image')].map((image) => image.getAttribute('href'))
        expect(hrefs()).toHaveLength(1)
        expect(hrefs()[0]).toContain(`${mood}.large`)

        const loop = fetched[fetched.length - 1]
        expect(loop.src).toContain(`${mood}.loop`)
        act(() => loop.onload!())
        expect(hrefs()).toHaveLength(1)
        expect(hrefs()[0]).toContain(`${mood}.loop`)
      }
      // Nothing heavy is fetched for a figure that stands still or is small.
      const before = fetched.length
      render(<Murmi mood="waving" size={160} />)
      render(<Murmi mood="waving" size={32} animated />)
      // Nor for one speaking in a bubble: it breathes and blinks.
      const speaking = render(<MurmiStands mood="pointing" animated />).container.querySelector('svg')!
      expect(speaking.querySelector('.murmi-figure .murmi-blink')).not.toBeNull()
      expect(fetched).toHaveLength(before)
    } finally {
      vi.unstubAllGlobals()
    }
  })

  describe('with data saver on, or on a slow connection (#900)', () => {
    beforeEach(forgetDownloadedLoops)
    const connected = (connection: { saveData?: boolean; effectiveType?: string }) => {
      const listeners: (() => void)[] = []
      const value = { ...connection, addEventListener: (_: string, listener: () => void) => listeners.push(listener), removeEventListener: () => {} }
      Object.defineProperty(navigator, 'connection', { configurable: true, value })
      return { value, change: () => act(() => listeners.forEach((listener) => listener())) }
    }
    const stubImages = () => {
      const fetched: { src: string }[] = []
      vi.stubGlobal(
        'Image',
        class {
          src = ''
          onload: (() => void) | null = null
          constructor() {
            fetched.push(this)
          }
        },
      )
      return fetched
    }

    it.each([{ saveData: true, effectiveType: '4g' }, { effectiveType: '2g' }, { effectiveType: 'slow-2g' }, { effectiveType: '3g' }])('shows only its still picture: %o', (connection) => {
      const fetched = stubImages()
      connected(connection)
      try {
        for (const mood of ['waving', 'pointing'] as const) {
          const svg = render(<Murmi mood={mood} size={160} animated />).container.querySelector('svg')!
          const hrefs = [...svg.querySelectorAll('image')].map((image) => image.getAttribute('href'))
          expect(hrefs).toHaveLength(1)
          expect(hrefs[0]).toContain(`${mood}.large`)
        }
        expect(fetched).toEqual([])
      } finally {
        delete (navigator as { connection?: unknown }).connection
        vi.unstubAllGlobals()
      }
    })

    it('plays again once the connection is fast and data saver is off', () => {
      const fetched = stubImages()
      const { value, change } = connected({ saveData: true, effectiveType: '4g' })
      try {
        render(<Murmi mood="waving" size={160} animated />)
        expect(fetched).toEqual([])
        value.saveData = false
        change()
        expect(fetched.map(({ src }) => src).join()).toContain('waving.loop')
      } finally {
        delete (navigator as { connection?: unknown }).connection
        vi.unstubAllGlobals()
      }
    })

    it('keeps playing a loop already downloaded when the connection gets slower: it decides only what is fetched', () => {
      const fetched = stubImages() as { src: string; onload: (() => void) | null }[]
      const { value, change } = connected({ effectiveType: '4g' })
      try {
        const svg = render(<Murmi mood="pointing" size={160} animated />).container.querySelector('svg')!
        act(() => fetched.find(({ src }) => src.includes('pointing.loop'))!.onload!())
        expect(svg.querySelector('image')!.getAttribute('href')).toContain('pointing.loop')
        value.effectiveType = '2g'
        change()
        expect(svg.querySelector('image')!.getAttribute('href')).toContain('pointing.loop')
      } finally {
        delete (navigator as { connection?: unknown }).connection
        vi.unstubAllGlobals()
      }
    })
  })

  it('blinks only when it moves, is large enough to see, and has its eyes open', () => {
    const blinks = (mood: MurmiMood, size: number, animated: boolean) =>
      render(<Murmi mood={mood} size={size} animated={animated} />).container.querySelectorAll('.murmi-blink').length
    expect(blinks('calm', 72, true)).toBe(1)
    expect(blinks('calm', 72, false)).toBe(0)
    expect(blinks('calm', 28, true)).toBe(0)
    expect(blinks('sleeping', 72, true)).toBe(0)
    expect(blinks('cheering', 72, true)).toBe(0)
  })

  it('turns round on an inner group, keeping its box, its name and its size (#592)', () => {
    for (const mood of MOODS) {
      const right = render(<Murmi mood={mood} size={32} />).container.querySelector('svg')!
      expect(right).toHaveAttribute('data-murmi-facing', 'right')
      expect(right.querySelector(':scope > g')!.hasAttribute('transform')).toBe(false)

      const left = render(<Murmi mood={mood} size={32} facing="left" />).container.querySelector('svg')!
      expect(left).toHaveAttribute('data-murmi-facing', 'left')
      expect(left).toHaveAttribute('data-murmi', mood)
      expect(left).toHaveAttribute('aria-hidden', 'true')
      expect(left.getAttribute('viewBox')).toBe(right.getAttribute('viewBox'))
      expect(left.getAttribute('width')).toBe('32')
      // A mirror across the 76-wide box, on a group of its own: the pose's CSS transforms stay inside it.
      const mirror = left.querySelector(':scope > g')!
      expect(mirror.getAttribute('transform')).toBe('matrix(-1 0 0 1 76 0)')
      expect(mirror.classList.contains('murmi-part')).toBe(false)
    }
  })

  describe('the entrance (#616)', () => {
    const svg = (mood: MurmiMood, size: number | string = 56, props: { animated?: boolean; entrance?: boolean } = {}) =>
      render(<Murmi mood={mood} size={size} {...props} />).container.querySelector('svg')!

    it('entrance: a class and an attribute, a rise group inside the mirror, only when asked', () => {
      for (const mood of MOODS) {
        const still = svg(mood, 40)
        expect(still).not.toHaveClass('murmi--entrance')
        expect(still.hasAttribute('data-murmi-entrance')).toBe(false)
        expect(still.querySelector('.murmi-rise')).toBeNull()

        const entering = svg(mood, 40, { entrance: true })
        expect(entering).toHaveClass('murmi--entrance')
        expect(entering).not.toHaveClass('murmi--animated')
        expect(entering.hasAttribute('data-murmi-entrance')).toBe(true)
        const mirror = entering.querySelector(':scope > g')!
        expect(mirror.querySelector(':scope > .murmi-rise')).not.toBeNull()
      }
      // Facing left still mirrors on the outer group, around the rise.
      const left = svg('letter', 40, { entrance: true })
      expect(left.querySelector(':scope > g > g')).toHaveClass('murmi-rise')
      const mirrored = render(<Murmi mood="letter" size={40} entrance facing="left" />).container.querySelector('svg')!
      expect(mirrored.querySelector(':scope > g')!.getAttribute('transform')).toBe('matrix(-1 0 0 1 76 0)')
    })

    it('entrance runs once: every entrance animation has an iteration count of 1 and fills both ways', () => {
      const animated = rulesFor('.murmi--entrance').filter((rule) => /animation\s*:/.test(rule.body) && !rule.body.includes('none'))
      for (const part of ['rise', 'figure']) {
        expect(animated.some((rule) => rule.selector.endsWith(`.murmi-${part}`)), part).toBe(true)
      }
      for (const rule of animated) {
        expect(rule.body, rule.selector).not.toMatch(/infinite/)
        expect(rule.body, rule.selector).toMatch(/\s1 both;/)
      }
    })

    it('holds still under reduced motion, in its resting pose, for the loop and the entrance alike', () => {
      const reduced = MURMI_CSS.slice(MURMI_CSS.indexOf('@media (prefers-reduced-motion: reduce)'))
      expect(reduced).toMatch(/\.murmi--animated \.murmi-part/)
      expect(reduced).toMatch(/\.murmi--entrance \.murmi-part/)
      expect(reduced).toMatch(/animation:\s*none/)
      // Every part that moves carries murmi-part, so the rule above reaches it.
      for (const mood of MOODS) {
        const entering = svg(mood, 56, { entrance: true })
        for (const part of entering.querySelectorAll('[class*="murmi-"]')) {
          expect(part, part.getAttribute('class') ?? '').toHaveClass('murmi-part')
        }
      }
    })
  })
})
