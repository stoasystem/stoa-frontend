import { ASK_CAST } from '@/features/ask/askLayout'
import { Quote } from 'lucide-react'
import { useEffect, useLayoutEffect, useRef, useState, type RefObject } from 'react'
import { createPortal } from 'react-dom'
import { useTranslation } from 'react-i18next'
import { TOUCH_REACH } from '@/components/base/Button'
import { ICON } from '@/components/base/sizes'
import { makeQuote, type AskQuote } from '@/features/ask/practiceContext'

/*
 * 「问这段」, ask about this (#12 point 5, #50 point 4, #56). Select text in
 * the exercise or in an answer beside it and a small button appears by the
 * selection, to ask about just that passage.
 *
 * Pressing it hands the passage to Ask as a structured
 * `quote: { text, source }` (#56): the composer shows it, the next question
 * carries it, and the student's own message shows it as a quote block.
 */

/** What the selection sits in, and what the backend calls it. */
export type QuotableKind = 'exercise' | 'answer'
const QUOTE_KIND: Record<QuotableKind, 'challenge' | 'message'> = {
  exercise: 'challenge',
  answer: 'message',
}

type Quotable = { text: string; source: QuotableKind; sourceId: string; top: number; left: number }

/** How far from the selection the chip sits, and how tall it is. */
const GAP = 4
const CHIP_HEIGHT = 36
/** The least room kept between the chip and the edge of the window. */
const EDGE = 8

/**
 * Where the chip goes: inside the passage's own block, above the selection or
 * else below it, so it never lies over the message next to it (Ask's bubbles
 * are 12 px apart, less than the chip is tall). With no clear room either
 * side it may lie a little over the selection's edge, still inside the block;
 * only a selection that would be mostly hidden puts it outside the block,
 * above when there is room.
 */
export function chipTop(rect: Pick<DOMRect, 'top' | 'bottom'>, block: Pick<DOMRect, 'top' | 'bottom'>) {
  const above = rect.top - GAP - CHIP_HEIGHT
  const below = rect.bottom + GAP
  if (above >= block.top) return above
  if (below + CHIP_HEIGHT <= block.bottom) return below
  const lowest = block.bottom - CHIP_HEIGHT
  if (lowest >= block.top) {
    const overBelow = Math.max(0, rect.bottom - lowest)
    const overAbove = Math.max(0, block.top + CHIP_HEIGHT - rect.top)
    const least = Math.min(overBelow, overAbove)
    if (least <= CHIP_HEIGHT / 2) return overBelow <= overAbove ? lowest : block.top
  }
  const outsideAbove = block.top - GAP - CHIP_HEIGHT
  return outsideAbove >= EDGE ? outsideAbove : block.bottom + GAP
}

/**
 * Whether any of the selection can still be seen: inside the window and every
 * box around it that scrolls or clips (Ask's thread scrolls on its own).
 */
function inSight(rect: DOMRect, from: Element) {
  let top = Math.max(rect.top, 0)
  let bottom = Math.min(rect.bottom, window.innerHeight)
  for (let box: Element | null = from; box && box !== document.body; box = box.parentElement) {
    const { overflowY, position } = getComputedStyle(box)
    if (overflowY !== 'visible') {
      const edges = box.getBoundingClientRect()
      top = Math.max(top, edges.top)
      bottom = Math.min(bottom, edges.bottom)
    }
    // What is fixed to the window is not cut by the boxes it is written in.
    if (position === 'fixed') break
  }
  return bottom > top
}

function quotableSelection(scope: HTMLElement | null): Quotable | null {
  if (!scope || typeof window.getSelection !== 'function') return null
  const selection = window.getSelection()
  if (!selection || selection.isCollapsed || selection.rangeCount === 0) return null
  const text = selection.toString().trim()
  if (!text) return null
  const range = selection.getRangeAt(0)
  const node = range.commonAncestorContainer
  const element = node.nodeType === Node.ELEMENT_NODE ? (node as Element) : node.parentElement
  const source = element?.closest<HTMLElement>('[data-quote-source]')
  if (!source || !scope.contains(source)) return null
  const kind = source.dataset.quoteSource
  if (kind !== 'exercise' && kind !== 'answer') return null
  // Which exercise, or which answer: the block itself, or the one around it.
  const sourceId = source.closest<HTMLElement>('[data-quote-id]')?.dataset.quoteId
  if (!sourceId) return null

  // jsdom and some older engines have no geometry for a range: use its block.
  const block = source.getBoundingClientRect()
  const measured = typeof range.getBoundingClientRect === 'function' ? range.getBoundingClientRect() : null
  const rect = measured && (measured.width > 0 || measured.height > 0) ? measured : block
  // Scrolled away, the passage takes its chip with it; it comes back with the passage.
  if (rect === measured && !inSight(rect, source)) return null
  return { text, source: kind, sourceId, top: chipTop(rect, block), left: rect.left + rect.width / 2 }
}

/** Watches the selection inside `scope` and offers 「问这段」 beside it. */
export function QuoteSelection({
  scope,
  onQuote,
}: {
  scope: RefObject<HTMLElement | null>
  /** The passage chosen, already cut to what the backend takes. */
  onQuote: (quote: AskQuote) => void
}) {
  const { t } = useTranslation('chapter')
  const [quotable, setQuotable] = useState<Quotable | null>(null)
  const chip = useRef<HTMLDivElement>(null)

  // Centred on the selection, kept whole inside the window once its width is known.
  useLayoutEffect(() => {
    const node = chip.current
    if (!node || !quotable) return
    const half = node.offsetWidth / 2
    const centre = Math.min(Math.max(quotable.left, half + EDGE), window.innerWidth - half - EDGE)
    node.style.left = `${centre}px`
  }, [quotable])

  useEffect(() => {
    const update = () => setQuotable(quotableSelection(scope.current))
    // The chip is fixed to the window and the passage is not. Capture hears the
    // scroll of a box inside the page too; one measurement a frame is enough.
    let frame = 0
    const onScroll = () => {
      if (frame) return
      frame = requestAnimationFrame(() => {
        frame = 0
        update()
      })
    }
    document.addEventListener('selectionchange', update)
    document.addEventListener('pointerup', update)
    document.addEventListener('keyup', update)
    window.addEventListener('resize', update)
    document.addEventListener('scroll', onScroll, { capture: true, passive: true })
    return () => {
      document.removeEventListener('selectionchange', update)
      document.removeEventListener('pointerup', update)
      document.removeEventListener('keyup', update)
      window.removeEventListener('resize', update)
      document.removeEventListener('scroll', onScroll, { capture: true })
      cancelAnimationFrame(frame)
    }
  }, [scope])

  if (!quotable) return null

  return createPortal(
    <div
      ref={chip}
      role="group"
      aria-label={t('quote.label')}
      data-quote-chip={quotable.source}
      // Pressing the chip must not clear the selection it is about.
      onPointerDown={(event) => event.preventDefault()}
      onMouseDown={(event) => event.preventDefault()}
      className="fixed z-40 inline-flex -translate-x-1/2 items-center gap-2 whitespace-nowrap rounded-full border border-[color:var(--float-border)] bg-surface text-ink"
      style={{
        top: quotable.top,
        left: quotable.left,
        height: CHIP_HEIGHT,
        padding: '0 12px',
        boxShadow: ASK_CAST,
      }}
    >
      <button
        type="button"
        onClick={() => {
          onQuote(makeQuote(quotable.text, { kind: QUOTE_KIND[quotable.source], id: quotable.sourceId }))
          window.getSelection()?.removeAllRanges()
          setQuotable(null)
        }}
        // The whole pill presses (34 inside its border), and 44 to a finger.
        className={`${TOUCH_REACH} [--touch-reach:5px] -mx-3 inline-flex cursor-pointer items-center gap-1.5 self-stretch rounded-full border-0 bg-transparent px-3 py-0 text-[13px] font-semibold text-accent hover:bg-fill`}
      >
        <Quote size={ICON.chip} strokeWidth={ICON.stroke} aria-hidden="true" />
        {t('quote.ask')}
      </button>
    </div>,
    document.body,
  )
}
