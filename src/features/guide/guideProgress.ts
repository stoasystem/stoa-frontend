/*
 * The guide's progress per account (#787), kept in localStorage like the
 * once-only hints (`starmap/onboarding/shownOnce.ts`): one key per account,
 * so whoever else signs in on this browser has their own. Storage refused or
 * missing (a private window, blocked site data), or a value it cannot read,
 * is no progress: the guide may start again, the page works.
 */
import { GUIDE_STAGE_IDS, NO_PROGRESS, type GuideProgress, type GuideStageId } from '@/features/guide/guideModel'

export function guideKey(ownerId: string): string {
  return `stoa.guide.${ownerId}`
}

const isStage = (value: unknown): value is GuideStageId => typeof value === 'string' && (GUIDE_STAGE_IDS as readonly string[]).includes(value)

export function readGuideProgress(ownerId: string): GuideProgress {
  try {
    const raw = localStorage.getItem(guideKey(ownerId))
    if (!raw) return NO_PROGRESS
    const value = JSON.parse(raw) as Partial<GuideProgress> | null
    if (!value || typeof value !== 'object') return NO_PROGRESS
    const done = Array.isArray(value.done) ? value.done.filter(isStage) : []
    const resume =
      value.resume && isStage(value.resume.stage) && Number.isInteger(value.resume.index) && value.resume.index >= 0
        ? { stage: value.resume.stage, index: value.resume.index }
        : null
    return { done, started: value.started === true, resume }
  } catch {
    return NO_PROGRESS
  }
}

export function writeGuideProgress(ownerId: string, progress: GuideProgress): void {
  try {
    localStorage.setItem(guideKey(ownerId), JSON.stringify(progress))
  } catch {
    // Storage refused: the progress is kept for this page only.
  }
}
