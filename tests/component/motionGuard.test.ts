/**
 * The motion guard (scripts/check-motion.mjs, docs/agents/motion.md): overlays
 * move through `src/motion`. Each rule is poisoned here once, each thing that
 * must pass is shown to pass, and the real `src/` is held to the baseline.
 */
import { describe, expect, it } from 'vitest'
import {
  CONTENT_ANIMATIONS,
  compare,
  readBaseline,
  report,
  scan,
  scanSource,
  toBaseline,
} from '../../scripts/check-motion.mjs'

const rules = (file: string, source: string) => scanSource(file, source).map((finding) => finding.rule)

describe('what the guard stops', () => {
  it.each([
    ['a literal transition time in CSS', 'src/features/x/x.css', '.a { transition: opacity 200ms ease; }', ['duration']],
    ['a literal animation delay in CSS', 'src/features/x/x.css', '.a { animation-delay: .3s }', ['duration']],
    ['a declaration across lines', 'src/x.css', '.a {\n  transition:\n    transform 180ms;\n}', ['duration']],
    ['a custom curve in CSS', 'src/x.css', '.a { transition: opacity var(--motion-press) cubic-bezier(0.1, 0.7, 0.1, 1) }', ['bezier']],
    ['a custom curve in a TS string', 'src/lib/x.ts', "const ease = 'cubic-bezier(0.2, 0.8, 0.2, 1)'", ['bezier']],
    ['a Tailwind duration', 'src/components/x.tsx', '<p className="transition-opacity duration-300" />', ['duration']],
    ['a Tailwind delay behind a variant', 'src/components/x.tsx', '<p className="md:delay-150" />', ['duration']],
    ['a Tailwind arbitrary time', 'src/components/x.tsx', '<p className="duration-[250ms]" />', ['duration']],
    ['a Tailwind arbitrary animation with a time', 'src/components/x.tsx', '<p className="animate-[ping_1s_linear]" />', ['duration']],
    ['an inline transition style', 'src/components/x.tsx', "<p style={{ transition: 'opacity 200ms ease' }} />", ['duration']],
    ['a style assignment', 'src/lib/x.ts', "el.style.transitionDuration = '120ms'", ['duration']],
    ['setProperty', 'src/lib/x.ts', "el.style.setProperty('animation-duration', `${slow}ms 2s`)", ['duration']],
    ['a new @keyframes', 'src/features/x/x.css', '@keyframes sheet-up { from { transform: translateY(100%) } }', ['keyframes']],
    [
      'an overlay rule playing an animation',
      'src/features/x/x.css',
      '[data-sheet] { animation: ask-fade-in var(--motion-sheet) var(--ease-standard) }',
      ['overlay'],
    ],
    ['a dialog with Tailwind enter classes', 'src/components/x.tsx', '<div role="dialog" className="data-[state=open]:animate-in fade-in-0" />', ['overlay']],
    [
      'a Sheet component with its own animation',
      'src/features/x/NoteSheet.tsx',
      "export function NoteSheet() { return <section style={{ animation: 'note-up var(--motion-sheet)' }} /> }",
      ['overlay'],
    ],
    [
      'a component whose name only holds Dialog',
      'src/components/ui/x.tsx',
      "export const DialogContent = () => <div className='data-[state=closed]:animate-out' />",
      ['overlay'],
    ],
    ['a menu with a custom animate class', 'src/components/x.tsx', '<ul role="menu" className="animate-drop" />', ['overlay']],
    ['an import inside src/motion by alias', 'src/features/x/x.tsx', "import { MOTION_ROLES } from '@/motion/roles'", ['motion-import']],
    ['a relative import inside src/motion', 'src/features/x/x.tsx', "import { spring } from '../../motion/progress'", ['motion-import']],
    ['a dynamic import inside src/motion', 'src/features/x/x.ts', "const m = await import('@/motion/surfaceEngine')", ['motion-import']],
    [
      'the Web Animations API',
      'src/features/x/useX.ts',
      'el.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 280 })',
      ['animate'],
    ],
  ])('stops %s', (_form, file, source, expected) => {
    expect(rules(file, source)).toEqual(expected)
  })

  it('names the line, why, what to use and where to read', () => {
    const [finding] = scanSource('src/x.css', '.a {}\n\n.b { transition: opacity 200ms }')
    expect(finding).toMatchObject({ rule: 'duration', file: 'src/x.css', line: 3, text: 'transition: opacity 200ms' })
    const text = report({ added: [finding], stale: [] })
    expect(text).toContain('src/x.css:3')
    expect(text).toContain('--motion-*')
    expect(text).toContain('docs/agents/motion.md')
  })
})

describe('what the guard lets through', () => {
  it.each([
    ['token timings', 'src/x.css', '.a { transition: opacity var(--motion-press) var(--ease-out) }'],
    [
      'a token with a literal fallback',
      'src/x.css',
      '.a { animation: sky-breathe var(--breathe-duration, 3.2s) ease-in-out infinite }\n@media (prefers-reduced-motion: reduce) { .a { animation: none } }',
    ],
    ['a zero delay', 'src/x.css', '.a { transition: opacity var(--motion-press) 0s }'],
    ['a calc of tokens', 'src/x.css', '.a { animation: solar-ring-grow calc(2 * var(--motion-jump)) var(--ease-standard) both }'],
    ['the token file', 'src/styles/brand-tokens.css', ':root { --motion-press: 120ms; --ease-out: cubic-bezier(0, 0, 0.58, 1); }'],
    ['comments', 'src/x.css', '/* transition: opacity 200ms cubic-bezier(1,0,0,1); @keyframes x {} */ .a {}'],
    ['TS comments', 'src/x.ts', '// 560 ms cubic-bezier(.3,.8,.2,1)\n/* el.animate([]) */ const a = 1'],
    ['a content @keyframes on the list', 'src/features/starmap/starmap.css', '@keyframes starmap-breathe { 50% { opacity: .5 } }'],
    [
      'a content animation with its own time',
      'src/features/starmap/starmap.css',
      '.star { animation: starmap-breathe 3.4s ease-in-out infinite }\n@media (prefers-reduced-motion: reduce) { .star { animation: none } }',
    ],
    ['Murmi, whole file', 'src/components/brand/murmi.css', '@keyframes murmi-new { to { opacity: 0 } } .m { animation: murmi-new 0.55s cubic-bezier(0.3, 1.5, 0.6, 1) }'],
    ['the attention file, whole', 'src/styles/attention.css', '@keyframes attn-new { to { opacity: 0 } }'],
    ['a token Tailwind duration', 'src/components/x.tsx', '<p className="transition-colors duration-[var(--motion-press)] ease-out" />'],
    ['built-in Tailwind loops in a dialog, motion-safe', 'src/components/x.tsx', '<div role="dialog"><i className="motion-safe:animate-spin" /><i className="motion-safe:animate-pulse" /></div>'],
    ['a canvas engine easing in numbers', 'src/features/starmap/engine/e.ts', 'const ease = cubicBezier(0.3, 0.8, 0.2, 1); setTimeout(go, 300)'],
    ['a regex that reads cubic-bezier', 'src/features/starmap/render/r.ts', 'const n = /cubic-bezier\\(([^)]+)\\)/.exec(css)'],
    ['a cursor value', 'src/features/starmap/render/r.ts', "canvas.style.cursor = 'zoom-out'"],
    ['the motion layer by its door', 'src/features/x/x.tsx', "import { useMotionSurface } from '@/motion'"],
    ['the starmap motion policy', 'src/features/x/x.tsx', "import { usePrefersReducedMotion } from '@/features/starmap/motion/usePrefersReducedMotion'"],
    ['transition on an overlay with tokens', 'src/features/x/Panel.tsx', '<div role="dialog" className="transition-opacity duration-[var(--motion-press)]" />'],
    ['a style change with no motion', 'src/features/starmap/starmap.css', '.star { fill: var(--gold); opacity: .8; transform: scale(1.2) }'],
    ['an excused line', 'src/lib/x.ts', "// motion-ok: a star's flourish, not a surface\nel.animate([{ opacity: 0 }], 300)"],
    ['an excused CSS line', 'src/x.css', '.a { transition: opacity 90ms; /* motion-ok: matches the video frame */ }'],
    ['src/motion itself', 'src/motion/surfaceEngine.ts', "el.animate([], 200); const e = 'cubic-bezier(0,0,1,1)'"],
    ['the dev gallery', 'src/dev/gallery.tsx', '<p className="duration-700 animate-in" role="dialog" />'],
    ['tests', 'src/features/x/x.test.tsx', '<p className="duration-700" />'],
  ])('passes %s', (_form, file, source) => {
    expect(scanSource(file, source)).toEqual([])
  })

  it('needs a reason after motion-ok', () => {
    expect(rules('src/x.css', '.a { transition: opacity 90ms; /* motion-ok: */ }')).toEqual(['duration'])
  })

  it('reads Windows line endings like any other', () => {
    expect(scanSource('src/x.css', '.a {}\r\n.b { transition: opacity 200ms }')[0]).toMatchObject({ line: 2 })
  })
})

// #971: with "reduce motion" on, the classroom's speaking bars and waiting dot
// and a few spinners kept looping. A loop needs its reduced version.
describe('loops have a reduced-motion version', () => {
  it.each([
    ['a Tailwind spin', 'src/pages/x.tsx', '<Loader2 className="h-4 w-4 animate-spin" />'],
    ['a Tailwind pulse in a cn() condition', 'src/features/x/x.tsx', "cn('dot', waiting && 'animate-pulse')"],
    ['a Tailwind ping behind another variant', 'src/components/x.tsx', '<i className="md:animate-ping" />'],
    ['a Tailwind bounce in a prop', 'src/pages/x.tsx', "<Card iconClassName={busy ? 'animate-bounce' : undefined} />"],
    ['an infinite CSS animation with no reduced rule', 'src/features/x/x.css', '.dot { animation: attn-spin var(--attn-sun-period) linear infinite; }'],
    [
      'an infinite CSS animation whose reduced rule names another selector',
      'src/features/x/x.css',
      '.dot { animation: attn-spin var(--attn-sun-period) linear infinite; }\n@media (prefers-reduced-motion: reduce) { .ring { animation: none } }',
    ],
    // Review of #1023: an arbitrary Tailwind animation and an inline style loop too.
    ['an infinite arbitrary Tailwind animation', 'src/pages/x.tsx', '<i className="animate-[attn-spin_var(--attn-sun-period)_linear_infinite]" />'],
    ['an infinite inline animation', 'src/pages/x.tsx', "<i style={{ animation: 'attn-spin var(--attn-sun-period) linear infinite' }} />"],
    ['an inline iteration count of infinite', 'src/pages/x.tsx', "<i style={{ animationIterationCount: 'infinite' }} />"],
  ])('stops %s', (_form, file, source) => {
    expect(rules(file, source)).toEqual(['loop'])
  })

  it.each([
    ['motion-safe', 'src/pages/x.tsx', '<Loader2 className="h-4 w-4 motion-safe:animate-spin" />'],
    ['motion-safe behind another variant', 'src/pages/x.tsx', '<i className="md:motion-safe:animate-ping" />'],
    ['motion-reduce:animate-none beside it', 'src/pages/x.tsx', '<i className="animate-spin motion-reduce:animate-none" />'],
    ['animate-none', 'src/pages/x.tsx', '<i className="animate-none" />'],
    [
      'an infinite CSS animation stopped under reduced motion',
      'src/features/x/x.css',
      '.a .dot,\n.b { animation: attn-spin var(--attn-sun-period) linear infinite; }\n@media (prefers-reduced-motion: reduce) {\n  .a .dot,\n  .b { animation: none; }\n}',
    ],
    ['a CSS animation that ends', 'src/features/x/x.css', '.dot { animation: attn-pop var(--attn-pop-period) both; }'],
    ['an excused loop', 'src/pages/x.tsx', '// motion-ok: the recording light must blink\n<i className="animate-pulse" />'],
    // Review of #1023: other ways of saying "only when motion is wanted".
    ['motion-safe before another variant', 'src/pages/x.tsx', '<i className="motion-safe:md:animate-spin" />'],
    [
      'an infinite CSS animation only under no-preference',
      'src/features/x/x.css',
      '@media (prefers-reduced-motion: no-preference) {\n  .dot { animation: attn-spin var(--attn-sun-period) linear infinite; }\n}',
    ],
    ['a motion-safe arbitrary Tailwind animation', 'src/pages/x.tsx', '<i className="motion-safe:animate-[attn-spin_var(--attn-sun-period)_linear_infinite]" />'],
    ['an inline animation that ends', 'src/pages/x.tsx', "<i style={{ animation: 'attn-pop var(--attn-pop-period) both' }} />"],
  ])('passes %s', (_form, file, source) => {
    expect(scanSource(file, source)).toEqual([])
  })

  it('says what to write instead', () => {
    const [finding] = scanSource('src/pages/x.tsx', '<i className="animate-spin" />')
    expect(report({ added: [finding], stale: [] })).toContain('motion-safe:')
  })
})

describe('the baseline: by file and content, may only shrink', () => {
  const before = 'src/features/x/x.css'
  const old = '.a { transition: opacity 200ms }\n'
  const baseline = toBaseline(scanSource(before, old))

  it('does not care where the line moved', () => {
    const moved = `.z { color: red }\n\n\n${old}`
    expect(compare(scanSource(before, moved), baseline)).toEqual({ added: [], stale: [] })
  })

  it('stops a second copy of a baselined line', () => {
    const { added } = compare(scanSource(before, old + old), baseline)
    expect(added).toHaveLength(1)
  })

  it('stops a change to a baselined line', () => {
    const { added, stale } = compare(scanSource(before, '.a { transition: opacity 260ms }\n'), baseline)
    expect(added.map((finding) => finding.text)).toEqual(['transition: opacity 260ms'])
    expect(stale).toHaveLength(1)
  })

  it('says to update the baseline when one goes away', () => {
    const result = compare(scanSource(before, '.a { transition: opacity var(--motion-press) }\n'), baseline)
    expect(result.added).toEqual([])
    expect(result.stale).toEqual([{ rule: 'duration', file: before, text: 'transition: opacity 200ms', count: 1 }])
    expect(report(result)).toContain('--prune')
  })
})

describe('src/ against scripts/motion-baseline.json', () => {
  const baseline = readBaseline('.')
  const result = compare(scan('.'), baseline.entries)

  it('has no motion added outside src/motion', () => {
    expect(result.added, report({ added: result.added, stale: [] })).toEqual([])
  })

  it('keeps its count honest', () => {
    expect(baseline.count).toBe(baseline.entries.reduce((sum, entry) => sum + entry.count, 0))
  })

  it('is told when it can shrink', () => {
    if (result.stale.length) console.warn(report({ added: [], stale: result.stale }))
  })
})

// #992: two ways in the guard did not see, and the baseline settled.
describe('the gaps #992 found', () => {
  it.each([
    ['a transition behind a condition', 'src/features/x/x.tsx', "<p style={{ transition: open ? 'opacity 300ms' : undefined }} />", ['duration']],
    ['a transition in the else branch', 'src/features/x/x.tsx', "<p style={{ opacity, transition: open ? 'none' : 'opacity 300ms, transform 300ms' }} />", ['duration']],
    ['an animation behind a logical and', 'src/features/x/x.tsx', "const style = { animation: busy && 'x 200ms linear' }", ['duration']],
    ['a ternary across lines', 'src/features/x/x.tsx', "const style = {\n  transition: open\n    ? 'opacity 300ms'\n    : undefined,\n}", ['duration']],
    ['an endless SVG animateMotion', 'src/features/x/Route.tsx', '<circle r={3}><animateMotion dur="3s" repeatCount="indefinite" path={d} /></circle>', ['smil']],
    ['an endless SVG animate in braces', 'src/features/x/Route.tsx', "<animate attributeName=\"opacity\" dur=\"2s\" repeatCount={'indefinite'} />", ['smil']],
  ])('stops %s', (_form, file, source, expected) => {
    expect(rules(file, source)).toEqual(expected)
  })

  it.each([
    ['a conditional transition with tokens', 'src/features/x/x.tsx', "<p style={{ transition: open ? 'opacity var(--motion-press)' : undefined }} />"],
    ['a numeric style beside it', 'src/features/x/x.tsx', "<p style={{ transition: open ? 'none' : undefined, width: 300 }} />"],
    ['an SVG animation that plays once', 'src/features/x/Route.tsx', '<animateMotion dur="3s" repeatCount="1" fill="freeze" path={d} />'],
    [
      'an endless SVG animation in a file that stops it under reduced motion',
      'src/features/x/Route.tsx',
      'const still = usePrefersReducedMotion()\n{!still && <animateMotion dur="3s" repeatCount="indefinite" path={d} />}',
    ],
    ['an excused SVG loop', 'src/features/x/Route.tsx', '{/* motion-ok: a demo recording, never shown to students */}\n<animate repeatCount="indefinite" />'],
    ['the attention source of the --attn-* curves', 'src/lib/attention.ts', "const EASE_OUT_FAST = 'cubic-bezier(0.2, 0.6, 0.3, 1)'"],
  ])('passes %s', (_form, file, source) => {
    expect(scanSource(file, source)).toEqual([])
  })

  it('keeps no keyframes that nothing plays', () => {
    const listed = CONTENT_ANIMATIONS.map((entry) => String(entry.name))
    expect(listed).not.toContain('blink')
    expect(listed).not.toContain('constellation-pulse')
  })
})
