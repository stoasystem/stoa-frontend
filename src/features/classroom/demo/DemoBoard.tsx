import { Eraser, ImagePlus, Pencil, Trash2, Undo2, type LucideIcon } from 'lucide-react'
import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type ChangeEvent,
  type KeyboardEvent,
  type PointerEvent as ReactPointerEvent,
} from 'react'
import { useTranslation } from 'react-i18next'
import { cn } from '@/lib/utils'
import {
  DEMO_COLOR_ORDER,
  DEMO_COLORS,
  type DemoClassroomEvent,
  type DemoColor,
  type DemoTool,
} from '@/features/classroom/demo/demoEvents'

/** Line widths in CSS pixels: the pen, and the eraser's much wider rub. */
export const DEMO_PEN_WIDTH = 3
export const DEMO_ERASER_WIDTH = 28

type Stroke = {
  kind: 'stroke'
  tool: DemoTool
  color: DemoColor
  width: number
  /** x, y, x, y, … in CSS pixels from the board's top left. */
  points: number[]
}

type Photo = { kind: 'photo'; url: string }

type Item = Stroke | Photo

/** Sets how the next line is drawn: ink over what is there, or the eraser taking ink away. */
function penFor(ctx: CanvasRenderingContext2D, stroke: Pick<Stroke, 'tool' | 'color' | 'width'>) {
  ctx.globalCompositeOperation = stroke.tool === 'eraser' ? 'destination-out' : 'source-over'
  ctx.strokeStyle = DEMO_COLORS[stroke.color]
  ctx.lineWidth = stroke.width
  ctx.lineCap = 'round'
  ctx.lineJoin = 'round'
}

function drawStroke(ctx: CanvasRenderingContext2D, stroke: Stroke) {
  const { points } = stroke
  if (points.length < 2) return
  penFor(ctx, stroke)
  ctx.beginPath()
  ctx.moveTo(points[0], points[1])
  // One point is a tap: a line of no length, which round caps draw as a dot.
  if (points.length === 2) ctx.lineTo(points[0], points[1])
  for (let i = 2; i < points.length; i += 2) ctx.lineTo(points[i], points[i + 1])
  ctx.stroke()
}

function ToolButton({
  label,
  icon: Icon,
  pressed,
  disabled,
  onClick,
  anchor,
}: {
  label: string
  icon: LucideIcon
  pressed?: boolean
  disabled?: boolean
  onClick: () => void
  anchor: string
}) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      aria-pressed={pressed}
      disabled={disabled}
      onClick={onClick}
      data-demo-tool={anchor}
      className={cn(
        'inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-[10px] border-0 text-ink',
        'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring',
        'disabled:pointer-events-none disabled:opacity-[var(--disabled-opacity)]',
        pressed ? 'bg-accent-tint text-accent' : 'bg-transparent hover:bg-fill',
      )}
    >
      <Icon size={20} aria-hidden="true" />
    </button>
  )
}

/**
 * The demo classroom's whiteboard (#787): a canvas in this tab, not the real
 * classroom's shared board (an address the backend issues, in a frame). Pen in
 * four colours, eraser, undo, clear, and a picture from this device under the
 * ink, to mark up. Mouse, finger and pen alike, by pointer events. Nothing is
 * uploaded or kept: leaving the page forgets the board.
 */
export function DemoBoard({ emit }: { emit: (event: DemoClassroomEvent) => void }) {
  const { t } = useTranslation('chat')
  const [tool, setTool] = useState<DemoTool>('pen')
  const [color, setColor] = useState<DemoColor>('ink')
  const [items, setItems] = useState<Item[]>([])
  const [size, setSize] = useState({ width: 0, height: 0 })
  const [announcement, setAnnouncement] = useState('')
  const surfaceRef = useRef<HTMLDivElement>(null)
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const fileRef = useRef<HTMLInputElement>(null)
  const drawing = useRef<{ pointerId: number; stroke: Stroke } | null>(null)
  /** Every picture address made here, given back when the board goes. */
  const photoUrls = useRef(new Set<string>())

  const context = useCallback(() => canvasRef.current?.getContext?.('2d') ?? null, [])

  // The canvas follows the board's size, at the screen's pixel density.
  useLayoutEffect(() => {
    const surface = surfaceRef.current
    if (!surface) return
    const measure = () => {
      const rect = surface.getBoundingClientRect()
      setSize((current) =>
        current.width === rect.width && current.height === rect.height ? current : { width: rect.width, height: rect.height },
      )
    }
    measure()
    const observer = new ResizeObserver(measure)
    observer.observe(surface)
    return () => observer.disconnect()
  }, [])

  // Everything on the board drawn again: after a change of size, an undo or a clear.
  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return
    const ratio = window.devicePixelRatio || 1
    canvas.width = Math.round(size.width * ratio)
    canvas.height = Math.round(size.height * ratio)
    const ctx = context()
    if (!ctx) return
    ctx.setTransform(ratio, 0, 0, ratio, 0, 0)
    ctx.clearRect(0, 0, size.width, size.height)
    for (const item of items) if (item.kind === 'stroke') drawStroke(ctx, item)
  }, [context, items, size])

  useEffect(() => {
    const urls = photoUrls.current
    return () => {
      for (const url of urls) URL.revokeObjectURL?.(url)
      urls.clear()
    }
  }, [])

  const forget = useCallback((removed: readonly Item[]) => {
    for (const item of removed) {
      if (item.kind !== 'photo') continue
      URL.revokeObjectURL?.(item.url)
      photoUrls.current.delete(item.url)
    }
  }, [])

  const pointAt = (event: ReactPointerEvent<HTMLCanvasElement> | PointerEvent) => {
    const rect = canvasRef.current?.getBoundingClientRect()
    return [event.clientX - (rect?.left ?? 0), event.clientY - (rect?.top ?? 0)] as const
  }

  const onPointerDown = (event: ReactPointerEvent<HTMLCanvasElement>) => {
    // A mouse draws with its main button only; a finger or a pen with any contact.
    if (event.pointerType === 'mouse' && event.button !== 0) return
    if (drawing.current) return
    event.preventDefault()
    try {
      event.currentTarget.setPointerCapture?.(event.pointerId)
    } catch {
      // A pointer the browser no longer tracks: the line still follows the moves it sends.
    }
    const [x, y] = pointAt(event)
    const stroke: Stroke = {
      kind: 'stroke',
      tool,
      color,
      width: tool === 'eraser' ? DEMO_ERASER_WIDTH : DEMO_PEN_WIDTH,
      points: [x, y],
    }
    drawing.current = { pointerId: event.pointerId, stroke }
    const ctx = context()
    if (ctx) drawStroke(ctx, stroke)
  }

  const onPointerMove = (event: ReactPointerEvent<HTMLCanvasElement>) => {
    const current = drawing.current
    if (!current || current.pointerId !== event.pointerId) return
    const { stroke } = current
    const native = event.nativeEvent
    const moves = typeof native.getCoalescedEvents === 'function' ? native.getCoalescedEvents() : []
    const ctx = context()
    for (const move of moves.length > 0 ? moves : [native]) {
      const [x, y] = pointAt(move)
      const n = stroke.points.length
      if (ctx) {
        penFor(ctx, stroke)
        ctx.beginPath()
        ctx.moveTo(stroke.points[n - 2], stroke.points[n - 1])
        ctx.lineTo(x, y)
        ctx.stroke()
      }
      stroke.points.push(x, y)
    }
  }

  const onPointerEnd = (event: ReactPointerEvent<HTMLCanvasElement>) => {
    const current = drawing.current
    if (!current || current.pointerId !== event.pointerId) return
    drawing.current = null
    const { stroke } = current
    setItems((previous) => [...previous, stroke])
    emit({ type: 'stroke', tool: stroke.tool, color: stroke.color })
  }

  const pickTool = (next: DemoTool) => {
    setTool(next)
    emit({ type: 'tool', tool: next })
  }

  const pickColor = (next: DemoColor) => {
    setColor(next)
    setTool('pen')
    emit({ type: 'color', color: next })
  }

  const undo = () => {
    if (items.length === 0) return
    const last = items[items.length - 1]
    forget([last])
    setItems(items.slice(0, -1))
    emit({ type: 'undo' })
  }

  const clear = () => {
    if (items.length === 0) return
    forget(items)
    setItems([])
    setAnnouncement(t('classroom.demo.board.cleared'))
    emit({ type: 'clear' })
  }

  const placePhoto = (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0]
    // The same picture may be picked again.
    event.target.value = ''
    if (!file || !file.type.startsWith('image/')) return
    const url = URL.createObjectURL(file)
    photoUrls.current.add(url)
    setItems((previous) => [...previous, { kind: 'photo', url }])
    setAnnouncement(t('classroom.demo.board.photoPlaced'))
    emit({ type: 'photo' })
  }

  const onKeyDown = (event: KeyboardEvent<HTMLElement>) => {
    if ((event.ctrlKey || event.metaKey) && !event.shiftKey && event.key.toLowerCase() === 'z') {
      event.preventDefault()
      undo()
    }
  }

  const photo = [...items].reverse().find((item): item is Photo => item.kind === 'photo')

  return (
    <section
      data-demo-board
      data-demo-board-tool={tool}
      data-demo-board-color={color}
      data-demo-board-items={items.length}
      aria-label={t('classroom.board.title')}
      onKeyDown={onKeyDown}
      className="flex h-full min-h-0 flex-col bg-white text-ink"
    >
      <div
        role="toolbar"
        aria-label={t('classroom.demo.board.tools')}
        data-demo-toolbar
        className="flex shrink-0 flex-wrap items-center gap-1 border-b border-separator bg-surface px-2 py-1"
      >
        <ToolButton label={t('classroom.demo.board.pen')} icon={Pencil} pressed={tool === 'pen'} onClick={() => pickTool('pen')} anchor="pen" />
        <ToolButton
          label={t('classroom.demo.board.eraser')}
          icon={Eraser}
          pressed={tool === 'eraser'}
          onClick={() => pickTool('eraser')}
          anchor="eraser"
        />
        <span aria-hidden="true" className="mx-1 h-6 w-px bg-separator" />
        <div role="group" aria-label={t('classroom.demo.board.colors')} className="flex items-center gap-0.5" data-demo-colors>
          {DEMO_COLOR_ORDER.map((name) => (
            <button
              key={name}
              type="button"
              aria-label={t(`classroom.demo.board.color.${name}`)}
              title={t(`classroom.demo.board.color.${name}`)}
              aria-pressed={tool === 'pen' && color === name}
              onClick={() => pickColor(name)}
              data-demo-color={name}
              className="inline-flex h-11 w-11 items-center justify-center rounded-full border-0 bg-transparent focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
            >
              <span
                aria-hidden="true"
                className={cn(
                  'block h-6 w-6 rounded-full',
                  tool === 'pen' && color === name ? 'ring-2 ring-accent ring-offset-2 ring-offset-surface' : 'ring-1 ring-separator',
                )}
                style={{ background: DEMO_COLORS[name] }}
              />
            </button>
          ))}
        </div>
        <span aria-hidden="true" className="mx-1 h-6 w-px bg-separator" />
        <ToolButton label={t('classroom.demo.board.photo')} icon={ImagePlus} onClick={() => fileRef.current?.click()} anchor="photo" />
        <ToolButton label={t('classroom.demo.board.undo')} icon={Undo2} disabled={items.length === 0} onClick={undo} anchor="undo" />
        <ToolButton label={t('classroom.demo.board.clear')} icon={Trash2} disabled={items.length === 0} onClick={clear} anchor="clear" />
        <input
          ref={fileRef}
          type="file"
          accept="image/*"
          hidden
          tabIndex={-1}
          onChange={placePhoto}
          data-demo-photo-input
        />
      </div>
      <div ref={surfaceRef} className="relative min-h-0 flex-1 overflow-hidden">
        {photo && (
          <img
            src={photo.url}
            alt={t('classroom.demo.board.photoAlt')}
            data-demo-photo
            draggable={false}
            className="pointer-events-none absolute inset-0 h-full w-full select-none object-contain p-4"
          />
        )}
        <canvas
          ref={canvasRef}
          role="img"
          aria-label={t('classroom.demo.board.canvas')}
          data-demo-canvas
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={onPointerEnd}
          onPointerCancel={onPointerEnd}
          onContextMenu={(event) => event.preventDefault()}
          className={cn('absolute inset-0 block h-full w-full', tool === 'eraser' ? 'cursor-cell' : 'cursor-crosshair')}
          style={{ touchAction: 'none' }}
        />
        {items.length === 0 && (
          <p aria-hidden="true" className="pointer-events-none absolute inset-x-0 top-6 px-6 text-center text-[14px] text-caption">
            {t('classroom.demo.board.empty')}
          </p>
        )}
      </div>
      <p role="status" aria-live="polite" className="sr-only">
        {announcement}
      </p>
    </section>
  )
}
