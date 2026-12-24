/*
 * What the teacher pages share: one content width, so the left edge stays put
 * from one tab to the next, and the surface of a `Group` for the parts that
 * are not rows (a form, the step the teacher takes next).
 */

/** For `PageContainer`: the request list's 920 px, on every teacher page. */
export const TEACHER_PAGE = 'max-w-[920px] p-0'

/** As `Group` draws its box (`ROW.groupRadius`, 12). */
export const TEACHER_SURFACE = 'rounded-[12px] border border-[color:var(--card-border)] bg-surface p-4'
