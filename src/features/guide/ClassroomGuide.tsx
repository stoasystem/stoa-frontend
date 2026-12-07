/*
 * Murmi's guide in the demo classroom (#787, `features/classroom/demo`): the
 * steps of stages 4 and 5 that happen there, and Murmi between stages when a
 * stage ends there.
 *
 *   - A teacher and the classroom (stage 4): write to the demo teacher (any
 *     message; the step moves on once the teacher answers), the whiteboard,
 *     the way out -- Next on it leaves, and the guide goes back to the map
 *     with the student, where Murmi asks about the next part.
 *   - Advanced (stage 5): the pen and its colours (draw a line), the eraser,
 *     clear, a photo of a task put on the board, marking it with the pen. The
 *     guide ends here: Murmi says it is complete, in the page's corner.
 *
 * The classroom tells what the student does (`onDemoClassroomEvent`); a step
 * moves on by that or by Next, never by time. Nothing is pressed for the
 * student: no message sent, no file picker opened. On a phone the classroom
 * shows the board or the chat under tabs: a step about the other one points
 * at its tab and says to tap it first; with the chat folded away on a wide
 * screen, at the button that brings it back.
 */
import { useEffect, useLayoutEffect, useMemo, useRef } from 'react'
import { useTranslation } from 'react-i18next'
import { useNavigate } from 'react-router-dom'
import { onDemoClassroomEvent, type DemoClassroomEvent } from '@/features/classroom/demo/demoEvents'
import { currentStep, screenOf, stageOf, type GuideAction } from '@/features/guide/guideModel'
import { GuideTalk } from '@/features/guide/GuideTalk'
import { drawn, drawnAll, PageGuideStep, type PageTarget } from '@/features/guide/PageGuideStep'
import { useGuideStore } from '@/store/guideStore'

type Panel = 'board' | 'chat'

/** What each classroom step points at, and the panel it is in. */
const TARGETS: Record<string, { selector: string; panel: Panel | null }> = {
  'classroom.chat': { selector: '[data-demo-chat-input], [data-demo-chat-send]', panel: 'chat' },
  'classroom.board': { selector: '[data-demo-toolbar]', panel: 'board' },
  'classroom.leave': { selector: '[data-demo-leave]', panel: null },
  'advanced.pen': { selector: '[data-demo-tool="pen"], [data-demo-color]', panel: 'board' },
  'advanced.eraser': { selector: '[data-demo-tool="eraser"]', panel: 'board' },
  'advanced.clear': { selector: '[data-demo-tool="clear"]', panel: 'board' },
  'advanced.photo': { selector: '[data-demo-tool="photo"]', panel: 'board' },
  'advanced.mark': { selector: '[data-demo-tool="pen"], [data-demo-color]', panel: 'board' },
}

/**
 * What a classroom step points at: its control where it shows; under a
 * phone's other tab, that tab; in the chat folded away, the button that opens it.
 */
export function classroomTarget(stageId: string, stepId: string, tabName: (panel: Panel) => string, say: (key: string, values?: Record<string, string>) => string): PageTarget {
  const target = TARGETS[`${stageId}.${stepId}`]
  if (!target) return { els: [] }
  const els = drawnAll(target.selector)
  if (els.length > 0 || !target.panel) return { els }
  const tab = document.querySelector(`[data-demo-tab="${target.panel}"]`)
  const button = tab?.closest('button, [role="radio"], [role="tab"]') ?? tab
  if (drawn(button)) return { els: [button], note: say('guide.tab', { tab: tabName(target.panel) }) }
  const toggle = document.querySelector('[data-demo-sidebar-toggle]')
  if (target.panel === 'chat' && drawn(toggle)) return { els: [toggle], note: say('guide.openChat') }
  return { els: [] }
}

/** The classroom's events, as the guide's actions; a pen line with a photo on the board marks the task. */
export function classroomAction(event: DemoClassroomEvent, photoOnBoard: boolean): GuideAction | null {
  switch (event.type) {
    case 'stroke':
      return event.tool === 'eraser' ? 'erase' : photoOnBoard ? 'markPhoto' : 'draw'
    case 'color':
      return 'pickColor'
    case 'clear':
      return 'clearBoard'
    case 'photo':
      return 'photo'
    case 'chatSent':
      return 'chatSent'
    case 'chatReply':
      return 'chatReply'
    default:
      return null
  }
}

export function ClassroomGuide({ ownerId, backTo }: { ownerId: string; backTo: string }) {
  const { t } = useTranslation('starmap')
  const { t: tChat } = useTranslation('chat')
  const navigate = useNavigate()
  const enter = useGuideStore((state) => state.enter)
  const leave = useGuideStore((state) => state.leave)
  const owner = useGuideStore((state) => state.ownerId)
  const storeRun = useGuideStore((state) => state.run)
  const guideDo = useGuideStore((state) => state.dispatch)
  const carryOver = useGuideStore((state) => state.carryOver)
  const run = owner === ownerId ? storeRun : null

  // This account's guide; a run the guide brought here from the map comes along.
  const visit = useRef({})
  useLayoutEffect(() => {
    const mine = visit.current
    enter(ownerId, mine)
    return () => leave(mine)
  }, [enter, leave, ownerId])

  // Where the student is: a stage's step on the map gives way to the nearest one here (stage 5 started here).
  const stepping = run?.phase === 'step'
  useEffect(() => {
    if (stepping && !useGuideStore.getState().carry) guideDo({ type: 'at', surface: 'classroom' })
  }, [stepping, run, guideDo])

  // What the student does in the classroom moves a step on.
  const photo = useRef(false)
  useEffect(
    () =>
      onDemoClassroomEvent((event) => {
        if (event.type === 'photo') photo.current = true
        if (event.type === 'clear') photo.current = false
        const action = classroomAction(event, photo.current && event.type === 'stroke')
        if (action) useGuideStore.getState().dispatch({ type: 'act', action })
      }),
    [],
  )
  // Leaving by the classroom's own button: the guide goes along to the map if it has more to say there.
  useEffect(() => {
    const click = (event: MouseEvent) => {
      if (!(event.target instanceof Element) || !event.target.closest('[data-demo-leave]')) return
      const store = useGuideStore.getState()
      if (store.run?.phase !== 'step') return
      store.dispatch({ type: 'act', action: 'leaveClassroom' })
      if (useGuideStore.getState().run !== null) store.carryOver()
    }
    document.addEventListener('click', click, true)
    return () => document.removeEventListener('click', click, true)
  }, [])

  const tabName = useMemo(() => (panel: Panel) => (panel === 'chat' ? tChat('classroom.demo.chat.tab') : tChat('classroom.board.title')), [tChat])
  const say = useMemo(() => (key: string, values?: Record<string, string>) => t(key, values), [t])

  const step = currentStep(run)
  if (run && run.phase !== 'step') {
    return (
      <GuideTalk
        key={run.phase}
        run={run}
        away
        onAnswer={(yes) => guideDo({ type: 'answer', yes })}
        onClose={() => guideDo({ type: 'close' })}
      />
    )
  }
  if (run?.phase !== 'step' || step?.surface !== 'classroom') return null
  const steps = stageOf(run.stage).steps
  const before = steps[run.index - 1]
  const onNext = () => {
    // Out of the classroom: Next takes the student back, and the guide goes along.
    if (step.nextPerforms === 'leaveClassroom') {
      guideDo({ type: 'act', action: 'leaveClassroom' })
      if (useGuideStore.getState().run !== null) carryOver()
      navigate(backTo)
      return
    }
    guideDo({ type: 'next' })
  }
  return (
    <PageGuideStep
      key={`${run.stage}.${step.id}`}
      stageId={run.stage}
      stepId={step.id}
      index={run.index}
      count={steps.length}
      canBack={before !== undefined && screenOf(before.surface) === 'classroom'}
      find={() => classroomTarget(run.stage, step.id, tabName, say)}
      words={{ leave: tChat('classroom.demo.leave') }}
      onNext={onNext}
      onBack={() => guideDo({ type: 'back' })}
      onSkip={() => guideDo({ type: 'skip' })}
    />
  )
}
