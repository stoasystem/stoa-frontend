/**
 * Teacher and admin pages' select boxes and checkboxes (#991): each page wrote
 * its own, in two heights and several grounds, and the checkboxes were the
 * browser's blue. They use the one Select and the one Checkbox now, drawn as
 * the text field beside them (`components/ui/input`). The frozen billing
 * pages keep theirs.
 */
import { readdirSync, readFileSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { Checkbox } from '@/components/ui/checkbox'
import { Input } from '@/components/ui/input'
import { Select } from '@/components/ui/select'

const AREAS = ['src/pages/admin', 'src/pages/teacher', 'src/pages/learning', 'src/components/teacher', 'src/components/moderation']
/** Frozen (card 007): the billing pages stay as they are. `src/pages/billing` is not among the areas. */
const FROZEN = new Set(['src/pages/admin/AdminBillingCheckoutPage.tsx', 'src/pages/admin/AdminSubscriptionRequestsPage.tsx'])

function files(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name).replace(/\\/g, '/')
    return statSync(path).isDirectory() ? files(path) : path.endsWith('.tsx') ? [path] : []
  })
}

describe('teacher and admin pages', () => {
  it('write no select box of their own', () => {
    const own = AREAS.flatMap(files).filter((file) => !FROZEN.has(file) && /<select\b/.test(readFileSync(file, 'utf8')))
    expect(own).toEqual([])
  })

  it('write no checkbox of their own', () => {
    const own = AREAS.flatMap(files).filter((file) => !FROZEN.has(file) && /type="checkbox"/.test(readFileSync(file, 'utf8')))
    expect(own).toEqual([])
  })
})

describe('the shared Select', () => {
  it('is a native select as high as the text field, on its ground and rule', () => {
    render(
      <>
        <Input aria-label="Name" />
        <Select aria-label="Role" defaultValue="b">
          <option value="a">A</option>
          <option value="b">B</option>
        </Select>
      </>,
    )
    const select = screen.getByRole('combobox', { name: 'Role' })
    const input = screen.getByRole('textbox', { name: 'Name' })
    expect(select.tagName).toBe('SELECT')
    expect(select).toHaveValue('b')
    for (const shared of ['h-10', 'rounded-md', 'border', 'border-border/90', 'bg-card/75', 'text-sm']) {
      expect(input).toHaveClass(shared)
      expect(select).toHaveClass(shared)
    }
  })

  it('takes a width from the page', () => {
    render(<Select aria-label="Role" className="w-full" />)
    expect(screen.getByRole('combobox', { name: 'Role' })).toHaveClass('w-full')
  })
})

describe('the shared Checkbox', () => {
  it('is a native checkbox in the accent colour, one size', () => {
    render(<Checkbox aria-label="Maths" defaultChecked />)
    const box = screen.getByRole('checkbox', { name: 'Maths' })
    expect(box).toBeChecked()
    expect(box).toHaveClass('accent-primary', 'h-5', 'w-5')
  })
})
