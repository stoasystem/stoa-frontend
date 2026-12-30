/**
 * #416: a help request's detail page read the whole curriculum catalog with
 * its previews (`/practice/curriculum/catalog?includePreview=true`), first
 * before the request had said its subject and then again for that subject.
 * The panel it was read for is gone, so the page reads no catalog at all.
 */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen } from '@testing-library/react'
import type { ReactNode } from 'react'
import { I18nextProvider } from 'react-i18next'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import i18n from '@/i18n'
import { TeacherHelpRequestDetailPage } from '@/pages/teacher/TeacherHelpRequestDetailPage'
import { getCurriculumCatalog } from '@/services/practice/practiceApi'
import { getTeacherHelpRequestDetail } from '@/services/teacher/teacherApi'

vi.mock('@/layouts/DashboardLayout', () => ({
  DashboardLayout: ({ children }: { children: ReactNode }) => <>{children}</>,
}))
vi.mock('@/services/teacher/teacherApi', async (orig) => ({
  ...(await orig<typeof import('@/services/teacher/teacherApi')>()),
  getTeacherHelpRequestDetail: vi.fn(),
}))
vi.mock('@/services/practice/practiceApi', async (orig) => ({
  ...(await orig<typeof import('@/services/practice/practiceApi')>()),
  getCurriculumCatalog: vi.fn(() => new Promise(() => {})),
}))
vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn(), info: vi.fn() } }))

function detail(subject: string) {
  return {
    requestId: 'r1', conversationId: 'c1', student: { id: 's1', name: 'Lea', grade: '8' },
    subject, status: 'pending', messages: [], notes: [],
  } as never
}

function openDetail(request: unknown) {
  vi.mocked(getTeacherHelpRequestDetail).mockResolvedValue(request as never)
  render(
    <I18nextProvider i18n={i18n}>
      <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
        <MemoryRouter initialEntries={['/teacher/requests/r1']}>
          <Routes><Route path="/teacher/requests/:requestId" element={<TeacherHelpRequestDetailPage />} /></Routes>
        </MemoryRouter>
      </QueryClientProvider>
    </I18nextProvider>,
  )
}

beforeEach(async () => {
  vi.clearAllMocks()
  await i18n.changeLanguage('de')
})

describe('a help request’s page (#416)', () => {
  it.each(['mathematics', ''])('reads no curriculum catalog (subject "%s")', async (subject) => {
    openDetail(detail(subject))
    expect(await screen.findByRole('heading', { level: 1, name: 'Lea' })).toBeInTheDocument()
    expect(getCurriculumCatalog).not.toHaveBeenCalled()
  })
})
