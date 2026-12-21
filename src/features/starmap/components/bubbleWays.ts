import type { ButtonProps } from '@/components/base/Button'
import { M3_COMMON_BUTTON as M3 } from '@/components/base/sizes'

/*
 * The buttons under a Murmi bubble (`MurmiBubble`'s `ways`), Material 3's
 * common button (`M3_COMMON_BUTTON`): one 40 px height for the row, the label
 * 14 px; the white first choice filled, with its solid edge, 24 each side; the
 * text second choice 12 each side, the padding its hover fills. On a touch
 * screen each reaches 44 past what is drawn, and neither grows to the canvas's
 * 48 px floor (`lift="edge"`). The row keeps 8 between them.
 */
const LABEL = { fontSize: M3.fontSize, lineHeight: `${M3.lineHeight}px`, fontWeight: M3.fontWeight }

export const WAY_FIRST = {
  variant: 'onSky',
  size: 'regular',
  lift: 'edge',
  reach: true,
  style: { ...LABEL, height: M3.height, paddingInline: M3.filledPaddingX },
} as const satisfies Partial<ButtonProps>

export const WAY_TEXT = {
  variant: 'onSkyText',
  size: 'regular',
  reach: true,
  style: { ...LABEL, height: M3.height },
} as const satisfies Partial<ButtonProps>
