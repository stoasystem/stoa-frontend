/**
 * #788: a conversation Ask could not read at all (offline, a 5xx, gone) said
 * so, with "Try again", while its composer still sent into it. Now nothing is
 * sent into what could not be read: the composer is shut and says to load the
 * conversation again, until it is.
 */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { I18nextProvider } from 'react-i18next'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { AskHost } from '@/features/ask/AskHost'
import { AskServerProvider } from '@/features/ask/server/askServer'
import i18n from '@/i18n'
import { ApiError } from '@/services/api/httpClient'
import { resetAsk } from '@/store/askStore'
import { type CurrentUser, useAuthStore } from '@/store/authStore'
import type { Conversation } from '@/types/chat'
import { createFakeAskServer, type FakeAskServer } from '../fakes/askServer'

let server: FakeAskServer

function conversation(): Conversation {
  return {
    id: 'c1',
    title: 'Linear equations',
    subject: 'math',
    grade: '8',
    updatedAt: '2026-12-06T10:00:00.000Z',
    messages: [
      { id: 's1', conversationId: 'c1', role: 'student', content: 'Is x = 5?', createdAt: '2026-12-06T10:00:00.000Z', status: 'completed' },
      { id: 'a1', conversationId: 'c1', role: 'assistant', content: 'Yes.', createdAt: '2026-12-06T10:00:01.000Z', status: 'completed' },
    ],
  }
}

function openAsk() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  render(
    <I18nextProvider i18n={i18n}>
      <QueryClientProvider client={client}>
        <MemoryRouter initialEntries={['/ask/c1']}>
          <AskServerProvider value={server}>
            <AskHost route={{ conversationId: 'c1' }} />
          </AskServerProvider>
        </MemoryRouter>
      </QueryClientProvider>
    </I18nextProvider>,
  )
  return within(screen.getByRole('dialog', { name: 'Ask' }))
}

const originalMatchMedia = window.matchMedia

beforeEach(async () => {
  await i18n.changeLanguage('en')
  window.matchMedia = ((query: string) => ({
    matches: true,
    media: query,
    onchange: null,
    addEventListener: () => {},
    removeEventListener: () => {},
    addListener: () => {},
    removeListener: () => {},
    dispatchEvent: () => false,
  })) as typeof window.matchMedia
  useAuthStore.setState({
    user: { id: 'u-1', name: 'Lina Meier', email: 'lina@example.com', role: 'student' } as CurrentUser,
    accessToken: 'token',
    isAuthenticated: true,
  })
  resetAsk()
  server = createFakeAskServer()
  server.seed({ conversations: [conversation()] })
})

afterEach(() => {
  vi.clearAllMocks()
  sessionStorage.clear()
  window.matchMedia = originalMatchMedia
})

describe('a conversation that could not be read', () => {
  it('shuts the composer, says to load it again, and opens it once it is read (#788)', async () => {
    server.refuseNextWith(new ApiError('Service Unavailable', { status: 503 }), 'getConversation')
    const ask = openAsk()

    expect(await ask.findByText('This conversation could not be loaded.')).toBeInTheDocument()
    const composer = ask.getByRole('textbox', { name: 'Your question' })
    expect(composer).toBeDisabled()
    expect(composer).toHaveAttribute('placeholder', 'Load the conversation again to keep asking')

    await userEvent.click(ask.getByRole('button', { name: 'Try again' }))
    expect(await ask.findByText('Yes.')).toBeInTheDocument()
    await waitFor(() => expect(composer).toBeEnabled())
    expect(server.stream.streamConversationMessage).not.toHaveBeenCalled()
  })
})
