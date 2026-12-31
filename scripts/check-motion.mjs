#!/usr/bin/env node
/**
 * The motion guard: overlays move through `src/motion`, not through motion
 * each component writes for itself (docs/agents/motion.md, "守卫").
 *
 * It reads `src/` (minus `src/motion`, `src/dev` and tests) and reports:
 *
 *   smil          an SVG `<animate…>` with `repeatCount="indefinite"` in a file
 *                 that never asks about reduced motion: SMIL does not follow
 *                 `prefers-reduced-motion`, so the component has to (#992);
 *   duration      a literal time (`200ms`, `.3s`) in a transition or animation
 *                 -- CSS, an inline style, a Tailwind `duration-200` /
 *                 `delay-[80ms]` -- instead of a `--motion-*` token;
 *   bezier        a `cubic-bezier(...)` written out instead of an `--ease-*`;
 *   keyframes     a new `@keyframes`;
 *   overlay       an overlay animating its own way in or out: an `animation`
 *                 on a CSS rule whose selector names a sheet, dialog, panel,
 *                 popover, menu, listbox, modal or drawer, and in a component
 *                 file that is an overlay (`role="dialog|alertdialog|menu|
 *                 listbox"`, or defines a component whose name holds Sheet,
 *                 Dialog, Panel or Popover) an inline `animation` style, `animate-in` /
 *                 `animate-out`, `animate-[…]` or a custom `animate-*` class;
 *   motion-import an import of a file inside `src/motion` instead of `@/motion`;
 *   animate       `element.animate(...)`, the Web Animations API;
 *   loop          a loop with no reduced-motion version (#971): Tailwind's
 *                 `animate-spin|pulse|ping|bounce`, or an `animate-[…]` whose
 *                 value says `infinite`, without `motion-safe:` anywhere in its
 *                 variants (or a `motion-reduce:animate-none` on the same
 *                 line); an inline style whose `animation` or
 *                 `animationIterationCount` is a string saying `infinite`; and
 *                 a CSS `animation … infinite` that is neither inside
 *                 `@media (prefers-reduced-motion: no-preference)` nor stopped
 *                 again, by the same selector, under
 *                 `@media (prefers-reduced-motion: reduce)` in the same
 *                 stylesheet. Content animation is held to this too: a star
 *                 that breathes still stops breathing. Not seen: an inline
 *                 value built at run time (a variable, a template with `${}`,
 *                 a condition), and a loop set from JS outside a style object.
 *
 * What passes, and why:
 *   - content animation, by name, in CONTENT_ANIMATIONS: Murmi, the attention
 *     effects, the stars breathing, a page's own content changing. Its
 *     `@keyframes` and any `animation` that plays only such names are not
 *     counted, so tuning them is free;
 *   - `var(--x, 3s)`: a token with a fallback is a token;
 *   - the token file itself (`src/styles/brand-tokens.css`) defines the
 *     `--motion-*` and `--ease-*` values, so durations and curves there pass;
 *     so does `src/lib/attention.ts`, the source the `--attn-*` tokens are
 *     generated from and the canvas reads (TOKEN_SOURCES);
 *   - an inline style whose value is an expression (`open ? '…' : undefined`)
 *     is read string by string, so a condition hides no literal time (#992);
 *   - JS numbers (`setTimeout(…, 300)`, a canvas engine's easing function):
 *     too many are not motion, and the star map's engine is all of this;
 *   - `transition` on an overlay that uses tokens: a hover or a chevron would
 *     be caught with it. Rule `keyframes` and `duration` still see most ways in;
 *   - a line under `// motion-ok: <why>` (or `/* motion-ok: <why> *\/`), or
 *     ending in one. The reason is required.
 *
 * What is already there is in `scripts/motion-baseline.json`, keyed by rule,
 * file and the text of the line (not its number, so moving code is free). It
 * may only shrink: a finding not in it fails; an entry no longer found is
 * reported, and `--prune` drops it.
 */
import { readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs'
import { join, posix, relative, sep } from 'node:path'
import { pathToFileURL } from 'node:url'
import { stripComments } from './contrast-guard.mjs'

export const DOC = 'docs/agents/motion.md'
export const BASELINE_FILE = 'scripts/motion-baseline.json'
export const TOKEN_FILE = 'src/styles/brand-tokens.css'
/** Where curves and times are defined rather than used: the token file, and the attention catalogue that feeds its `--attn-*` part. */
export const TOKEN_SOURCES = [TOKEN_FILE, 'src/lib/attention.ts']

export const EXCLUDE = [
  /^src\/motion\//,
  /^src\/dev\//,
  /(^|\/)__tests__\//,
  /\.(test|spec)\.tsx?$/,
  /\.d\.ts$/,
]

/**
 * Animation that is content, not a surface coming or going. `name` is a
 * keyframes name or a RegExp over it; `file` is where its @keyframes live.
 * Add to this list in review, with the reason, rather than to the baseline.
 */
export const CONTENT_ANIMATIONS = [
  { name: /^murmi-/, file: 'src/components/brand/murmi.css', why: '角色动画：Murmi 的表情和动作' },
  { name: /^attn-/, file: 'src/styles/attention.css', why: '提醒动效目录（卡 137），时长在 --attn-*' },
  { name: 'starmap-breathe', file: 'src/features/starmap/starmap.css', why: '星星呼吸' },
  { name: 'sky-breathe', file: 'src/index.css', why: '星空呼吸' },
  { name: 'solar-sway', file: 'src/features/solarSystem/solarSystem.css', why: '行星的常驻摆动' },
  { name: 'solar-reveal', file: 'src/features/solarSystem/solarSystem.css', why: '太阳系第一次出现的揭幕，是页面内容' },
  { name: 'solar-ring-grow', file: 'src/features/solarSystem/solarSystem.css', why: '太阳系第一次出现时轨道长出' },
  { name: 'chapter-fade-in', file: 'src/features/chapter/chapter.css', why: '换题淡入、跳转的减弱动效：内容替换，不是浮层' },
  { name: 'chapter-heart-lost', file: 'src/features/chapter/chapter.css', why: '练习里失去一颗心的反馈' },
  { name: /^ask-guide-ring/, file: 'src/features/ask/askGuide.css', why: '引导时圈出按钮的提醒' },
  { name: /^starmap-subject-/, file: 'src/features/starmap/components/shell137.css', why: '星图换学科：页面内容切换' },
  { name: 'starmap-tree-name-in', file: 'src/features/starmap/starmap.css', why: '星图里名字的淡入' },
]

/** Stylesheets that hold nothing but content animation: their durations, curves and keyframes pass whole. */
export const CONTENT_FILES = [
  { file: 'src/components/brand/murmi.css', why: '角色动画：Murmi 的表情和动作，每个动作自己的节奏' },
  { file: 'src/styles/attention.css', why: '提醒动效目录（卡 137）：呼吸、涟漪、闪光，时长在 --attn-*' },
]

const BUILTIN_TAILWIND_ANIMATIONS = new Set(['spin', 'ping', 'pulse', 'bounce', 'none'])
const OVERLAY_ROLES = /\brole\s*[=:]\s*\{?\s*['"`](dialog|alertdialog|menu|listbox)['"`]/
const OVERLAY_COMPONENT = /\b(?:function|const|let|class)\s+(?=[A-Z])\w*(?:Sheet|Dialog|Panel|Popover)\w*/
const OVERLAY_SELECTOR = /sheet|dialog|popover|panel|menu|listbox|modal|drawer/i
const TIME = /(?<![\w.$-])(?:\d+\.?\d*|\.\d+)m?s\b/g
const BEZIER = /cubic-bezier\s*\(/
const MOTION_OK = /motion-ok:\s*[^\s*/]/
const REDUCED_MEDIA = /prefers-reduced-motion\s*:\s*reduce/
const MOTION_WANTED_MEDIA = /prefers-reduced-motion\s*:\s*no-preference/
/** A variant chain (`md:motion-safe:`, `motion-safe:md:`) that plays only when motion is wanted. */
const MOTION_SAFE = /(^|:)motion-safe:/
const ARBITRARY_LOOP = /(?<![\w-])((?:[\w-]+(?:\[[^\]\s]*\])?:)*)animate-\[([^\]\s]*(?<![A-Za-z0-9-])infinite(?![A-Za-z0-9-])[^\]\s]*)\]/g
const LOOP_CLASS = /(?<![\w-])((?:[\w-]+(?:\[[^\]\s]*\])?:)*)animate-(spin|pulse|ping|bounce)(?![\w-])/g

/** A rule's selector list, each selector with its whitespace collapsed. */
const selectorParts = (selector) => selector.split(',').map((part) => part.trim().replace(/\s+/g, ' ')).filter(Boolean)

const ADVICE = {
  smil: 'SVG 的无限循环（repeatCount="indefinite"）不听 prefers-reduced-motion。组件里读减弱动效（usePrefersReducedMotion），减弱时不渲染这个 <animate…>。',
  duration: '写死的时长。改用 --motion-* 令牌（brand-tokens.css），例如 var(--motion-press)；浮层进退场用 useMotionSurface。',
  bezier: '自定义缓动曲线。改用 --ease-* 令牌（var(--ease-standard) / var(--ease-out) / var(--ease-jump)）。',
  keyframes: '新增 @keyframes。浮层进退场用 @/motion 的 useMotionSurface；确属内容动画（角色、提醒、星星），在 scripts/check-motion.mjs 的 CONTENT_ANIMATIONS 里写名字和理由。',
  overlay: '浮层自己写了进退场动画。改用 @/motion 的 useMotionSurface（对话框直接用 components/ui/dialog）；一定要保留 CSS 进场时传 entrance: false。',
  'motion-import': '直接引了 src/motion 里的文件。只从 @/motion 导入。',
  animate: '直接调用 element.animate()。浮层进退场用 @/motion 的 useMotionSurface；内容动画在这一行加 // motion-ok: <理由>。',
  loop: '循环动画没有减弱版本。Tailwind 写成 motion-safe:animate-spin（旁边要有文字说明状态）；CSS 的 infinite 动画在同一文件的 @media (prefers-reduced-motion: reduce) 里用同一个选择器写 animation: none。',
}

export function isContentAnimation(name) {
  return CONTENT_ANIMATIONS.some((entry) => (typeof entry.name === 'string' ? entry.name === name : entry.name.test(name)))
}

/** Remove `var(...)` (nested), so a token's fallback does not count as a literal. */
function withoutVars(value) {
  let out = value
  for (let previous = ''; previous !== out; ) {
    previous = out
    out = out.replace(/var\([^()]*\)/g, 'TOKEN')
  }
  return out
}

function literalTimes(value) {
  return (withoutVars(value).match(TIME) ?? []).filter((time) => Number.parseFloat(time) !== 0)
}

const CSS_KEYWORDS = new Set([
  'none', 'infinite', 'linear', 'ease', 'ease-in', 'ease-out', 'ease-in-out', 'step-start', 'step-end',
  'normal', 'reverse', 'alternate', 'alternate-reverse', 'forwards', 'backwards', 'both', 'running', 'paused',
  'initial', 'inherit', 'unset', 'revert', 'TOKEN',
])

/** The keyframes names an `animation` / `animation-name` value plays. */
function animationNames(value) {
  const plain = withoutVars(value).replace(/[a-z-]+\([^()]*\)/gi, ' ')
  return plain
    .split(',')
    .map((part) => part.trim().split(/\s+/).find((word) => /^-?[a-z_][\w-]*$/i.test(word) && !CSS_KEYWORDS.has(word)))
    .filter(Boolean)
}

const lineAt = (text, index) => text.slice(0, index).split('\n').length

/** True when the line, or the line above it, carries `motion-ok: <why>`. */
function excused(original, line) {
  const lines = original.split('\n')
  return MOTION_OK.test(lines[line - 1] ?? '') || MOTION_OK.test(lines[line - 2] ?? '')
}

function snippetOf(original, line) {
  return (original.split('\n')[line - 1] ?? '').trim().replace(/\s+/g, ' ').slice(0, 240)
}

/** Declarations of a stylesheet, each with the selector of the rule it is in. */
function cssDeclarations(text) {
  const out = []
  const stack = []
  let buffer = ''
  let start = 0
  const emit = () => {
    const match = /^\s*([\w-]+)\s*:([\s\S]*)$/.exec(buffer)
    if (match) {
      const offset = start + buffer.length - buffer.trimStart().length
      const inKeyframes = stack.some((prelude) => /^@(-\w+-)?keyframes\b/.test(prelude))
      const selector = [...stack].reverse().find((prelude) => !prelude.startsWith('@')) ?? ''
      const reduced = stack.some((prelude) => /^@media\b/.test(prelude) && REDUCED_MEDIA.test(prelude))
      const motionWanted = stack.some((prelude) => /^@media\b/.test(prelude) && MOTION_WANTED_MEDIA.test(prelude))
      out.push({ prop: match[1].toLowerCase(), value: match[2].trim(), index: offset, selector, inKeyframes, reduced, motionWanted })
    }
  }
  for (let i = 0; i < text.length; i += 1) {
    const ch = text[i]
    if (ch === '{') {
      stack.push(buffer.trim())
      buffer = ''
      start = i + 1
    } else if (ch === ';') {
      emit()
      buffer = ''
      start = i + 1
    } else if (ch === '}') {
      emit()
      stack.pop()
      buffer = ''
      start = i + 1
    } else {
      buffer += ch
    }
  }
  return out
}

function scanCss(file, original) {
  if (CONTENT_FILES.some((entry) => entry.file === file)) return []
  const text = stripComments(original, '.css')
  const found = []
  // The key is the whole declaration (or `@keyframes name`), which may span lines.
  const add = (rule, index, detail, snippet) => {
    const line = lineAt(text, index)
    if (!excused(original, line)) found.push({ rule, file, line, detail, text: snippet.replace(/\s+/g, ' ').trim().slice(0, 240) })
  }

  for (const match of text.matchAll(/@(?:-\w+-)?keyframes\s+([\w-]+)/g)) {
    if (!isContentAnimation(match[1])) add('keyframes', match.index, match[1], `@keyframes ${match[1]}`)
  }

  const declarations = cssDeclarations(text)
  // Selectors given an `animation` again under reduced motion: the loops' way out.
  const stoppedWhenReduced = new Set(
    declarations
      .filter((declaration) => declaration.reduced && /^animation(-name)?$/.test(declaration.prop))
      .flatMap((declaration) => selectorParts(declaration.selector)),
  )
  for (const declaration of declarations) {
    if (declaration.inKeyframes) continue
    const { prop, value, index, selector } = declaration
    const isAnimation = prop === 'animation' || prop === 'animation-name'
    if (
      (isAnimation || prop === 'animation-iteration-count') &&
      !declaration.reduced &&
      !declaration.motionWanted &&
      /\binfinite\b/.test(value) &&
      !selectorParts(selector).every((part) => stoppedWhenReduced.has(part))
    ) {
      add('loop', index, 'infinite', `${prop}: ${value}`)
    }
    const names = isAnimation ? animationNames(value) : []
    const contentOnly = isAnimation && names.length > 0 && names.every(isContentAnimation)
    if (contentOnly) continue
    const snippet = `${prop}: ${value}`
    if (!TOKEN_SOURCES.includes(file)) {
      if (/^(transition|animation)(-duration|-delay)?$/.test(prop)) {
        const times = literalTimes(value)
        if (times.length) add('duration', index, times.join(' '), snippet)
      }
      if (BEZIER.test(value)) add('bezier', index, 'cubic-bezier', snippet)
    }
    if (isAnimation && names.length && OVERLAY_SELECTOR.test(selector)) add('overlay', index, names.join(' '), snippet)
  }
  return found
}

function resolvesIntoMotion(file, specifier) {
  let target
  if (specifier.startsWith('@/')) target = `src/${specifier.slice(2)}`
  else if (specifier.startsWith('src/')) target = specifier
  else if (specifier.startsWith('.')) target = posix.normalize(posix.join(posix.dirname(file), specifier))
  else return false
  target = target.replace(/\/$/, '')
  return target.startsWith('src/motion/') && !/^src\/motion\/index(\.tsx?)?$/.test(target)
}

/**
 * The string literals of the expression that starts at `from`, up to the
 * comma, brace, bracket, parenthesis or semicolon that ends it at its own depth.
 */
function stringsOf(text, from) {
  const strings = []
  let depth = 0
  for (let i = from; i < text.length; i += 1) {
    const ch = text[i]
    if (ch === "'" || ch === '"' || ch === '`') {
      let j = i + 1
      while (j < text.length && text[j] !== ch) j += text[j] === '\\' ? 2 : 1
      strings.push(text.slice(i + 1, j))
      i = j
    } else if ('([{'.includes(ch)) depth += 1
    else if (')]}'.includes(ch)) {
      if (depth === 0) break
      depth -= 1
    } else if ((ch === ',' || ch === ';') && depth === 0) break
  }
  return strings
}

function scanScript(file, original) {
  const extension = file.endsWith('.tsx') ? '.tsx' : '.ts'
  const text = stripComments(original, extension)
  const found = []
  const add = (rule, index, detail) => {
    const line = lineAt(text, index)
    if (!excused(original, line)) found.push({ rule, file, line, detail, text: snippetOf(original, line) })
  }

  // Imports, re-exports, dynamic imports and require of a file inside src/motion.
  for (const match of text.matchAll(/(?:\bfrom\s*|\bimport\s*\(?\s*|\brequire\s*\(\s*)(['"])([^'"\n]+)\1/g)) {
    if (resolvesIntoMotion(file, match[2])) add('motion-import', match.index, match[2])
  }

  if (BEZIER.test(text) && !TOKEN_SOURCES.includes(file)) {
    for (const match of text.matchAll(/cubic-bezier\s*\(/g)) add('bezier', match.index, 'cubic-bezier')
  }

  // Inline styles: `transition: '…200ms…'`, `style.animation = '…'`, setProperty('transition', '…').
  const timingProp = '(transition|transitionDuration|transitionDelay|animation|animationDuration|animationDelay|animation-duration|animation-delay|transition-duration|transition-delay)'
  const styleValue = new RegExp(
    `(?:['"]?\\b${timingProp}['"]?\\s*:|\\.style\\.${timingProp}\\s*=|setProperty\\(\\s*['"]${timingProp}['"]\\s*,)\\s*(['"\`])((?:\\\\.|(?!\\4)[^\\\\])*)\\4`,
    'g',
  )
  for (const match of text.matchAll(styleValue)) {
    const times = literalTimes(match[5])
    if (times.length) add('duration', match.index, times.join(' '))
  }
  // The same, when the value is an expression: `transition: open ? 'opacity 300ms' : undefined` (#992).
  const styleExpression = new RegExp(`(?:['"]?\\b${timingProp}['"]?\\s*:|\\.style\\.${timingProp}\\s*=)\\s*(?=[^\\s'"\`])`, 'g')
  for (const match of text.matchAll(styleExpression)) {
    const times = stringsOf(text, match.index + match[0].length).flatMap(literalTimes)
    if (times.length) add('duration', match.index, times.join(' '))
  }

  // SVG's own animation loops for ever and never hears of reduced motion (#992).
  if (!/reducedMotion|ReducedMotion|prefers-reduced-motion/.test(text)) {
    for (const match of text.matchAll(/\brepeatCount\s*=\s*(?:(['"])indefinite\1|\{\s*(['"`])indefinite\2\s*\})/g)) {
      add('smil', match.index, 'repeatCount="indefinite"')
    }
  }

  // Tailwind: duration-200, delay-75, duration-[250ms], animate-[fade_200ms_ease].
  for (const match of text.matchAll(/(?<![\w-])(?:[\w-]+(?:\[[^\]\s]*\])?:)*(duration|delay)-(\d+|\[[^\]\s]+\])(?![\w-])/g)) {
    const value = match[2]
    if (value.startsWith('[') && !literalTimes(value.slice(1, -1).replace(/_/g, ' ')).length) continue
    add('duration', match.index, match[0])
  }
  for (const match of text.matchAll(/(?<![\w-])animate-\[([^\]\s]+)\]/g)) {
    const times = literalTimes(match[1].replace(/_/g, ' '))
    if (times.length) add('duration', match.index, match[0])
  }

  // Web Animations API.
  for (const match of text.matchAll(/\.animate\s*\(\s*[[{\w]/g)) add('animate', match.index, '.animate(')

  // Tailwind's built-in loops, which keep going under reduced motion unless told (#971).
  const lines = text.split('\n')
  const stoppedOnLine = (index) => /(?<![\w-])motion-reduce:animate-none(?![\w-])/.test(lines[lineAt(text, index) - 1] ?? '')
  for (const match of [...text.matchAll(LOOP_CLASS), ...text.matchAll(ARBITRARY_LOOP)]) {
    if (MOTION_SAFE.test(match[1]) || stoppedOnLine(match.index)) continue
    add('loop', match.index, match[0])
  }
  // Inline: a string literal straight after the property; a value built at run time is not read.
  for (const match of text.matchAll(/['"]?\b(animation|animationIterationCount|animation-iteration-count)['"]?\s*:\s*(['"`])((?:\\.|(?!\2)[^\\])*)\2/g)) {
    if (match[2] === '`' && match[3].includes('${')) continue
    if (/\binfinite\b/.test(match[3])) add('loop', match.index, `${match[1]}: ${match[3]}`)
  }

  // An overlay component animating its own way in and out.
  const overlay = OVERLAY_ROLES.test(text) || OVERLAY_COMPONENT.test(text)
  if (overlay) {
    for (const match of text.matchAll(/(?<![\w-])(?:[\w-]+(?:\[[^\]\s]*\])?:)*animate-(in|out|\[[^\]\s]+\]|[a-z][\w-]*)(?![\w-])/g)) {
      const name = match[1]
      if (BUILTIN_TAILWIND_ANIMATIONS.has(name)) continue
      add('overlay', match.index, match[0])
    }
    for (const match of text.matchAll(/['"]?\b(animation|animationName)['"]?\s*:\s*(['"`])((?:\\.|(?!\2)[^\\])*)\2/g)) {
      const names = animationNames(match[3])
      if (names.length && names.every(isContentAnimation)) continue
      if (names.length) add('overlay', match.index, names.join(' '))
    }
  }
  return found
}

/** Findings for one file's source; `file` is its path relative to the repo root, `/`-separated. */
export function scanSource(file, source) {
  const text = source.replace(/\r\n?/g, '\n')
  if (EXCLUDE.some((pattern) => pattern.test(file))) return []
  if (file.endsWith('.css')) return scanCss(file, text)
  if (/\.(ts|tsx|mts|js|jsx|mjs)$/.test(file)) return scanScript(file, text)
  return []
}

function walk(dir) {
  const out = []
  for (const entry of readdirSync(dir)) {
    const path = join(dir, entry)
    if (statSync(path).isDirectory()) out.push(...walk(path))
    else if (/\.(ts|tsx|css)$/.test(path)) out.push(path)
  }
  return out
}

export function scan(root = '.') {
  const findings = []
  for (const path of walk(join(root, 'src'))) {
    const file = relative(root, path).split(sep).join('/')
    findings.push(...scanSource(file, readFileSync(path, 'utf8')))
  }
  return findings
}

export const keyOf = (finding) => `${finding.rule}\u0000${finding.file}\u0000${finding.text}`

/** Baseline entries, grouped: one per rule + file + line text, with how many times it occurs. */
export function toBaseline(findings) {
  const counts = new Map()
  for (const finding of findings) {
    const key = keyOf(finding)
    const entry = counts.get(key) ?? { rule: finding.rule, file: finding.file, text: finding.text, count: 0 }
    entry.count += 1
    counts.set(key, entry)
  }
  return [...counts.values()].sort(
    (a, b) => a.file.localeCompare(b.file) || a.rule.localeCompare(b.rule) || a.text.localeCompare(b.text),
  )
}

/**
 * `added`: findings beyond what the baseline allows for their rule + file + text.
 * `stale`: baseline entries (with how many) no longer found.
 */
export function compare(findings, baselineEntries) {
  const allowed = new Map(baselineEntries.map((entry) => [keyOf(entry), entry.count ?? 1]))
  const seen = new Map()
  const added = []
  for (const finding of findings) {
    const key = keyOf(finding)
    const count = (seen.get(key) ?? 0) + 1
    seen.set(key, count)
    if (count > (allowed.get(key) ?? 0)) added.push(finding)
  }
  const stale = []
  for (const entry of baselineEntries) {
    const missing = (entry.count ?? 1) - (seen.get(keyOf(entry)) ?? 0)
    if (missing > 0) stale.push({ ...entry, count: missing })
  }
  return { added, stale }
}

export function describe(finding) {
  return `  ${finding.file}:${finding.line} [${finding.rule}] ${finding.detail}\n    ${finding.text}\n    → ${ADVICE[finding.rule]}`
}

export function report({ added, stale }) {
  const lines = []
  if (added.length) {
    lines.push(`动效守卫：${added.length} 处新增的零散动效（见 ${DOC} 的「守卫」一节）：`, '')
    for (const finding of added) lines.push(describe(finding))
    lines.push('', '误报：在那一行或上一行加 // motion-ok: <理由>（CSS 用 /* motion-ok: <理由> */）。')
  }
  if (stale.length) {
    if (lines.length) lines.push('')
    lines.push(
      `动效守卫：基线里有 ${stale.length} 条已经不在代码里了，好。运行 node scripts/check-motion.mjs --prune 把它们从 ${BASELINE_FILE} 删掉，守住这块地：`,
    )
    for (const entry of stale) lines.push(`  ${entry.file} [${entry.rule}] ×${entry.count}  ${entry.text}`)
  }
  return lines.join('\n')
}

export function readBaseline(root = '.') {
  return JSON.parse(readFileSync(join(root, BASELINE_FILE), 'utf8'))
}

function writeBaseline(root, baseline, entries) {
  const next = { ...baseline, count: entries.reduce((sum, entry) => sum + entry.count, 0), entries }
  writeFileSync(join(root, BASELINE_FILE), `${JSON.stringify(next, null, 2)}\n`)
}

function main() {
  const args = process.argv.slice(2)
  const prune = args.includes('--prune')
  const root = args.find((arg) => !arg.startsWith('--')) ?? '.'
  try {
    statSync(join(root, 'src'))
  } catch {
    console.error(`no src/ under ${root}: nothing to scan is not a pass`)
    process.exit(1)
  }
  const findings = scan(root)
  const baseline = readBaseline(root)
  const result = compare(findings, baseline.entries)
  const text = report(result)
  if (text) console.log(text)

  if (prune && result.stale.length) {
    // Keep only what is still there; never add.
    const current = new Map(toBaseline(findings).map((entry) => [keyOf(entry), entry.count]))
    const kept = baseline.entries
      .map((entry) => ({ ...entry, count: Math.min(entry.count, current.get(keyOf(entry)) ?? 0) }))
      .filter((entry) => entry.count > 0)
    writeBaseline(root, baseline, kept)
    console.log(`\n已更新 ${BASELINE_FILE}`)
  }
  if (result.added.length) process.exit(1)
  if (!text) console.log(`动效守卫：没有新增的零散动效（基线 ${baseline.count} 处，只减不增）`)
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) main()
