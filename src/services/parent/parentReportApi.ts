import { apiPath } from '@/services/api/apiPath'
import { httpClient } from '@/services/api/httpClient'
import type { ParentChildReportState } from '@/types/parentReport'

/** The child's latest weekly report. */
export async function getChildReport(childId: string) {
  const response = await httpClient.get<ParentChildReportState>(
    apiPath`/parents/me/children/${childId}/report`,
  )
  return response.data
}

/**
 * The child's weekly report for one week (#790): `week` is the week's Monday,
 * `YYYY-MM-DD`, as the report's `weekStart`. A week without a report answers
 * `{ status: 'missing' }`, as the latest does.
 */
export async function getChildReportForWeek(childId: string, week: string) {
  const response = await httpClient.get<ParentChildReportState>(
    apiPath`/parents/me/children/${childId}/reports/${week}`,
  )
  return response.data
}
