export type MotionRule = 'duration' | 'bezier' | 'keyframes' | 'overlay' | 'motion-import' | 'animate'
export type MotionFinding = { rule: MotionRule; file: string; line: number; detail: string; text: string }
export type MotionBaselineEntry = { rule: MotionRule; file: string; text: string; count: number }
export const DOC: string
export const BASELINE_FILE: string
export const TOKEN_FILE: string
export const EXCLUDE: RegExp[]
export const CONTENT_ANIMATIONS: { name: string | RegExp; file: string; why: string }[]
export const CONTENT_FILES: { file: string; why: string }[]
export function isContentAnimation(name: string): boolean
export function scanSource(file: string, source: string): MotionFinding[]
export function scan(root?: string): MotionFinding[]
export function keyOf(finding: { rule: string; file: string; text: string }): string
export function toBaseline(findings: MotionFinding[]): MotionBaselineEntry[]
export function compare(
  findings: MotionFinding[],
  baseline: MotionBaselineEntry[],
): { added: MotionFinding[]; stale: MotionBaselineEntry[] }
export function describe(finding: MotionFinding): string
export function report(result: { added: MotionFinding[]; stale: MotionBaselineEntry[] }): string
export function readBaseline(root?: string): { note: string; count: number; entries: MotionBaselineEntry[] }
