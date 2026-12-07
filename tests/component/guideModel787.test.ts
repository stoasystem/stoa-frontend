/*
 * Murmi's guide (#787) as pure rules (`features/guide/guideModel.ts`) and its
 * progress per account (`guideProgress.ts`, `store/guideStore.ts`): steps move
 * on by the student's action or Next only, Back stays on the same screen, Skip
 * ends the stage, a stage's end asks about the next, the menu's continue and
 * replay of every stage, the guide complete after the last, the run carried
 * between the map and the demo classroom, and the progress remembered per
 * account, whatever the storage does.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import {
  currentStep,
  GUIDE_STAGES,
  guideReducer,
  isReady,
  nextStage,
  NO_PROGRESS,
  stageOf,
  type GuideEvent,
  type GuideStageId,
  type GuideState,
} from '@/features/guide/guideModel'
import { guideKey, readGuideProgress, writeGuideProgress } from '@/features/guide/guideProgress'
import { resetGuideStore, useGuideStore } from '@/store/guideStore'

const EMPTY: GuideState = { run: null, progress: NO_PROGRESS }
const play = (events: GuideEvent[], from: GuideState = EMPTY) => events.reduce(guideReducer, from)
const stepId = (state: GuideState) => currentStep(state.run)?.id ?? null
const start = (stage: GuideStageId = 'map', index?: number): GuideEvent => ({ type: 'start', stage, index })
const next: GuideEvent = { type: 'next' }
const act = (action: Extract<GuideEvent, { type: 'act' }>['action']): GuideEvent => ({ type: 'act', action })

beforeEach(() => localStorage.clear())
afterEach(() => {
  vi.restoreAllMocks()
  localStorage.clear()
  resetGuideStore()
})

describe('the stages', () => {
  it('five stages in order, each with its steps; each leads to the next, the last to none', () => {
    expect(GUIDE_STAGES.map((stage) => stage.id)).toEqual(['map', 'practise', 'ask', 'classroom', 'advanced'])
    expect(GUIDE_STAGES.filter((stage) => isReady(stage.id)).map((stage) => stage.id)).toEqual(['map', 'practise', 'ask', 'classroom', 'advanced'])
    expect(nextStage('map')).toBe('practise')
    expect(nextStage('practise')).toBe('ask')
    expect(nextStage('ask')).toBe('classroom')
    expect(nextStage('classroom')).toBe('advanced')
    expect(nextStage('advanced')).toBeNull()
  })

  it('stage 3 on Ask’s bar; stage 4 from "Ask a teacher" into the demo classroom and out; stage 5 from the reviews into the classroom’s tools', () => {
    const ids = (stage: GuideStageId) => stageOf(stage).steps.map((step) => `${step.surface}:${step.id}`)
    expect(ids('ask')).toEqual(['ask:field', 'ask:mic', 'ask:add', 'ask:sources'])
    expect(ids('classroom')).toEqual(['ask:teacher', 'ask:ways', 'ask:try', 'classroom:chat', 'classroom:board', 'classroom:leave'])
    expect(ids('advanced')).toEqual([
      'ask:review', 'ask:mistakes', 'ask:open',
      'classroom:pen', 'classroom:eraser', 'classroom:clear', 'classroom:photo', 'classroom:mark',
    ])
    // The way into the classroom and out of it: Next does it, as the student's own tap would.
    expect(stageOf('classroom').steps.find((step) => step.id === 'try')?.nextPerforms).toBe('openClassroom')
    expect(stageOf('classroom').steps.find((step) => step.id === 'leave')?.nextPerforms).toBe('leaveClassroom')
    expect(stageOf('advanced').steps.find((step) => step.id === 'open')?.nextPerforms).toBe('openClassroom')
    // Nothing the guide would have to do for the student: no step ends on sending, recording or picking.
    for (const stage of GUIDE_STAGES) for (const step of stage.steps) expect(step.nextPerforms ?? 'openRoute').toMatch(/^(openRoute|leaveRoute|openClassroom|leaveClassroom|zoomOut)$/)
  })

  it('stage 1 spans the map and the route and ends at the way back; stage 2 opens a route and practises', () => {
    expect(stageOf('map').steps.map((step) => `${step.surface}:${step.id}`)).toEqual([
      'map:ring', 'map:zoom', 'map:explore', 'map:overview', 'map:enter',
      'route:main', 'route:branch', 'route:chapter', 'route:entrance', 'route:leave',
    ])
    expect(stageOf('practise').steps.map((step) => `${step.surface}:${step.id}`)).toEqual([
      'map:open', 'route:star', 'route:card', 'route:practise', 'route:progress', 'route:leave',
    ])
  })
})

describe('the steps', () => {
  it('start on the first step, remembered as started and where it is', () => {
    const state = play([start()])
    expect(stepId(state)).toBe('ring')
    expect(state.progress).toEqual({ done: [], started: true, resume: { stage: 'map', index: 0 } })
  })

  it('the first stage starts by itself only once', () => {
    const auto: GuideEvent = { type: 'start', stage: 'map', auto: true }
    const skipped = play([auto, { type: 'skip' }, { type: 'close' }])
    expect(skipped.run).toBeNull()
    expect(play([auto], skipped)).toBe(skipped)
    // The student's own start always starts it.
    expect(stepId(play([start()], skipped))).toBe('ring')
  })

  it('Next moves one step on; Back one step back, on the same screen only', () => {
    expect(play([start(), next, next].slice(0)).run).toMatchObject({ index: 2 })
    expect(stepId(play([start(), next, next, { type: 'back' }]))).toBe('zoom')
    // Nothing before the first step.
    expect(play([start(), { type: 'back' }]).run).toMatchObject({ index: 0 })
    // The route's first step does not go back to the map: that is the student's way back.
    const main = play([start('map', 5)])
    expect(stepId(main)).toBe('main')
    expect(play([{ type: 'back' }], main)).toBe(main)
  })

  it('the student doing what a step shows moves it on; doing something else does not', () => {
    const zoom = play([start('map', 1)])
    expect(stepId(play([act('zoomIn')], zoom))).toBe('explore')
    expect(play([act('pickBranch')], zoom)).toBe(zoom)
    expect(stepId(play([act('pickStar')], play([start('map', 2)])))).toBe('overview')
    expect(stepId(play([act('zoomOut')], play([start('map', 3)])))).toBe('enter')
    expect(stepId(play([act('openRoute')], play([start('map', 4)])))).toBe('main')
    expect(stepId(play([act('scrollRoute')], main()))).toBe('branch')
    function main() {
      return play([start('map', 5)])
    }
  })

  it('doing a later step of the same screen early skips ahead to after it, never onto the other screen', () => {
    // The ringed cluster tapped on the first step: into the route.
    expect(stepId(play([start(), act('openRoute')]))).toBe('main')
    // Zoomed out while exploring: past the overview.
    expect(stepId(play([start('map', 2), act('zoomOut')]))).toBe('enter')
    // A side star opened while on the main line: past the side paths.
    expect(stepId(play([start('map', 5), act('pickBranch')]))).toBe('chapter')
    // The route's way back is not on the map's steps.
    const ring = play([start()])
    expect(play([act('leaveRoute')], ring)).toBe(ring)
  })

  it('a step with nothing to point at is passed the way the student was going', () => {
    expect(stepId(play([start('map', 7), { type: 'absent' }]))).toBe('entrance')
    expect(stepId(play([start('map', 8), { type: 'back' }, { type: 'absent' }]))).toBe('branch')
  })

  it('where the student is: a step on the other screen gives way to the nearest one on this one', () => {
    // Left the route mid-stage (the browser's back): the step that leads into it.
    expect(stepId(play([start('map', 7), { type: 'at', surface: 'map' }]))).toBe('enter')
    // In a route on a map step: the route's first step.
    expect(stepId(play([start(), { type: 'at', surface: 'route' }]))).toBe('main')
    const ring = play([start()])
    expect(play([{ type: 'at', surface: 'map' }], ring)).toBe(ring)
  })

  it('Skip ends the stage: Murmi says where to come back, and Continue finds the step', () => {
    const skipped = play([start(), next, next, { type: 'skip' }])
    expect(skipped.run).toEqual({ phase: 'later', stage: 'map', reason: 'skip' })
    expect(skipped.progress.done).toEqual([])
    // Nothing a step listens for moves Murmi between stages.
    expect(play([next, act('zoomIn'), { type: 'absent' }], skipped)).toBe(skipped)
    const closed = play([{ type: 'close' }], skipped)
    expect(closed.run).toBeNull()
    expect(stepId(play([{ type: 'continue' }], closed))).toBe('explore')
  })

  it('the stage walked to its end: done, and the question; Yes starts the next, No has Murmi say where to come back', () => {
    const asked = play([start('map', 9), act('leaveRoute')])
    expect(asked.run).toEqual({ phase: 'ask', stage: 'map', next: 'practise' })
    expect(asked.progress).toMatchObject({ done: ['map'], resume: null })
    const yes = play([{ type: 'answer', yes: true }], asked)
    expect(yes.run).toMatchObject({ phase: 'step', stage: 'practise', index: 0 })
    const no = play([{ type: 'answer', yes: false }], asked)
    expect(no.run).toEqual({ phase: 'later', stage: 'map', reason: 'no' })
    expect(play([{ type: 'close' }], no).run).toBeNull()
  })

  it('Next on the last step ends the stage too', () => {
    expect(play([start('map', 9), next]).run).toMatchObject({ phase: 'ask' })
  })

  it('stage 2 walked to its end asks about stage 3', () => {
    const done = play([start('practise', 5), act('leaveRoute')])
    expect(done.run).toEqual({ phase: 'ask', stage: 'practise', next: 'ask' })
    expect(done.progress.done).toEqual(['practise'])
  })

  it('the last stage: no question, Murmi says the guide is complete', () => {
    const done = play([start('advanced', 7), act('markPhoto')])
    expect(done.run).toEqual({ phase: 'later', stage: 'advanced', reason: 'done' })
    expect(done.progress.done).toEqual(['advanced'])
    expect(done.progress.resume).toBeNull()
  })

  it('stage 3: the field, the microphone, the "+" move on by the student’s doing or Next; a device without a microphone passes it', () => {
    expect(stepId(play([start('ask'), act('askField')]))).toBe('mic')
    expect(stepId(play([start('ask', 1), act('askMic')]))).toBe('add')
    expect(stepId(play([start('ask', 2), act('askAdd')]))).toBe('sources')
    expect(stepId(play([start('ask'), next, next]))).toBe('add')
    expect(stepId(play([start('ask', 1), { type: 'absent' }]))).toBe('add')
    // What does not belong to the step moves nothing.
    expect(stepId(play([start('ask'), act('draw')]))).toBe('field')
    expect(play([start('ask', 3), next]).run).toEqual({ phase: 'ask', stage: 'ask', next: 'classroom' })
  })

  it('stage 4: into the classroom, a reply from the demo teacher, a line on the board, out again; then the question', () => {
    const inside = play([start('classroom', 2), act('openClassroom')])
    expect(stepId(inside)).toBe('chat')
    // Sending is not enough: the teacher's answer moves it on.
    expect(stepId(play([act('chatSent')], inside))).toBe('chat')
    const board = play([act('chatReply')], inside)
    expect(stepId(board)).toBe('board')
    const leave = play([act('draw')], board)
    expect(stepId(leave)).toBe('leave')
    expect(play([act('leaveClassroom')], leave).run).toEqual({ phase: 'ask', stage: 'classroom', next: 'advanced' })
    // Back stays in the classroom: not back out to the map.
    expect(stepId(play([{ type: 'back' }], inside))).toBe('chat')
  })

  it('stage 5 in the classroom: pen, eraser, clear, a photo, the task marked; a line with no photo on the board does not mark it', () => {
    let state = play([start('advanced', 3)])
    expect(stepId(state)).toBe('pen')
    state = play([act('draw')], state)
    expect(stepId(state)).toBe('eraser')
    // A pen line on the eraser's step moves nothing.
    expect(stepId(play([act('draw')], state))).toBe('eraser')
    state = play([act('erase'), act('clearBoard'), act('photo')], state)
    expect(stepId(state)).toBe('mark')
    expect(stepId(play([act('draw')], state))).toBe('mark')
    expect(play([act('markPhoto')], state).run).toEqual({ phase: 'later', stage: 'advanced', reason: 'done' })
  })

  it('a stage started where the student is: stage 5 started in the classroom goes to its classroom part; a classroom step on the map goes back to the way in', () => {
    expect(stepId(play([start('advanced'), { type: 'at', surface: 'classroom' }]))).toBe('pen')
    expect(stepId(play([start('classroom', 4), { type: 'at', surface: 'map' }]))).toBe('try')
    // Ask's layer is the map page's: at the map, its steps stay.
    expect(stepId(play([start('ask', 2), { type: 'at', surface: 'map' }]))).toBe('add')
  })

  it('"Practise" tapped: the stage is done and the guide goes with the student, no question', () => {
    const left = play([start('practise', 3), act('practise')])
    expect(left.run).toBeNull()
    expect(left.progress.done).toEqual(['practise'])
    // Only on that step: earlier, the guide does not end.
    expect(play([start('practise', 1), act('practise')]).run).toMatchObject({ phase: 'step', index: 1 })
  })

  it('the menu: continue where the student left off, else the first stage not done; replay any stage', () => {
    expect(stepId(play([{ type: 'continue' }]))).toBe('ring')
    const mapDone = play([start('map', 9), next, { type: 'answer', yes: false }, { type: 'close' }])
    expect(play([{ type: 'continue' }], mapDone).run).toMatchObject({ stage: 'practise', index: 0 })
    expect(play([start()], mapDone).run).toMatchObject({ stage: 'map', index: 0 })
    for (const stage of ['ask', 'classroom', 'advanced'] as const) expect(play([start(stage)], mapDone).run).toMatchObject({ phase: 'step', stage, index: 0 })
    // Left half way into the classroom: continue finds that step.
    const left = play([start('advanced', 5), { type: 'skip' }, { type: 'close' }], mapDone)
    expect(play([{ type: 'continue' }], left).run).toMatchObject({ stage: 'advanced', index: 5 })
    let all = mapDone
    for (const stage of ['practise', 'ask', 'classroom', 'advanced'] as const) {
      all = play([start(stage, stageOf(stage).steps.length - 1), next, { type: 'close' }], all)
    }
    expect(all.progress.done).toEqual(['map', 'practise', 'ask', 'classroom', 'advanced'])
    expect(play([{ type: 'continue' }], all)).toBe(all)
  })
})

describe('the progress, per account', () => {
  it('written and read back; another account has its own', () => {
    writeGuideProgress('a', { done: ['map'], started: true, resume: { stage: 'practise', index: 2 } })
    expect(readGuideProgress('a')).toEqual({ done: ['map'], started: true, resume: { stage: 'practise', index: 2 } })
    expect(readGuideProgress('b')).toEqual(NO_PROGRESS)
    expect(guideKey('a')).toBe('stoa.guide.a')
  })

  it('what it cannot read is no progress', () => {
    for (const raw of ['not json', 'null', '"x"', JSON.stringify({ done: ['nope'], started: 'yes', resume: { stage: 'moon', index: 1 } })]) {
      localStorage.setItem(guideKey('a'), raw)
      expect(readGuideProgress('a')).toEqual(NO_PROGRESS)
    }
  })

  it('storage that throws: no progress, and writing does not break the page', () => {
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('blocked')
    })
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('blocked')
    })
    expect(readGuideProgress('a')).toEqual(NO_PROGRESS)
    expect(() => writeGuideProgress('a', NO_PROGRESS)).not.toThrow()
  })

  it('the store reads an account, writes every change through, and puts a run away on load', () => {
    const store = useGuideStore.getState()
    // No account yet: nothing happens.
    store.dispatch(start())
    expect(useGuideStore.getState().run).toBeNull()
    useGuideStore.getState().load('a')
    useGuideStore.getState().dispatch(start())
    useGuideStore.getState().dispatch(next)
    expect(readGuideProgress('a')).toEqual({ done: [], started: true, resume: { stage: 'map', index: 1 } })
    useGuideStore.getState().load('a')
    expect(useGuideStore.getState().run).toBeNull()
    expect(useGuideStore.getState().progress.resume).toEqual({ stage: 'map', index: 1 })
    useGuideStore.getState().load('b')
    expect(useGuideStore.getState().progress).toEqual(NO_PROGRESS)
  })

  it('the store: a screen entered reads the account afresh; left, nothing runs; the same mount back at once (strict mode) keeps its run', () => {
    const map = {}
    const store = () => useGuideStore.getState()
    store().enter('a', map)
    store().dispatch(start())
    store().leave(map)
    expect(store().ownerId).toBeNull()
    expect(store().run).toBeNull()
    store().enter('a', map)
    expect(store().run).toMatchObject({ stage: 'map', index: 0 })
    // Another visit (a new mount): the run is put away, the progress kept.
    store().leave(map)
    store().enter('a', {})
    expect(store().run).toBeNull()
    expect(store().progress.started).toBe(true)
  })

  it('the store: the guide taking the student to the demo classroom and back carries the run, whichever screen goes first', () => {
    const store = () => useGuideStore.getState()
    const map = {}
    const classroom = {}
    store().enter('a', map)
    store().dispatch(start('classroom', 2))
    store().dispatch(act('openClassroom'))
    store().carryOver()
    // The map goes, then the classroom comes.
    store().leave(map)
    store().enter('a', classroom)
    expect(store().run).toMatchObject({ stage: 'classroom', index: 3 })
    expect(store().carry).toBe(false)
    // Out again: the map comes before the classroom has gone.
    store().dispatch(act('chatReply'))
    store().dispatch(act('draw'))
    store().dispatch(act('leaveClassroom'))
    store().carryOver()
    const back = {}
    store().enter('a', back)
    store().leave(classroom)
    expect(store().ownerId).toBe('a')
    expect(store().run).toEqual({ phase: 'ask', stage: 'classroom', next: 'advanced' })
    // Another account never takes a run over.
    store().carryOver()
    store().enter('b', {})
    expect(store().run).toBeNull()
  })
})
