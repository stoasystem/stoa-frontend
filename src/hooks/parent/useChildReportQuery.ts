import { useQuery } from '@tanstack/react-query'
import { getChildReport, getChildReportForWeek } from '@/services/parent/parentReportApi'
import { parentQueryKeys } from '@/services/parent/parentQueryKeys'

/** The child's latest weekly report. */
export function useChildReportQuery(childId: string | undefined) {
  return useQuery({
    queryKey: parentQueryKeys.childReport(childId ?? ''),
    queryFn: () => getChildReport(childId ?? ''),
    enabled: Boolean(childId),
  })
}

/** The child's weekly report for the week starting on `week` (`YYYY-MM-DD`); off without one (#790). */
export function useChildReportForWeekQuery(childId: string | undefined, week: string | null) {
  return useQuery({
    queryKey: parentQueryKeys.childReportWeek(childId ?? '', week ?? ''),
    queryFn: () => getChildReportForWeek(childId ?? '', week ?? ''),
    enabled: Boolean(childId && week),
  })
}
