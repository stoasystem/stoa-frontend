import type { ButtonProps } from '@/components/base/Button'
import { BUBBLE_WAY } from '@/components/base/sizes'

/*
 * The buttons under a Murmi bubble (`MurmiBubble`'s `ways`), one height for
 * the row: the white first choice with its solid edge, and the text second
 * choice with the padding its hover fills. Both 40 high, 15 px; on a touch
 * screen each reaches 44 past what is drawn, and neither grows to the canvas's
 * 48 px floor (`lift="edge"`).
 */
export const WAY_FIRST = {
  variant: 'onSky',
  size: BUBBLE_WAY.size,
  lift: 'edge',
  reach: true,
  style: { paddingInline: BUBBLE_WAY.paddingX },
} as const satisfies Partial<ButtonProps>

export const WAY_TEXT = { variant: 'onSkyText', size: BUBBLE_WAY.size, reach: true } as const satisfies Partial<ButtonProps>
