import { expect, type Page } from '@playwright/test'
import type { MockBackend } from './backend'
import { signInAsStudent } from './signIn'
import { StudentWorld } from './student'

/** Ask over the star map on a wide screen, on a conversation long enough to scroll, its last answer about a star of the map. */

export const ASK = '[data-ask-surface]:not([data-motion-copy])'
export const TALK = 'talk-1'
const LONG = 'Do the same thing to both sides of the equation, so that it stays balanced while x is left alone. Then look at what is left and say it again in your own words.'

export async function talkOnTheMap(page: Page, backend: MockBackend, { width = 1280, height = 800, at = '/map/math', entries = 12 } = {}) {
  await page.setViewportSize({ width, height })
  const world = new StudentWorld(backend)
  const messages = Array.from({ length: entries }, (_, index) => ({
    id: `m-${index}`,
    conversationId: TALK,
    role: index % 2 ? 'assistant' : 'user',
    content: index % 2 ? `${index}. ${LONG}` : `Question ${index}: why does that work?`,
    createdAt: new Date(Date.parse('2026-09-29T07:00:00Z') + index * 60_000).toISOString(),
    ...(index === entries - 1 ? { targetUnit: { unitId: 'reducing' } } : {}),
  }))
  world.conversations.set(TALK, { id: TALK, subject: 'math', grade: '8', createdAt: '2026-09-29T07:00:00Z', messages })
  world.install()
  await signInAsStudent(page)
  await page.goto(at)
  return world
}

export async function openTalk(page: Page) {
  await page.locator('[data-ask-docked] [data-composer-field]').fill('And then')
  await page.locator(`${ASK} [data-conversation-id="${TALK}"]`).click()
  await expect(page.locator(`${ASK} [role="log"]`)).toContainText('Question 10')
  await expect(page.locator(`${ASK}:not([data-motion-moving])`)).toBeVisible()
}
