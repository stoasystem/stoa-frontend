/** Rows at a phone's width: a long value gives way to its label, a pill does not. */
import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { Row } from '@/components/base/Group'

const EMAIL = 'vorname.nachname@schule-mit-langem-namen.ch'

describe('Row trailing text', () => {
  it('shrinks and is cut with an ellipsis when asked, and the title keeps its width', () => {
    render(<Row title="E-Mail" shrinkTrailing trailing={<span className="truncate">{EMAIL}</span>} />)

    const box = screen.getByText(EMAIL).parentElement
    expect(box).toHaveClass('min-w-0', 'ml-auto')
    expect(box).not.toHaveClass('shrink-0')
    expect(screen.getByText('E-Mail').parentElement).toHaveClass('shrink-0')
  })

  it('keeps its width by default, so a pill or a toggle is never squeezed', () => {
    render(<Row title="Notifications" trailing={<span>Pending</span>} />)

    expect(screen.getByText('Pending').parentElement).toHaveClass('shrink-0')
    expect(screen.getByText('Notifications').parentElement).toHaveClass('min-w-0', 'flex-1')
  })
})
