/**
 * Button height to label size (researched against M3, HIG, Fluent, Primer,
 * Polaris, Carbon and Radix: a button is drawn about 2.3-2.9 times its label;
 * one row shares one height; the first choice is told by its look, not its
 * size; a text button keeps its padding; a phone may reach past what is
 * drawn). Murmi's ways on and the star map's tools follow Material 3's common
 * button exactly (material-web's filled- and text-button tokens): 40 high, a
 * 14 px label on 20 at weight 500, filled 24 each side, text 12, an 18 px
 * icon 8 before the label; and reach 44 on a touch screen through an
 * invisible ::before rather than a bigger drawn button.
 */
import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { Button, TOUCH_REACH } from '@/components/base/Button'
import { BUTTON_SIZES, M3_COMMON_BUTTON, NUNITO, OPTICAL_PAD_TOP, TEXT_BUTTON_PADDING_X } from '@/components/base/sizes'
import { FIND_BUTTON } from '@/features/starmap/components/ConstellationSearch'
import { WAY_FIRST, WAY_TEXT } from '@/features/starmap/components/bubbleWays'

describe("Material 3's common button", () => {
  it('is material-web\'s numbers, written out again', () => {
    expect(M3_COMMON_BUTTON).toEqual({
      height: 40,
      fontSize: 14,
      lineHeight: 20,
      fontWeight: 500,
      filledPaddingX: 24,
      textPaddingX: 12,
      iconPaddingX: 16,
      icon: 18,
      gap: 8,
    })
    expect(TEXT_BUTTON_PADDING_X).toBe(12)
  })

  it('draws a button 2.3-2.9 times its label, as the regular step does', () => {
    for (const { height, fontSize } of [M3_COMMON_BUTTON, BUTTON_SIZES.regular]) {
      expect(height / fontSize).toBeGreaterThanOrEqual(2.3)
      expect(height / fontSize).toBeLessThanOrEqual(2.9)
    }
  })
})

describe("Murmi's ways on (the buttons under a bubble)", () => {
  it('the white first choice: filled, 40 high, 14 px on 20 at 500, 24 each side, its solid edge, and no 48 px floor', () => {
    render(<Button {...WAY_FIRST}>Show me the next star</Button>)
    const button = screen.getByRole('button')
    expect(button).toHaveStyle({ height: '40px', fontSize: '14px', lineHeight: '20px', fontWeight: '500', paddingInline: '24px' })
    expect(button.style.minHeight).toBe('')
    expect(button).toHaveAttribute('data-variant', 'onSky')
    expect(button).toHaveAttribute('data-lift', 'edge')
    expect(button.className).toContain('shadow-[0_var(--press-depth)_0_var(--on-sky-button-edge)]')
  })

  it('the text second choice: the same height and label, 12 each side for its hover to fill', () => {
    render(<Button {...WAY_TEXT}>Got it</Button>)
    const button = screen.getByRole('button')
    expect(button).toHaveStyle({ height: '40px', fontSize: '14px', lineHeight: '20px', fontWeight: '500', paddingInline: '12px' })
    expect(button.className).toContain('bg-transparent')
    expect(button.className).toContain('hover:bg-[color-mix(in_srgb,var(--on-sky-plain)_12%,transparent)]')
  })

  it('both reach 44 on a touch screen only, past what is drawn', () => {
    for (const way of [WAY_FIRST, WAY_TEXT]) {
      const { unmount } = render(<Button {...way}>Way</Button>)
      const button = screen.getByRole('button')
      expect(button).toHaveAttribute('data-reach', 'true')
      expect(button.style.getPropertyValue('--touch-reach')).toBe('2px')
      for (const name of TOUCH_REACH.split(' ')) expect(button.className).toContain(name)
      expect(button.className.split(/\s+/).filter((name) => name.includes('before:') && !name.startsWith('pointer-coarse:'))).toEqual([])
      unmount()
    }
  })

  it('a lifted button without "edge" keeps the canvas floor', () => {
    render(
      <Button lift variant="onSky">
        Continue
      </Button>,
    )
    expect(screen.getByRole('button').style.minHeight).toBe('var(--control-h-roomy)')
  })
})

describe("the star map's tools", () => {
  it('are drawn 40 and reach 44 on a touch screen', () => {
    const names = FIND_BUTTON.split(/\s+/)
    expect(names).toContain('size-10')
    expect(names).toContain('[--touch-reach:2px]')
    expect(names).toContain("pointer-coarse:before:content-['']")
  })
})

describe("the bubble's row", () => {
  it('keeps 8 between its buttons, in a row or stacked', async () => {
    const { readFile } = await import('node:fs/promises')
    const source = await readFile('src/features/starmap/components/MurmiBubble.tsx', 'utf8')
    const ways = /data-bubble-ways=[\s\S]*?className=\{cn\('([^']*)'/.exec(source)?.[1] ?? ''
    expect(ways.split(/\s+/)).toContain('gap-2')
  })
})

describe('the label sits in the middle of the face, not of the font box', () => {
  /** Where the capitals and the baseline fall in a centred box `height` high, a `size` px label with `pad` on top. */
  function ink(height: number, size: number, pad: number) {
    const line = 24
    const lineTop = pad + (height - pad - line) / 2
    const baseline = lineTop + (line - (NUNITO.ascent + NUNITO.descent) * size) / 2 + NUNITO.ascent * size
    return { above: baseline - NUNITO.cap * size, below: height - baseline }
  }

  it('lowers every button\'s label by Nunito\'s offset, so capitals and baseline are as far from the top as from the bottom', () => {
    expect(OPTICAL_PAD_TOP).toBe('0.062em')
    // Without it the capitals were 14.1 from the top and the baseline 15.1 from the bottom at 15 px.
    const before = ink(40, 15, 0)
    expect(before.below - before.above).toBeCloseTo(0.93, 1)
    const after = ink(40, 15, 0.062 * 15)
    expect(Math.abs(after.below - after.above)).toBeLessThan(0.05)

    render(
      <Button variant="onSky" lift="edge">
        Continue
      </Button>,
    )
    expect(screen.getByRole('button', { name: 'Continue' }).style.paddingBlockStart).toBe('0.062em')
    // An icon beside it is taken back up by as much, so it stays in the face's middle.
    expect(screen.getByRole('button', { name: 'Continue' }).className).toContain(`[&>svg]:mt-[-${OPTICAL_PAD_TOP}]`)
  })
})
