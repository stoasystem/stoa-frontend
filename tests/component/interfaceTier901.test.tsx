/**
 * Which interface tier a student gets (#901, ADR 0009): their own choice
 * first, then the year group -- written and tested here, but off until #900,
 * so nobody's screen changes. While the profile is on its way the answer is
 * `reading`, never a tier.
 */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, renderHook, waitFor } from '@testing-library/react'
import type { ReactNode } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { DEMO_GRADE_CODES } from '@/dev/demo/data/student'
import { demoProfileNow } from '@/dev/preview/demoSource'
import { AskServerProvider } from '@/features/ask/server/askServer'
import { interfaceTierOf, useInterfaceTier } from '@/features/interfaceTier/interfaceTier'
import { studentQueryKeys } from '@/services/student/studentQueryKeys'
import { useAuthStore, type CurrentUser, type UserRole } from '@/store/authStore'
import type { InterfaceMode, StudentProfile } from '@/types/student'
import { createFakeAskServer } from '../fakes/askServer'

const BY_GRADE = true
const PRIMARY = ['grade_1_primary', 'grade_2_primary', 'grade_3_primary', 'grade_4_primary', 'grade_5_primary', 'grade_6_primary']
const UNREADABLE = ['', '   ', '14', 'grade 4', 'grade_10_primary', 'grade_4_primary_x']

describe('the tier by year group (rule 2, once it is on)', () => {
  // The demo backend's codes are pinned to the backend's by backendGradeCodes.test.ts.
  it.each(DEMO_GRADE_CODES.map((grade) => [grade, PRIMARY.includes(grade) ? 'simple' : 'full']))('%s is %s', (grade, tier) => {
    expect(interfaceTierOf({ grade }, BY_GRADE)).toBe(tier)
    expect(interfaceTierOf({ grade, interfaceMode: 'auto' }, BY_GRADE)).toBe(tier)
  })

  it.each([
    ['grade 6', 'simple'],
    [' Grade  6 ', 'simple'],
    ['sek1', 'full'],
    ['Sek1', 'full'],
  ])('the older spelling "%s" is %s, as the code it stands for', (grade, tier) => {
    expect(interfaceTierOf({ grade }, BY_GRADE)).toBe(tier)
  })

  it.each([...UNREADABLE, null, undefined])('no year group the app can read (%j) is full', (grade) => {
    expect(interfaceTierOf({ grade: grade as string }, BY_GRADE)).toBe('full')
  })

  it.each(['simplified', 'SIMPLE', '', null, 1])('a mode it cannot read (%j) counts as auto', (mode) => {
    const interfaceMode = mode as InterfaceMode
    expect(interfaceTierOf({ grade: 'grade_4_primary', interfaceMode }, BY_GRADE)).toBe('simple')
    expect(interfaceTierOf({ grade: 'grade_8_secondary', interfaceMode }, BY_GRADE)).toBe('full')
  })
})

describe('the tier the student chose (rule 1)', () => {
  it.each([...DEMO_GRADE_CODES, ...UNREADABLE])('goes over the year group "%s", whether that is on or off', (grade) => {
    for (const interfaceMode of ['simple', 'full'] as const) {
      expect(interfaceTierOf({ grade, interfaceMode })).toBe(interfaceMode)
      expect(interfaceTierOf({ grade, interfaceMode }, BY_GRADE)).toBe(interfaceMode)
    }
  })
})

describe('until #900 turns rule 2 on', () => {
  it.each([...DEMO_GRADE_CODES, ...UNREADABLE, 'grade 6'])('auto is full for "%s"', (grade) => {
    expect(interfaceTierOf({ grade })).toBe('full')
    expect(interfaceTierOf({ grade, interfaceMode: 'auto' })).toBe('full')
  })
})

describe('useInterfaceTier', () => {
  const read = vi.fn<() => Promise<StudentProfile>>()
  let client: QueryClient

  const simple = { grade: 'grade_4_primary', interfaceMode: 'simple' } as StudentProfile

  function signIn(role: UserRole | null) {
    useAuthStore.setState({ isAuthenticated: true, user: role && ({ id: 'u-1', role } as CurrentUser) })
  }

  /** The hook, and every answer it gave in order. */
  function show() {
    const answers: string[] = []
    const server = createFakeAskServer()
    server.student.getStudentProfile = read
    const wrapper = ({ children }: { children: ReactNode }) => (
      <QueryClientProvider client={client}>
        <AskServerProvider value={server}>{children}</AskServerProvider>
      </QueryClientProvider>
    )
    const view = renderHook(
      () => {
        const tier = useInterfaceTier()
        if (answers[answers.length - 1] !== tier) answers.push(tier)
        return tier
      },
      { wrapper },
    )
    return { ...view, answers }
  }

  beforeEach(() => {
    client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
    read.mockReset()
    signIn('student')
  })
  afterEach(() => useAuthStore.setState({ isAuthenticated: false, user: null }))

  it('says it is still reading, then the tier: never one tier and then the other', async () => {
    read.mockResolvedValue(simple)
    const { result, answers } = show()
    expect(result.current).toBe('reading')
    await waitFor(() => expect(result.current).toBe('simple'))
    expect(answers).toEqual(['reading', 'simple'])
  })

  it('has the tier at once when the profile was read before', () => {
    read.mockResolvedValue(simple)
    client.setQueryData(studentQueryKeys.profile(), simple)
    expect(show().answers).toEqual(['simple'])
  })

  it('is full when the profile cannot be read, and stays so while it is read again', async () => {
    read.mockRejectedValueOnce(new Error('503'))
    const { result, answers } = show()
    await waitFor(() => expect(result.current).toBe('full'))

    let arrive: (profile: StudentProfile) => void = () => {}
    read.mockReturnValueOnce(new Promise((resolve) => (arrive = resolve)))
    act(() => void client.refetchQueries({ queryKey: studentQueryKeys.profile() }))
    await waitFor(() => expect(read).toHaveBeenCalledTimes(2))
    expect(result.current).toBe('full')

    await act(async () => arrive(simple))
    await waitFor(() => expect(result.current).toBe('simple'))
    expect(answers).toEqual(['reading', 'full', 'simple'])
  })

  it.each(['teacher', 'parent', 'admin'] as const)('is full for a %s, whose profile is not asked for', (role) => {
    signIn(role)
    expect(show().answers).toEqual(['full'])
    expect(read).not.toHaveBeenCalled()
  })

  it('is still reading while the account itself is on its way', () => {
    signIn(null)
    expect(show().result.current).toBe('reading')
    expect(read).not.toHaveBeenCalled()
  })
})

describe('the design preview’s `tier`', () => {
  afterEach(() => window.history.replaceState(null, '', '/'))

  it.each(['simple', 'full'] as const)('tier=%s is the demo student’s own choice', (tier) => {
    window.history.replaceState(null, '', `/?tier=${tier}`)
    expect(demoProfileNow().interfaceMode).toBe(tier)
    expect(interfaceTierOf(demoProfileNow())).toBe(tier)
  })

  it.each(['/', '/?tier=junior'])('%s leaves the field out, as a backend before stoa-backend#803 does', (address) => {
    window.history.replaceState(null, '', address)
    expect(demoProfileNow()).not.toHaveProperty('interfaceMode')
  })
})
