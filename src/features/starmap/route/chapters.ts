/*
 * Chapters of a star cluster's route (#747), like the units of a language
 * course: each cluster's route cut into a few stretches, so a student sees
 * where they are and what comes next in it. A chapter is a range of columns,
 * from the main-line star it starts at up to the next chapter's start; every
 * star in those columns, main line or side path, belongs to it. Chapters do
 * not move a star: the route is laid out first (`routeLayout.ts`), then cut.
 *
 * The table below names the chapters of the clusters in `clusters.ts`. A
 * cluster without an entry (a topic the cluster table does not name) is cut automatically:
 * about `AUTO_CHAPTER_MAIN_STARS` main-line stars a chapter, named "Chapter n"
 * by the caller. So is a cluster whose entry does not fit its route (a start
 * that is not on the main line, or starts out of order); in development that
 * is said in the console.
 */
import type { RouteLayout, RouteStarNode } from '@/features/starmap/route/routeLayout'
import type { SupportedLanguage } from '@/i18n/languages'

export type ChapterDefinition = {
  chapterId: string
  names: Record<SupportedLanguage, string>
  /** The main-line star it starts at. */
  start: string
}

/**
 * 卡 137：星座区最多 14 颗星，一律自动分章；按旧星团写的章节表随旧星团一并退役。
 * 表的格式留着，哪个区要手定章节再加。
 */
export const CHAPTER_TABLE: Readonly<Record<string, readonly ChapterDefinition[]>> = {}

/** How many main-line stars an automatic chapter takes. */
export const AUTO_CHAPTER_MAIN_STARS = 4

export type RouteChapter = {
  chapterId: string
  /** 1-based, along the route. */
  number: number
  /** The table's name in the language asked for; null for an automatic chapter (the caller says "Chapter n"). */
  name: string | null
  /** The columns it spans, both included. */
  fromCol: number
  toCol: number
  /** Its stars in route order (column, then lane). */
  stars: string[]
}

/**
 * The chapters of one cluster's route: contiguous, covering every column,
 * every star in exactly one.
 */
export function chaptersOf(
  route: Pick<RouteLayout, 'nodes' | 'mainline' | 'columns'>,
  clusterId: string,
  language: SupportedLanguage,
  table: Readonly<Record<string, readonly ChapterDefinition[]>> = CHAPTER_TABLE,
): RouteChapter[] {
  const stars = route.nodes.filter((n): n is RouteStarNode => n.kind === 'star').sort((a, b) => a.col - b.col || a.lane - b.lane)
  if (stars.length === 0) return []
  const colOf = new Map(stars.map((n) => [n.unitId, n.col]))
  const defined = table[clusterId]
  let starts: { chapterId: string; name: string | null; col: number }[] | null = null
  if (defined && defined.length > 0) {
    const cols = defined.map((d) => (route.mainline.includes(d.start) ? colOf.get(d.start)! : -1))
    const fits = cols.every((c, i) => c >= 0 && (i === 0 || c > cols[i - 1]))
    if (fits) starts = defined.map((d, i) => ({ chapterId: d.chapterId, name: d.names[language] ?? d.names.en, col: i === 0 ? 0 : cols[i] }))
    else if (import.meta.env.DEV) console.warn(`Chapters of ${clusterId}: a start is not on the main line, or out of order; cut automatically instead.`)
  }
  starts ??= autoStarts(route.mainline, colOf, clusterId)
  return starts.map((start, i) => {
    const toCol = i + 1 < starts.length ? starts[i + 1].col - 1 : Math.max(route.columns - 1, start.col)
    return {
      chapterId: start.chapterId,
      number: i + 1,
      name: start.name,
      fromCol: start.col,
      toCol,
      stars: stars.filter((n) => n.col >= start.col && n.col <= toCol).map((n) => n.unitId),
    }
  })
}

function autoStarts(mainline: readonly string[], colOf: ReadonlyMap<string, number>, clusterId: string) {
  const starts: { chapterId: string; name: null; col: number }[] = []
  for (let i = 0; i < mainline.length; i += AUTO_CHAPTER_MAIN_STARS) {
    // A last chapter of one main-line star joins the one before it.
    if (i > 0 && mainline.length - i < 2) break
    starts.push({ chapterId: `${clusterId}-${starts.length + 1}`, name: null, col: starts.length === 0 ? 0 : colOf.get(mainline[i])! })
  }
  if (starts.length === 0) starts.push({ chapterId: `${clusterId}-1`, name: null, col: 0 })
  return starts
}

/** The chapter a column is in. */
export function chapterAt(chapters: readonly RouteChapter[], col: number): RouteChapter | undefined {
  return chapters.find((c) => col >= c.fromCol && col <= c.toCol)
}
