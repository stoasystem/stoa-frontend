/**
 * Every dimension on the canvas board "Design language · Sizes"
 * (https://claude.ai/artifact/XTHszGBU78LNmon3uJjMNk), in CSS pixels, so
 * nothing is eyeballed twice. The base components read their dimensions from
 * here; tests/component/baseComponentSizes.test.tsx holds each one against the
 * board's own numbers, written out again, so a change here goes red there.
 *
 * Touch targets never fall under 44 on a phone; the visible control may be
 * smaller (the board's own rule).
 */

/**
 * Buttons: three sizes. Weight 600 throughout. Radius 12 at every size, as
 * ui/button draws it (--r-control); the board's 10 / 8 gave way to the build
 * (user, 2026-10-13, #122).
 */
export const BUTTON_SIZES = {
  /** Phone primary, practice. */
  large: { height: 50, fontSize: 17, paddingX: 24, radius: 12 },
  /** The default. */
  regular: { height: 40, fontSize: 15, paddingX: 18, radius: 12 },
  /** Chips, in-card. */
  small: { height: 32, fontSize: 13, paddingX: 12, radius: 12 },
} as const

/**
 * Material 3's common button, as material-web's tokens draw it
 * (_md-comp-filled-button.scss, _md-comp-text-button.scss): 40 high, the label
 * Label Large (14 px on a 20 px line, weight 500), a filled button 24 each
 * side, a text button 12, an icon 18 with 8 before the label. Murmi's ways on
 * and the star map's tools are drawn to it; a phone reaches 44 past it
 * (`TOUCH_TARGET`, Button's `reach`).
 */
export const M3_COMMON_BUTTON = {
  height: 40,
  fontSize: 14,
  lineHeight: 20,
  fontWeight: 500,
  filledPaddingX: 24,
  textPaddingX: 12,
  /** A pill with a leading icon (the map's Search and Constellations): 16 each side. */
  iconPaddingX: 16,
  icon: 18,
  gap: 8,
} as const

/**
 * Nunito's vertical metrics, in em (measured from the face: ascent 1.016,
 * descent 0.359, cap height 0.719). A line box centres ascent + descent, so
 * the capitals sit (cap − ascent + descent) / 2 = 0.031 em above the middle:
 * half a pixel at 15 px, and a label reads high on its button.
 */
export const NUNITO = { ascent: 1.016, descent: 0.359, cap: 0.719 } as const

/**
 * What a button adds over its label to centre the ink -- capitals to baseline
 * -- in its face rather than the font's box: twice that offset, since a
 * centred box moves by half its padding. In em, so it holds at any size.
 */
export const OPTICAL_PAD_TOP = `${+(NUNITO.cap - NUNITO.ascent + NUNITO.descent).toFixed(3)}em`

/** The golden ratio, φ. */
export const PHI = (1 + Math.sqrt(5)) / 2

/** The nearest multiple of `step` (4: the spacing grid). */
const onGrid = (value: number, step = 4) => Math.round(value / step) * step

/**
 * A chapter's "Continue ›" in the golden ratio (card 136 follow-ups: "the
 * text and the empty space inside the button should follow φ").
 *
 * - The label is 15 px on a line of 15 × φ = 24.3 → 24.
 * - The button is 15 × φ² = 39.3 high, 40 on the 4 px grid (M3's common
 *   button height too). Up and down it is golden already: the 24 line is
 *   24 / 40 = 0.6 of it, ≈ 1/φ = 0.618.
 * - Across, it is sized from its own content -- the label, 8, the 18 px
 *   chevron: the button is that × φ, so the content takes 1/φ (61.8%) of it
 *   and the room left is split evenly either side (`goldenPaddingX`). Not
 *   the card's width: a wide card no longer makes a wide, empty button.
 * - The row it stands in is the card's padding ÷ φ under the card's words:
 *   12 / φ = 7.4, 8 on the grid.
 */
export const GOLDEN_BUTTON = {
  label: 15,
  lineHeight: Math.round(15 * PHI),
  height: onGrid(15 * PHI * PHI),
  icon: M3_COMMON_BUTTON.icon,
  gap: M3_COMMON_BUTTON.gap,
  gapAbove: onGrid(12 / PHI),
} as const

/** Each side's padding for content `content` px wide: the button is content × φ, the rest split evenly. */
export const goldenPaddingX = (content: number) => (content * (PHI - 1)) / 2

/** The sky's text button (`onSkyText`): M3's text button padding, which its hover fills. */
export const TEXT_BUTTON_PADDING_X = M3_COMMON_BUTTON.textPaddingX

/** Icon buttons: box -> glyph. Round, no border, always a label. */
export const ICON_BUTTON_SIZES = {
  24: 14,
  28: 16,
  30: 18,
  32: 20,
  34: 20,
  36: 22,
} as const

/** Avatars: diameter -> initials font size. */
export const AVATAR_SIZES = {
  16: 11,
  26: 11,
  28: 11,
  30: 12,
  36: 15,
  44: 19,
  60: 27,
} as const

/** Icons: stroke 1.6, round caps, 24 grid. */
export const ICON = {
  stroke: 1.6,
  inline: 12,
  chip: 14,
  rowTrailing: 16,
  rowLeading: 18,
  button: 20,
  toolbar: 22,
} as const

/** Sizes: "Touch targets never fall under 44 on phone; the visible control may be smaller." */
export const TOUCH_TARGET = 44

/**
 * Top bar (Sizes: "Logo 30 h · bell 36 · avatar 30 · gap 6 · side padding 20"); a 1 px separator under it.
 * The logo is the website's SVG at 48 (phone 40): it draws 37 x 75 (phone 31 x 62), half
 * again the 25 x 44 (21 x 38) the old 30 (26) high PNG drew.
 */
export const TOP_BAR = { height: 56, logo: 48, bell: 36, avatar: 30, gap: 6, paddingX: 20, border: 1 } as const

/** Phone top bar (Placement: "44 below a 54 safe area · 16 / 8 from edges"). */
export const TOP_BAR_PHONE = {
  height: 44,
  logo: 40,
  bell: 36,
  avatar: 28,
  gap: 2,
  paddingLeft: 16,
  paddingRight: 8,
} as const

/** Segmented control. Navigation 30 (text 14); filters 28. */
export const SEGMENTED = {
  nav: { height: 30, fontSize: 14 },
  filter: { height: 28, fontSize: 14 },
  itemPaddingX: 12,
  trackPadding: 2,
  trackRadius: 9,
  itemRadius: 7,
} as const

/** Search field: 36 by default, 32 in toolbars, 38 on a page; magnifier 18. */
export const SEARCH_FIELD = {
  toolbar: 32,
  default: 36,
  page: 38,
  radius: 10,
  glyph: 18,
  paddingX: 12,
  fontSize: 15,
} as const

/** Text field: the page search field's measure (38, radius 10, 12 inside, text 15), as a fill. */
export const TEXT_FIELD = { height: 38, radius: 10, paddingX: 12, fontSize: 15 } as const

/** List rows: 52; 48 in settings; 56 with a subtitle; 60-64 with an avatar. */
export const ROW = {
  settings: 48,
  default: 52,
  subtitle: 56,
  avatar: 64,
  groupRadius: 12,
  paddingX: 16,
  paddingY: 12,
  gap: 14,
  /** Leading icon tile. */
  tile: 32,
  tileRadius: 9,
  /** Leading avatar in a 64 row. */
  avatar36: 36,
} as const

/** Status pill: 22 high, text 12/600, pad 9. No borders, no icons. */
export const PILL = { height: 22, radius: 11, fontSize: 12, fontWeight: 600, paddingX: 9 } as const

/** Toggle: 26 x 44, knob 22. */
export const TOGGLE = { height: 26, width: 44, radius: 13, knob: 22 } as const

/** Progress: 4 high, the track is the fill colour. */
export const PROGRESS = { height: 4, radius: 4 } as const

/** Composer: docked 46 (radius 22-24), full ~150 (radius 18). */
export const COMPOSER = {
  docked: { height: 46, radius: 23, textarea: 32, attach: 32, attachGlyph: 20, send: 32, sendGlyph: 18 },
  full: { minHeight: 150, radius: 18, textarea: 78, footer: 32, attach: 32, attachGlyph: 20, send: 32, sendGlyph: 18 },
} as const

/** Account menu (Components: Account menu). */
export const ACCOUNT_MENU = { width: 260, item: 34, itemRadius: 7, glyph: 17 } as const

/** Admin source list (Teacher · Parent · Admin row, Admin board). */
export const SOURCE_LIST = { width: 240, item: 34, itemRadius: 8, glyph: 18 } as const
