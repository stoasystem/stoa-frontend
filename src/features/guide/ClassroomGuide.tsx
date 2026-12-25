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
import { useCallback, useEffect, useLayoutEffect, useRef } from 'react'
import { useTranslation } from 'react-i18next'
import { useNavigate } from 'react-router-dom'
import { onDemoClassroomEvent, type DemoClassroomEvent } from '@/features/classroom/demo/demoEvents'
import type { GuideTarget } from '@/features/guide/GuideBubble'
import { currentStep, type GuideAction } from '@/features/guide/guideModel'
import { drawn, drawnAll } from '@/features/guide/guidePlace'
import { GuideStep } from '@/features/guide/GuideStep'
import { GuideTalk } from '@/features/guide/GuideTalk'
import { useGuideStore } from '@/store/guideStore'

type Panel = 'board' | 'chat'

/** What each classroom step points at, and the panel it is in. */
const TARGETS: Record<string, { selector: string; panel: Panel | null }> = {
  'classroom.chat': { selector: '[data-demo-chat-input]', panel: 'chat' },
  'classroom.board': { selector: '[data-demo-tool="pen"]', panel: 'board' },
  'classroom.leave': { selector: '[data-demo-leave]', panel: null },
  'advanced.pen': { selector: '[data-demo-tool="pen"]', panel: 'board' },
  'advanced.eraser': { selector: '[data-demo-tool="eraser"]', panel: 'board' },
  'advanced.clear': { selector: '[data-demo-tool="clear"]', panel: 'board' },
  'advanced.photo': { selector: '[data-demo-tool="photo"]', panel: 'board' },
  'advanced.mark': { selector: '[data-demo-tool="pen"]', panel: 'board' },
}

/**
 * What a classroom step points at: its control where it shows; under a
 * phone's other tab, that tab; in the chat folded away, the button that opens it.
 */
function classroomTarget(stageId: string, stepId: string, tabName: (panel: Panel) => string, say: (key: string, values?: Record<string, string>) => string): GuideTarget | null {
  const target = TARGETS[`${stageId}.${stepId}`]
  if (!target) return null
  const els = drawnAll(target.selector)
  if (els.length > 0 || !target.panel) return { els }
  const tab = document.querySelector(`[data-demo-tab="${target.panel}"]`)
  const button = tab?.closest('button, [role="radio"], [role="tab"]') ?? tab
  if (drawn(button)) return { els: [button], note: say('guide.tab', { tab: tabName(target.panel) }) }
  const toggle = document.querySelector('[data-demo-sidebar-toggle]')
  if (target.panel === 'chat' && drawn(toggle)) return { els: [toggle], note: say('guide.openChat') }
  return null
}

/** The classroom's events, as the guide's actions; a pen line with a photo on the board marks the task. */
export function classroomAction(event: DemoClassroomEvent, photoOnBoard: boolean): GuideAction | null {
  switch (event.type) {
    case 'stroke':
      return event.tool === 'eraser' ? 'erase' : photoOnBoard ? 'markPhoto' : 'draw'
    case 'clear':
      return 'clearBoard'
    case 'photo':
      return 'photo'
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
  const run = useGuideStore((state) => (state.ownerId === ownerId ? state.run : null))
  const dispatch = useGuideStore((state) => state.dispatch)
  useLayoutEffect(() => enter(ownerId), [enter, ownerId])

  // Where the student is: a step on the map gives way to the nearest one here (brought here by Next).
  useEffect(() => {
    if (run?.phase === 'step') dispatch({ type: 'at', screen: 'classroom' })
  }, [run, dispatch])

  // What the student does in the classroom moves a step on.
  const photo = useRef(false)
  useEffect(
    () =>
      onDemoClassroomEvent((event) => {
        if (event.type === 'photo') photo.current = true
        if (event.type === 'clear') photo.current = false
        const action = classroomAction(event, photo.current)
        if (action) dispatch({ type: 'act', action })
      }),
    [dispatch],
  )
  // Leaving by the classroom's own button is what the last step of its stage shows; earlier, the map takes the guide back.
  const stepId = currentStep(run)?.id
  useEffect(() => {
    if (stepId !== 'leave') return
    const click = (event: MouseEvent) => {
      if (event.target instanceof Element && event.target.closest('[data-demo-leave]')) dispatch({ type: 'act', action: 'leaveClassroom' })
    }
    document.addEventListener('click', click, true)
    return () => document.removeEventListener('click', click, true)
  }, [stepId, dispatch])

  const find = useCallback(
    () =>
      classroomTarget(
        run?.stage ?? '',
        stepId ?? '',
        (panel) => (panel === 'chat' ? tChat('classroom.demo.chat.tab') : tChat('classroom.board.title')),
        (key, values) => t(key, values),
      ),
    [run?.stage, stepId, t, tChat],
  )
  if (!run) return null
  if (run.phase !== 'step') {
    return <GuideTalk key={run.phase} run={run} onAnswer={(yes) => dispatch({ type: 'answer', yes })} onClose={() => dispatch({ type: 'close' })} />
  }
  const step = currentStep(run)
  if (step?.surface !== 'classroom') return null
  const onNext = () => {
    // Out of the classroom: Next takes the student back to the map, where Murmi asks about the next part.
    if (step.nextPerforms === 'leaveClassroom') {
      dispatch({ type: 'act', action: 'leaveClassroom' })
      navigate(backTo)
      return
    }
    dispatch({ type: 'next' })
  }
  return (
    <GuideStep
      run={run}
      find={find}
      words={{ leave: tChat('classroom.demo.leave') }}
      onNext={onNext}
      onBack={() => dispatch({ type: 'back' })}
      onSkip={() => dispatch({ type: 'skip' })}
    />
  )
}
