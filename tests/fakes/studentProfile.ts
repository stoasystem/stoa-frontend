import type { QueryClient } from '@tanstack/react-query'
import { studentQueryKeys } from '@/services/student/studentQueryKeys'
import type { StudentProfile } from '@/types/student'

/** A student's profile; `interfaceMode: 'simple'` puts them in the primary tier (ADR 0009). */
export function studentProfile(over: Partial<StudentProfile> = {}): StudentProfile {
  return {
    id: 'p-1',
    userId: 'student-1',
    name: 'Ada',
    email: 'ada@example.com',
    grade: 'grade_9_secondary',
    primarySubjects: [],
    preferredAnswerLanguage: 'en',
    guardianStatus: 'not_linked',
    createdAt: '2026-09-01T09:00:00Z',
    updatedAt: '2026-09-01T09:00:00Z',
    ...over,
  }
}

/**
 * The profile already read: a page then knows its tier from the first render.
 * Until it is, Ask's dock is only its place (#903).
 */
export function withProfileRead(client: QueryClient, profile: StudentProfile = studentProfile()): QueryClient {
  client.setQueryData(studentQueryKeys.profile(), profile)
  return client
}
