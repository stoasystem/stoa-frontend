/**
 * The admin checkout "Recheck" button (#971 review). With its spinner off for
 * reduced motion, nothing said the recheck was under way: the button only
 * greyed out. It says so in words now, whatever the motion setting.
 */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import type { ReactNode } from 'react'
import { describe, expect, it, vi } from 'vitest'
import { AdminBillingCheckoutPage } from '@/pages/admin/AdminBillingCheckoutPage'
import { getAdminCheckoutDetail, recheckAdminCheckout } from '@/services/admin/adminBillingApi'

vi.mock('@/layouts/DashboardLayout', () => ({
  DashboardLayout: ({ children }: { children: ReactNode }) => <>{children}</>,
}))
vi.mock('@/services/admin/adminBillingApi', () => ({
  getAdminCheckoutDetail: vi.fn(),
  recheckAdminCheckout: vi.fn(),
}))

describe('Recheck', () => {
  it('says it is rechecking while the recheck runs', async () => {
    vi.mocked(getAdminCheckoutDetail).mockResolvedValue({
      outcome: 'confirming',
      targetPlan: 'family',
      effectivePlan: null,
      beneficiaries: [],
      lastRecheckedAt: '2026-12-01T10:00:00.000Z',
      newCheckoutAllowed: false,
      safeActions: [],
    } as never)
    vi.mocked(recheckAdminCheckout).mockReturnValue(new Promise(() => {}))
    render(
      <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
        <AdminBillingCheckoutPage />
      </QueryClientProvider>,
    )
    await userEvent.type(screen.getByLabelText('Checkout reference'), 'chk_1')
    await userEvent.click(screen.getByRole('button', { name: 'Look up' }))
    await userEvent.click(await screen.findByRole('button', { name: 'Recheck' }))

    expect(await screen.findByRole('button', { name: 'Rechecking…' })).toBeDisabled()
  })
})
