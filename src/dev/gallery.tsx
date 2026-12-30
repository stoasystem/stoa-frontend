/*
 * The base components and the shell, laid out like the canvas boards
 * Components and Sizes, for looking at side by side with them (#18). Dev
 * server only: open /src/dev/components.html. `?view=shell` shows the app shell
 * on a light page, `?view=sky` over the sky; `&role=` picks the account.
 * `?view=junior` shows the primary tier's shared parts (#902, `juniorParts.tsx`).
 *
 * Offline like the design preview (#135): `takePageOffline()` gives the page
 * its own empty in-memory storage and answers every backend request from the
 * preview's demo handlers (or 404), before any app module is imported (only
 * libraries load statically). A token the real dev app left in this origin's
 * storage is never read, and nothing leaves the dev server.
 *
 * Not a product screen, so its words are not translated.
 */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { Bell, BookOpen, Globe, Lightbulb, Plus, UserRound, X } from 'lucide-react'
import { StrictMode, useRef, useState, type ReactNode } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter } from 'react-router-dom'
import { takePageOffline } from '@/dev/preview/offline'
import type { MotionRole } from '@/motion'
import type { UserRole } from '@/types/user'

const params = new URLSearchParams(window.location.search)
const view = params.get('view') ?? 'components'
const role = (params.get('role') ?? 'student') as UserRole

async function start() {
  await takePageOffline()
  const [, { i18nReady }] = await Promise.all([import('../index.css'), import('@/i18n')])
  await i18nReady
  const base = await import('@/components/base')
  const { MOTION_ROLES, MotionSwap, useMotionSurface, useTravellingSurface } = await import('@/motion')
  const { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } = await import('@/components/ui/dropdown-menu')
  const { AppLayout } = await import('@/layouts/AppLayout')
  const { useAuthStore } = await import('@/store/authStore')
  // Voice questions (#697): the stand-in microphone, and a transcription that answers after a moment.
  const [{ installPreviewMicrophone }, { canRecordVoiceHere }] = await Promise.all([
    import('@/dev/preview/voice'),
    import('@/lib/voiceRecording'),
  ])
  installPreviewMicrophone()
  const galleryVoice = canRecordVoiceHere()
    ? {
        transcribe: () => new Promise<string>((resolve) => window.setTimeout(() => resolve('How do I work out the sine of 30 degrees?'), 1_200)),
      }
    : undefined
  const { Avatar, Button, Composer, Group, IconButton, Pill, PresenceDot, Progress, Row, SearchField, SegmentedFilter, SegmentedNav, Toggle } = base

  useAuthStore.setState({
    user: { id: 'dev', name: 'Lina Meier', email: 'lina@example.test', role } as never,
    accessToken: null,
    isAuthenticated: true,
  })

  function Section({ title, children, note }: { title: string; note?: string; children: ReactNode }) {
    return (
      <section className="flex flex-col gap-3">
        <div className="flex flex-col gap-0.5">
          <h2 className="m-0 text-[17px] font-semibold text-ink">{title}</h2>
          {note && <p className="m-0 text-[13px] text-caption">{note}</p>}
        </div>
        {children}
      </section>
    )
  }

  function Sky({ children }: { children: ReactNode }) {
    return (
      <div data-surface="sky" className="flex flex-wrap items-center gap-3 rounded-[12px] bg-sky p-4 text-on-sky">
        {children}
      </div>
    )
  }

  function ComposerDemo({ variant, disabled = false, voice = false }: { variant: 'docked' | 'full'; disabled?: boolean; voice?: boolean }) {
    const [value, setValue] = useState('')
    return (
      <Composer
        variant={variant}
        label="Ask"
        placeholder={variant === 'docked' ? 'Ask about anything on the star map…' : 'Ask anything about your schoolwork…'}
        disabled={disabled}
        disabledPlaceholder="Asking is paused"
        value={value}
        onChange={setValue}
        onSubmit={() => setValue('')}
        onAttach={() => {}}
        onCapture={() => {}}
        dictation
        voice={voice ? galleryVoice : undefined}
        footerStart={
          variant === 'full' ? (
            <button type="button" className="h-8 rounded-full border-0 bg-transparent px-3 text-[14px] font-medium text-caption">
              Mathematics ▾
            </button>
          ) : undefined
        }
      />
    )
  }

  // Each role of src/motion, out of its button and back, and with no origin.
  function MotionDemo({ role: motionRole, from }: { role: MotionRole; from: boolean }) {
    const [open, setOpen] = useState(false)
    const surface = useRef<HTMLDivElement>(null)
    const origin = useRef<HTMLButtonElement>(null)
    const backdrop = useRef<HTMLDivElement>(null)
    const motion = useMotionSurface({ role: motionRole, open, surface, origin: from ? origin : undefined, backdrop, linger: true, onClose: () => setOpen(false) })
    const sheet = motionRole === 'sheet'
    return (
      <>
        <button
          ref={origin}
          type="button"
          onClick={() => setOpen(true)}
          className={sheet && from ? 'fixed inset-x-3 bottom-8 z-10 h-[46px] rounded-full border border-separator bg-surface text-ink' : 'h-10 rounded-[10px] border border-separator bg-surface px-4 text-ink'}
        >
          {motionRole}{from ? '' : ', no origin'}
        </button>
        {motion.present && (
          <>
            <div ref={backdrop} onClick={motion.requestClose} className="fixed inset-0 z-40" style={{ background: `rgb(0 0 0 / ${MOTION_ROLES[motionRole].dim})` }} />
            <div
              ref={surface}
              role="dialog"
              aria-label={motionRole}
              {...motion.surfaceProps}
              className={`fixed z-50 flex flex-col overflow-hidden border border-separator bg-surface text-ink ${sheet ? 'inset-x-0 bottom-0 h-[72%] rounded-t-[20px]' : 'left-1/2 top-1/2 w-[min(420px,calc(100%-32px))] -translate-x-1/2 -translate-y-1/2 rounded-[16px] shadow-lg'}`}
            >
              <div {...motion.dragHandle} data-motion-part="edge" className="flex shrink-0 touch-none items-center justify-between border-b border-separator p-4">
                <strong>{motionRole}</strong>
                <IconButton label="Close" icon={X} size={30} variant="gray" onClick={motion.requestClose} />
              </div>
              <div data-motion-part="start" className="flex flex-col items-start gap-3 p-4">
                <p className="m-0">Asked to close, it goes home first. Closed by its parent, it sees itself out.</p>
                <Button variant="tinted" onClick={() => setOpen(false)}>Close from the parent</Button>
              </div>
            </div>
          </>
        )}
      </>
    )
  }

  // A panel that is gone at once and leaves a copy to go home; and a sheet with two heights, out of its own bottom.
  function CopyDemo() {
    const [open, setOpen] = useState(false)
    const origin = useRef<HTMLButtonElement>(null)
    const motion = useMotionSurface({ role: 'surface', lead: 'corner', open, origin, linger: 'copy', onClose: () => {} })
    return (
      <div className="relative">
        <button ref={origin} type="button" onClick={() => setOpen(!open)} className="h-10 rounded-[10px] border border-separator bg-surface px-4 text-ink">panel, copy</button>
        {open && (
          <div ref={motion.surfaceRef} role="dialog" aria-label="panel" className="absolute top-12 left-0 z-30 w-[280px] rounded-[12px] border border-separator bg-surface p-4 text-ink shadow-lg">
            <strong>Closed at once</strong>
            <p className="m-0">What goes back into the button is a copy.</p>
          </div>
        )}
      </div>
    )
  }

  // One bubble from place to place, out of the star and back into it. Press faster than it goes.
  function TravelDemo() {
    const { surfaceRef, traveller } = useTravellingSurface({ role: 'companion' })
    const star = useRef<HTMLButtonElement>(null)
    const [at, setAt] = useState(0)
    const [up, setUp] = useState(false)
    const words = ['One bubble goes along.', 'Sent elsewhere on its way, it turns from where it is, at the speed it has. Its height goes with it.', 'It goes back into the star.']
    const go = (index: number) => {
      setAt(index)
      setUp(true)
      const place = document.querySelector(`[data-travel-stop="${index}"]`)!.getBoundingClientRect()
      requestAnimationFrame(() => traveller.to({ left: Math.min(place.left, window.innerWidth - 292), top: place.bottom + 8 }, { origin: star.current }))
    }
    const home = () => {
      setUp(false)
      traveller.home(star.current, () => {})
    }
    return (
      <div className="flex w-full flex-wrap items-center gap-3 pb-32">
        <button ref={star} type="button" onClick={() => (up ? home() : go(0))} className="size-11 rounded-full border border-separator bg-surface text-ink" aria-label="companion">★</button>
        {words.map((_, index) => (
          <button key={index} type="button" data-travel-stop={index} onClick={() => go(index)} className="ml-auto h-10 rounded-[10px] border border-separator bg-surface px-4 text-ink">stop {index + 1}</button>
        ))}
        <div ref={surfaceRef} inert={!up} className="fixed top-0 left-0 z-40 w-[280px] text-ink">
          <div data-motion-plate="top" className="rounded-[16px] border border-separator bg-surface shadow-lg" />
          <div data-motion-plate="end" className="rounded-[16px] border border-separator bg-surface shadow-lg" />
          <div className="relative flex flex-col gap-2 p-4">
            <div data-motion-part="words" className="relative">
              <MotionSwap id={String(at)}>{words[at]}</MotionSwap>
            </div>
            <div data-motion-part="end">
              <Button variant="tinted" onClick={() => (at === 2 ? home() : go(at + 1))}>{at === 2 ? 'Done' : 'Next'}</Button>
            </div>
          </div>
        </div>
      </div>
    )
  }

  function LevelsDemo() {
    const [open, setOpen] = useState(false)
    const [at, setAt] = useState<'low' | 'high'>('low')
    const motion = useMotionSurface({
      role: 'sheet',
      open,
      origin: 'bottom',
      linger: 'copy',
      levels: { low: 76, high: 260, at, onSettle: setAt },
      onClose: () => setOpen(false),
    })
    return (
      <>
        <button type="button" onClick={() => setOpen(!open)} className="h-10 rounded-[10px] border border-separator bg-surface px-4 text-ink">sheet, two heights</button>
        {open && (
          <div className="fixed inset-x-3 bottom-24 z-30 mx-auto max-w-[420px]" style={{ height: at === 'high' ? 260 : 76 }} {...motion.surfaceProps}>
            <div ref={motion.surfaceRef} className="absolute inset-x-0 bottom-0 h-full overflow-hidden rounded-[16px] border border-separator bg-surface text-ink">
              <div {...motion.dragHandle} onClick={() => setAt(at === 'high' ? 'low' : 'high')} className="flex h-[74px] cursor-grab touch-none items-center px-4">
                <strong>Drag, or tap</strong>
              </div>
              <p className="m-0 px-4">Up to the higher one, down to the lower one, and down again to close.</p>
            </div>
          </div>
        )}
      </>
    )
  }

  function Components() {
    const [filter, setFilter] = useState<'all' | 'pending' | 'assigned' | 'progress' | 'resolved'>('all')
    const [notify, setNotify] = useState(true)
    const [off, setOff] = useState(false)

    return (
      <div className="min-h-screen bg-ground px-4 py-8 text-ink sm:px-12">
        <div className="mx-auto flex max-w-[1180px] flex-col gap-2 border-b border-separator pb-3.5">
          <span className="text-[12px] font-semibold tracking-[0.6px] text-caption uppercase">STOA design language</span>
          <h1 className="m-0 text-[26px] font-bold tracking-[-0.5px]">Base components</h1>
        </div>
        <div className="mx-auto mt-6 grid max-w-[1180px] gap-10 lg:grid-cols-2">
          <div className="flex flex-col gap-8">
            <Section title="Buttons" note="Large 50 · Regular 40 · Small 32. Filled, tinted, plain, gray.">
              {(['large', 'regular', 'small'] as const).map((size) => (
                <div key={size} className="flex flex-wrap items-center gap-3">
                  <Button size={size}>Resume</Button>
                  <Button size={size} variant="tinted">Ask a teacher</Button>
                  <Button size={size} variant="plain">Skip</Button>
                  <Button size={size} variant="gray">Cancel</Button>
                </div>
              ))}
              <div className="flex flex-wrap items-center gap-3">
                <Button size="large" style={{ minWidth: 200 }}>Check answer</Button>
                <Button variant="plain">
                  <Lightbulb size={18} strokeWidth={1.6} aria-hidden="true" /> Hint
                </Button>
                <Button disabled>Disabled</Button>
              </div>
              <Sky>
                <Button variant="onSky">Continue</Button>
                <Button variant="onSkyPlain">Skip</Button>
              </Sky>
            </Section>
            <Section title="Icon buttons" note="24/14 · 28/16 · 30/18 · 32/20 · 34/20 · 36/22">
              <div className="flex flex-wrap items-center gap-3">
                {([24, 28, 30, 32, 34, 36] as const).map((size) => (
                  <IconButton key={size} label={`Add (${size})`} icon={Plus} size={size} variant="tinted" />
                ))}
                <IconButton label="Notifications" icon={Bell} />
                <IconButton label="Close" icon={X} variant="gray" />
                <IconButton label="Send" icon={Plus} size={32} glyph={18} variant="filled" />
              </div>
            </Section>
            <Section title="Avatars" note="16 · 26 · 28 · 30 · 36 · 44 · 60">
              <div className="flex flex-wrap items-center gap-3">
                {([16, 26, 28, 30, 36, 44, 60] as const).map((size) => (
                  <Avatar key={size} name="Lina Meier" size={size} />
                ))}
                <Avatar name="Noah Keller" size={36} tone="neutral" />
                <Avatar name="Sofia Rossi" size={36} tone="green" />
              </div>
            </Section>
            <Section title="Segmented" note="Navigation 30 · filters 28">
              <div className="flex justify-start">
                <SegmentedNav
                  label="Teacher"
                  activeIndex={0}
                  items={[
                    { to: '/src/dev/components.html', label: 'Requests' },
                    { to: '/src/dev/components.html?availability', label: 'Availability' },
                  ]}
                />
              </div>
              <SegmentedFilter
                label="Status"
                value={filter}
                onChange={setFilter}
                options={[
                  { value: 'all', label: 'All' },
                  { value: 'pending', label: 'Pending' },
                  { value: 'assigned', label: 'Assigned' },
                  { value: 'progress', label: 'In progress' },
                  { value: 'resolved', label: 'Resolved' },
                ]}
              />
            </Section>
            <Section title="Search field" note="32 toolbar · 36 default · 38 page">
              <SearchField label="Search" size="toolbar" placeholder="Search students" style={{ width: 220 }} />
              <SearchField label="Search" placeholder="Search topics, skills, or questions" />
              <SearchField label="Search" size="page" placeholder="Search the library" />
            </Section>
          </div>
          <div className="flex flex-col gap-8">
            <Section title="Grouped list" note="Rows 52 · 48 settings · 56 with subtitle · 64 with avatar">
              <Group title="Subjects">
                <Row
                  title="Mathematics"
                  subtitle="14 topics · 62% complete"
                  leading={{ kind: 'icon', icon: BookOpen, tone: 'accent' }}
                  trailing={<Progress label="Mathematics" value={62} width={96} />}
                  to="/src/dev/components.html"
                />
                <Row title="App language" compact leading={{ kind: 'icon', icon: Globe }} trailing="English" to="/src/dev/components.html" />
                <Row
                  title="Notifications"
                  compact
                  leading={{ kind: 'icon', icon: Bell }}
                  trailing={<Toggle label="Notifications" checked={notify} onCheckedChange={setNotify} />}
                />
                <Row
                  title="Lina Meier"
                  subtitle="Mathematics · Grade 8 — Which case do I use after “mit”?"
                  leading={{ kind: 'avatar', name: 'Lina Meier' }}
                  trailing={
                    <span className="flex items-center gap-3">
                      <span className="text-[13px]">12 min ago</span>
                      <Pill>Pending</Pill>
                    </span>
                  }
                  to="/src/dev/components.html"
                />
              </Group>
              <Group>
                <Row title="Profile" leading={{ kind: 'icon', icon: UserRound }} to="/src/dev/components.html" />
              </Group>
            </Section>
            <Section title="Status" note="Tinted pills 22 · presence dot 8">
              <div className="flex flex-wrap items-center gap-2">
                <Pill tone="accent">Pending</Pill>
                <Pill tone="gold">Assigned</Pill>
                <Pill tone="green">In progress</Pill>
                <Pill tone="neutral">Resolved</Pill>
                <Pill tone="green">Ready</Pill>
                <span className="ml-3 inline-flex items-center gap-2 text-[13px] text-caption">
                  <PresenceDot /> 2 teachers online
                </span>
              </div>
            </Section>
            <Section title="Toggle and progress" note="Toggle 26 × 44 · progress 4">
              <div className="flex items-center gap-4">
                <Toggle label="On" checked={notify} onCheckedChange={setNotify} />
                <Toggle label="Off" checked={off} onCheckedChange={setOff} />
                <Progress label="Progress" value={38} width={200} />
              </div>
            </Section>
            <Section title="Composer" note="Docked 46 · full ~150">
              <ComposerDemo variant="docked" />
              <div data-surface="sky" className="rounded-[12px] bg-sky px-3 py-2.5">
                <ComposerDemo variant="docked" />
              </div>
              <ComposerDemo variant="full" />
              {/* Voice questions on (#697): the microphone records (a stand-in tone), and the words land in the field. */}
              <ComposerDemo variant="docked" voice />
              <ComposerDemo variant="full" voice />
              {/* Paused: the usage period has ended (#615). */}
              <ComposerDemo variant="docked" disabled />
              <div data-surface="sky" className="rounded-[12px] bg-sky px-3 py-2.5">
                <ComposerDemo variant="docked" disabled />
              </div>
            </Section>
            <Section title="Motion" note="src/motion: the pill at the bottom opens the sheet, dragged down to close; docs/agents/motion.md">
              <div className="flex flex-wrap gap-3 pb-20">
                <MotionDemo role="sheet" from />
                <MotionDemo role="sheet" from={false} />
                <MotionDemo role="surface" from />
                <MotionDemo role="surface" from={false} />
                <DropdownMenu>
                  <DropdownMenuTrigger className="h-10 rounded-[10px] border border-separator bg-surface px-4 text-ink">menu</DropdownMenuTrigger>
                  <DropdownMenuContent align="start">
                    {['Rename', 'Duplicate', 'Archive'].map((item) => <DropdownMenuItem key={item}>{item}</DropdownMenuItem>)}
                  </DropdownMenuContent>
                </DropdownMenu>
                <CopyDemo />
                <LevelsDemo />
                <TravelDemo />
              </div>
            </Section>
          </div>
        </div>
      </div>
    )
  }

  function ShellPage({ sky }: { sky: boolean }) {
    return (
      <AppLayout surface={sky ? 'sky' : 'light'}>
        <div className="mx-auto flex max-w-[880px] flex-col gap-6">
          <div className="flex flex-col gap-1.5">
            <h1
              className="m-0"
              style={{ font: 'var(--t-large)', letterSpacing: 'var(--t-large-tracking)', color: sky ? 'var(--on-sky-text)' : undefined }}
            >
              {sky ? 'Linear equations' : 'Requests'}
            </h1>
            <p className="m-0 text-[17px]" style={{ color: sky ? 'var(--on-sky-text-body)' : 'var(--secondary)' }}>
              {sky ? '4 of 10 questions · about 6 min left' : 'Student questions where teacher guidance can help.'}
            </p>
          </div>
          {sky ? (
            <div className="flex flex-col gap-4">
              <div
                className="flex flex-col gap-3 p-4"
                style={{
                  background: 'var(--sky-glass)',
                  border: '1px solid var(--sky-glass-border)',
                  borderRadius: 'var(--corner-card)',
                  backdropFilter: 'blur(var(--sky-glass-blur))',
                  boxShadow: 'var(--shadow-glass)',
                }}
              >
                <span style={{ font: 'var(--t-title1)', color: 'var(--lit)' }}>3 lit</span>
                <span style={{ color: 'var(--on-sky-text-caption)' }}>Algebra · 2 in progress</span>
                <div className="flex flex-wrap items-center gap-3">
                  <Button variant="onSky" size="large">Continue</Button>
                  <Button variant="onSkyPlain">Not now</Button>
                </div>
              </div>
              <div className="mx-auto w-full max-w-[640px]">
                <ComposerDemo variant="docked" />
              </div>
            </div>
          ) : (
            <Group>
              <Row title="Lina Meier" subtitle="Mathematics · Grade 8" leading={{ kind: 'avatar', name: 'Lina Meier' }} trailing={<Pill>Pending</Pill>} to="/src/dev/components.html" />
              <Row title="Noah Keller" subtitle="German · Grade 7" leading={{ kind: 'avatar', name: 'Noah Keller' }} trailing={<Pill tone="gold">Assigned</Pill>} to="/src/dev/components.html" />
              <Row title="Mia Huber" subtitle="Mathematics · Grade 6" leading={{ kind: 'avatar', name: 'Mia Huber' }} trailing={<Pill tone="neutral">Resolved</Pill>} to="/src/dev/components.html" />
            </Group>
          )}
        </div>
      </AppLayout>
    )
  }

  const { JuniorParts } = await import('@/dev/juniorParts')
  const language = params.get('lang') ?? 'en'
  if (view === 'junior') await (await import('@/i18n')).default.changeLanguage(language)

  const root = document.getElementById('root')
  if (!root) return
  createRoot(root).render(
    <StrictMode>
      <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
        <BrowserRouter>
          {view === 'junior' ? (
            <JuniorParts language={language} only={params.get('case')} voice={galleryVoice} />
          ) : view === 'components' ? <Components /> : <ShellPage sky={view === 'sky'} />}
        </BrowserRouter>
      </QueryClientProvider>
    </StrictMode>,
  )
}

void start()
