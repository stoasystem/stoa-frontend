/**
 * On a phone the administrator's pages are a strip under the bar that scrolls
 * sideways (#991): opened on a page far along it, the strip stayed at its start
 * and the current page was out of sight. jsdom lays nothing out, so the boxes
 * are given here.
 */
import { render } from '@testing-library/react'
import { Box, Gauge, Inbox, Settings, Shield, Users } from 'lucide-react'
import { MemoryRouter } from 'react-router-dom'
import { describe, expect, it } from 'vitest'
import { SourceList, type SourceListItem } from '@/components/shell/SourceList'

const items: SourceListItem[] = [
  { to: '/admin', label: 'Overview', icon: Gauge },
  { to: '/admin/accounts', label: 'Accounts', icon: Users },
  { to: '/admin/moderation', label: 'Moderation', icon: Shield },
  { to: '/admin/inbox', label: 'Inbox', icon: Inbox },
  { to: '/admin/content', label: 'Content', icon: Box },
  { to: '/admin/settings', label: 'Settings', icon: Settings },
]

const ITEM = 120
const STRIP = 375

function laidOut(activeIndex: number, wide = false) {
  const nav = render(
    <MemoryRouter>
      <SourceList items={items} activeIndex={activeIndex} wide={wide} />
    </MemoryRouter>,
  ).container.querySelector('nav')!
  return nav
}

// Each link 120 wide, side by side; the strip 375 wide.
Object.defineProperty(HTMLElement.prototype, 'offsetLeft', {
  configurable: true,
  get(this: HTMLElement) {
    const links = this.parentElement ? [...this.parentElement.children] : []
    return this.tagName === 'A' ? links.indexOf(this) * ITEM : 0
  },
})
Object.defineProperty(HTMLElement.prototype, 'offsetWidth', {
  configurable: true,
  get(this: HTMLElement) {
    return this.tagName === 'A' ? ITEM : 0
  },
})
Object.defineProperty(HTMLElement.prototype, 'clientWidth', {
  configurable: true,
  get(this: HTMLElement) {
    return this.tagName === 'NAV' ? STRIP : 0
  },
})

describe('the admin strip on a phone', () => {
  it('opens with the current page in view', () => {
    const nav = laidOut(5)
    const left = 5 * ITEM
    expect(nav.scrollLeft).toBeGreaterThan(0)
    expect(left).toBeGreaterThanOrEqual(nav.scrollLeft)
    expect(left + ITEM).toBeLessThanOrEqual(nav.scrollLeft + STRIP)
  })

  it('leaves a page already in view where it is', () => {
    expect(laidOut(1).scrollLeft).toBe(0)
  })

  it('does not scroll the column on a wide screen', () => {
    expect(laidOut(5, true).scrollLeft).toBe(0)
  })
})
