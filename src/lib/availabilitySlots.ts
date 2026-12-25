import { WEEKDAYS } from '@/lib/weekdays'
import type { TeacherAvailabilitySlot } from '@/types/teacherAvailability'

// `HH:MM`, as a time input gives it; older saves may carry seconds.
const TIME_PATTERN = /^([01]\d|2[0-3]):[0-5]\d(:[0-5]\d)?$/

/** Why a slot can't be saved, or null. Zero-padded times compare as strings. */
export function slotProblem(slot: TeacherAvailabilitySlot): 'invalidTime' | 'endBeforeStart' | null {
  if (!TIME_PATTERN.test(slot.startTime) || !TIME_PATTERN.test(slot.endTime)) return 'invalidTime'
  if (slot.endTime <= slot.startTime) return 'endBeforeStart'
  return null
}

// Monday 0 … Sunday 6. Older rows may carry 0–6 from Sunday; anything else goes last.
function dayOrder(dayOfWeek: number | string): number {
  const day = String(dayOfWeek).trim().toLowerCase()
  const named = WEEKDAYS.findIndex((weekday) => weekday === day)
  if (named >= 0) return named
  return /^[0-6]$/.test(day) ? (Number(day) + 6) % 7 : WEEKDAYS.length
}

// "9:00" from an older save sorts before "16:00"; what is no time goes last.
function minuteOfDay(time: string): number {
  const read = /^(\d{1,2}):(\d{2})/.exec(time)
  return read ? Number(read[1]) * 60 + Number(read[2]) : 24 * 60
}

/** Weekly hours from Monday to Sunday, each day by start, in a new array; the backend keeps them as they were added. */
export function inWeekOrder<Slot extends { dayOfWeek: number | string; startTime: string }>(slots: readonly Slot[]): Slot[] {
  return [...slots].sort(
    (a, b) => dayOrder(a.dayOfWeek) - dayOrder(b.dayOfWeek) || minuteOfDay(a.startTime) - minuteOfDay(b.startTime),
  )
}
