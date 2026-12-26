/*
 * Murmi's guide (#787) as pure rules (`features/guide/guideModel.ts`) and its
 * progress per account (`guideProgress.ts`, `store/guideStore.ts`): steps move
 * on by the student's action or Next only, Back, Skip ends the stage, a
 * stage's end asks about the next, the menu's continue and replay, where the
 * student is (tree, constellation, demo classroom), and the progress
 * remembered per account, whatever the storage does.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import {
  canGoBack,
  currentStep,
  GUIDE_STAGES,
  guideReducer,
  nextStage,
  NO_PROGRESS,
  stageOf,
  type GuideEvent,
  type GuideScreen,
  type GuideStageId,
  type GuideState,
} from '@/features/guide/guideModel'
import { guideKey, readGuideProgress, writeGuideProgress } from '@/features/guide/guideProgress'
import { resetGuide, useGuideStore } from '@/store/guideStore'

const EMPTY: GuideState = { run: null, progress: NO_PROGRESS }
const play = (events: GuideEvent[], from: GuideState = EMPTY) => events.reduce(guideReducer, from)
const stepId = (state: GuideState) => currentStep(state.run)?.id ?? null
const start = (stage: GuideStageId = 'map', index?: number): GuideEvent => ({ type: 'start', stage, index })
/** On a step by its name. */
const on = (stage: GuideStageId, id: string) => play([start(stage, stageOf(stage).steps.findIndex((step) => step.id === id))])
const next: GuideEvent = { type: 'next' }
const back: GuideEvent = { type: 'back' }
const act = (action: Extract<GuideEvent, { type: 'act' }>['action']): GuideEvent => ({ type: 'act', action })
const at = (screen: GuideScreen): GuideEvent => ({ type: 'at', screen })

beforeEach(() => localStorage.clear())
afterEach(() => {
  vi.restoreAllMocks()
  localStorage.clear()
  resetGuide()
})

describe('the stages', () => {
  it('four stages in order, each leading to the next, the last to none', () => {
    expect(GUIDE_STAGES.map((stage) => stage.id)).toEqual(['map', 'ask', 'classroom', 'advanced'])
    expect(nextStage('map')).toBe('ask')
    expect(nextStage('ask')).toBe('classroom')
    expect(nextStage('classroom')).toBe('advanced')
    expect(nextStage('advanced')).toBeNull()
  })

  it('their steps, and where each is drawn', () => {
    const ids = (stage: GuideStageId) => stageOf(stage).steps.map((step) => `${step.surface}:${step.id}`)
    expect(ids('map')).toEqual(['tree:tree', 'tree:next', 'tree:card', 'zone:light', 'zone:star', 'zone:back', 'tree:lighthouse'])
    expect(ids('ask')).toEqual(['ask:field', 'ask:mic', 'ask:add', 'ask:sources'])
    expect(ids('classroom')).toEqual(['ask:teacher', 'ask:ways', 'ask:try', 'classroom:chat', 'classroom:board', 'classroom:leave'])
    expect(ids('advanced')).toEqual([
      'ask:review', 'ask:mistakes', 'ask:open',
      'classroom:pen', 'classroom:eraser', 'classroom:clear', 'classroom:photo', 'classroom:mark',
    ])
  })

  it('Next only ever moves the student about: nothing is sent, recorded, picked or begun for them', () => {
    const performs = GUIDE_STAGES.flatMap((stage) => stage.steps.flatMap((step) => step.nextPerforms ?? []))
    expect(new Set(performs)).toEqual(new Set(['pickConstellation', 'openConstellation', 'pickStar', 'backToTree', 'openClassroom', 'leaveClassroom']))
    expect(stageOf('map').steps.find((step) => step.id === 'star')?.nextPerforms).toBeUndefined()
    expect(stageOf('map').steps.find((step) => step.id === 'lighthouse')?.nextPerforms).toBeUndefined()
  })
})

describe('the steps', () => {
  it('start on the first step, remembered as started and where it is', () => {
    const state = play([start()])
    expect(stepId(state)).toBe('tree')
    expect(state.progress).toEqual({ done: [], started: true, resume: { stage: 'map', index: 0 } })
  })

  it('the first stage starts by itself only once; the student’s own start always does', () => {
    const auto: GuideEvent = { type: 'start', stage: 'map', auto: true }
    const skipped = play([auto, { type: 'skip' }, { type: 'close' }])
    expect(skipped.run).toBeNull()
    expect(play([auto], skipped)).toBe(skipped)
    expect(stepId(play([start()], skipped))).toBe('tree')
  })

  it('the map stage by the student’s own doing: a constellation picked, opened, a star chosen, back at the tree, the lighthouses', () => {
    let state = play([start(), act('pickConstellation')])
    // Picked on the very first step: that is the second step done too.
    expect(stepId(state)).toBe('card')
    state = play([at('tree')], state)
    expect(stepId(state)).toBe('card')
    state = play([at('zone')], state)
    expect(stepId(state)).toBe('light')
    state = play([act('pickStar')], state)
    expect(stepId(state)).toBe('star')
    state = play([next], state)
    expect(stepId(state)).toBe('back')
    state = play([at('tree')], state)
    expect(stepId(state)).toBe('lighthouse')
    state = play([act('openLighthouse')], state)
    expect(state.run).toEqual({ phase: 'ask', stage: 'map', next: 'ask' })
    expect(state.progress).toMatchObject({ done: ['map'], resume: null })
  })

  it('doing something a step does not show moves nothing', () => {
    const light = on('map', 'light')
    expect(play([act('pickConstellation')], light)).toBe(light)
    expect(play([act('openLighthouse')], light)).toBe(light)
    expect(play([act('startStar')], on('map', 'tree'))).toEqual(on('map', 'tree'))
  })

  it('Start pressed on the star’s card, or its island gone into (#859): the stage is done, no question', () => {
    for (const id of ['light', 'star', 'back']) {
      const left = play([act('startStar')], on('map', id))
      expect(left.run, id).toBeNull()
      expect(left.progress, id).toMatchObject({ done: ['map'], resume: null })
    }
  })

  it('a card closed: back at the step that opens it', () => {
    expect(stepId(play([{ type: 'lost' }], on('map', 'card')))).toBe('next')
    expect(stepId(play([{ type: 'lost' }], on('map', 'star')))).toBe('light')
    const back_ = on('map', 'back')
    expect(play([{ type: 'lost' }], back_)).toBe(back_)
  })

  it('left for the tree: before a star was looked at, back to the card; after, on to the lighthouses', () => {
    expect(stepId(play([at('tree')], on('map', 'light')))).toBe('card')
    expect(stepId(play([at('tree')], on('map', 'star')))).toBe('lighthouse')
    expect(stepId(play([at('tree')], on('map', 'back')))).toBe('lighthouse')
    // Into a constellation some other way (the search) before one was picked: the constellation's first step.
    expect(stepId(play([at('zone')], on('map', 'tree')))).toBe('light')
  })

  it('Back goes one step back, not before the first, nor out of the classroom', () => {
    expect(stepId(play([back], on('map', 'card')))).toBe('next')
    expect(stepId(play([back], on('map', 'light')))).toBe('card')
    const first = play([start()])
    expect(play([back], first)).toBe(first)
    expect(canGoBack(first.run)).toBe(false)
    const inside = on('classroom', 'chat')
    expect(play([back], inside)).toBe(inside)
    expect(canGoBack(inside.run)).toBe(false)
    expect(canGoBack(on('classroom', 'board').run)).toBe(true)
  })

  it('a step with nothing to point at is passed the way the student was going', () => {
    expect(stepId(play([{ type: 'absent' }], on('ask', 'mic')))).toBe('add')
    expect(stepId(play([back, { type: 'absent' }], on('ask', 'add')))).toBe('field')
    // No lighthouses: the stage is over.
    expect(play([{ type: 'absent' }], on('map', 'lighthouse')).run).toMatchObject({ phase: 'ask' })
  })

  it('Skip ends the stage: Murmi says where to come back, and Continue finds the step', () => {
    const skipped = play([{ type: 'skip' }], on('map', 'light'))
    expect(skipped.run).toEqual({ phase: 'later', stage: 'map', reason: 'skip' })
    expect(skipped.progress.done).toEqual([])
    expect(play([next, act('pickStar'), at('tree'), { type: 'absent' }], skipped)).toBe(skipped)
    const closed = play([{ type: 'close' }], skipped)
    expect(closed.run).toBeNull()
    expect(stepId(play([{ type: 'continue' }], closed))).toBe('light')
  })

  it('the question: Yes starts the next stage, No has Murmi say where to come back', () => {
    const asked = play([next], on('map', 'lighthouse'))
    expect(asked.run).toEqual({ phase: 'ask', stage: 'map', next: 'ask' })
    expect(play([{ type: 'answer', yes: true }], asked).run).toMatchObject({ phase: 'step', stage: 'ask', index: 0 })
    const no = play([{ type: 'answer', yes: false }], asked)
    expect(no.run).toEqual({ phase: 'later', stage: 'map', reason: 'no' })
    expect(play([{ type: 'close' }], no).run).toBeNull()
  })

  it('asking: the field, the microphone, the "+" by the student’s doing', () => {
    expect(stepId(play([act('askField')], on('ask', 'field')))).toBe('mic')
    expect(stepId(play([act('askMic')], on('ask', 'mic')))).toBe('add')
    expect(stepId(play([act('askAdd')], on('ask', 'add')))).toBe('sources')
    expect(stepId(play([act('draw')], on('ask', 'field')))).toBe('field')
    expect(play([next], on('ask', 'sources')).run).toEqual({ phase: 'ask', stage: 'ask', next: 'classroom' })
  })

  it('a teacher: into the classroom, the demo teacher’s answer, a line on the board, out again; then the question', () => {
    let state = play([at('classroom')], on('classroom', 'try'))
    expect(stepId(state)).toBe('chat')
    state = play([act('chatReply')], state)
    expect(stepId(state)).toBe('board')
    state = play([act('draw')], state)
    expect(stepId(state)).toBe('leave')
    expect(play([act('leaveClassroom')], state).run).toEqual({ phase: 'ask', stage: 'classroom', next: 'advanced' })
    // Out early: the step that leads in.
    expect(stepId(play([at('tree')], on('classroom', 'board')))).toBe('try')
    // Ask's steps are the map page's, at the tree or in a constellation.
    expect(stepId(play([at('zone')], on('ask', 'add')))).toBe('add')
  })

  it('advanced: pen, eraser, clear, a photo, the task marked; then the guide is complete, no question', () => {
    let state = play([start('advanced'), at('classroom')])
    expect(stepId(state)).toBe('pen')
    state = play([act('draw')], state)
    expect(stepId(state)).toBe('eraser')
    expect(stepId(play([act('draw')], state))).toBe('eraser')
    state = play([act('erase'), act('clearBoard'), act('photo')], state)
    expect(stepId(state)).toBe('mark')
    expect(stepId(play([act('draw')], state))).toBe('mark')
    const done = play([act('markPhoto')], state)
    expect(done.run).toEqual({ phase: 'later', stage: 'advanced', reason: 'done' })
    expect(done.progress).toMatchObject({ done: ['advanced'], resume: null })
  })

  it('the menu: continue where the student left off, else the first stage not done; any stage again', () => {
    expect(stepId(play([{ type: 'continue' }]))).toBe('tree')
    const mapDone = play([next, { type: 'answer', yes: false }, { type: 'close' }], on('map', 'lighthouse'))
    expect(play([{ type: 'continue' }], mapDone).run).toMatchObject({ stage: 'ask', index: 0 })
    expect(play([start()], mapDone).run).toMatchObject({ stage: 'map', index: 0 })
    let all = mapDone
    for (const stage of ['ask', 'classroom', 'advanced'] as const) {
      all = play([start(stage, stageOf(stage).steps.length - 1), next, { type: 'close' }], all)
    }
    expect(all.progress.done).toEqual(['map', 'ask', 'classroom', 'advanced'])
    expect(play([{ type: 'continue' }], all)).toBe(all)
  })
})

describe('the progress, per account', () => {
  it('written and read back; another account has its own', () => {
    writeGuideProgress('a', { done: ['map'], started: true, resume: { stage: 'ask', index: 2 } })
    expect(readGuideProgress('a')).toEqual({ done: ['map'], started: true, resume: { stage: 'ask', index: 2 } })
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

  it('the store reads an account, writes every change through, and keeps the run when another screen of the same account comes', () => {
    const store = () => useGuideStore.getState()
    store().dispatch(start())
    expect(store().run).toBeNull()
    store().enter('a')
    store().dispatch(start())
    store().dispatch(next)
    expect(readGuideProgress('a')).toEqual({ done: [], started: true, resume: { stage: 'map', index: 1 } })
    store().enter('a')
    expect(store().run).toMatchObject({ stage: 'map', index: 1 })
    // Another account: its own progress, and no run of anybody else's.
    store().enter('b')
    expect(store().run).toBeNull()
    expect(store().progress).toEqual(NO_PROGRESS)
    // Signed out: nothing is held.
    store().enter('a')
    store().dispatch(start())
    resetGuide()
    expect(store()).toMatchObject({ ownerId: null, run: null, progress: NO_PROGRESS })
  })
})
