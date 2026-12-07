/*
 * Murmi's guide (#787): one continuous, step-by-step walk through the app,
 * cut into stages, as pure data and a pure reducer. Nothing here draws or
 * waits: the screens draw each step beside the element it is about (the star
 * map: `MapGuideStep.tsx`; a cluster's route: `RouteGuide.tsx`), tell the
 * guide what the student did (`act`) and where they are (`at`), and the store
 * (`src/store/guideStore.ts`) keeps the run and remembers the progress per
 * account (`guideProgress.ts`).
 *
 * The rules, as the product owner set them (2026-12-07):
 *
 *   - No step ever moves on by itself: no timer. A step moves on when the
 *     student does what it shows (`act`, an action the step lists in
 *     `advanceOn`) or presses Next. Back goes one step back on the same
 *     screen; Skip ends the stage.
 *   - A stage ends with a question: on to the next part? Yes starts it; No
 *     (or Skip, or no next part yet) has Murmi say once where to come back:
 *     the star in the bottom-left corner of the star map (`later`).
 *   - Stage one starts by itself, once per account, on a student's first
 *     whole view of a sky of clusters; every other start is the student's
 *     own (Yes, or the star's menu).
 *
 * Adding a stage: its steps here (an id, the screen it is on, the actions
 * that move it on), its words (`starmap.json`, `guide.steps.<stage>.<step>`)
 * and an anchor for each step on its screen. A stage with no steps is listed
 * in the menu as coming, and starts nothing.
 */

/** The screens a step is shown on: the star map's whole sky, or one cluster's route scene over it. */
export type GuideSurface = 'map' | 'route'

/** What a student does that a step may be waiting for. */
export type GuideAction =
  /** A cluster's route opened from the star map. */
  | 'openRoute'
  /** The star map zoomed in past its whole view. */
  | 'zoomIn'
  /** The star map back at its whole view. */
  | 'zoomOut'
  /** A star chosen: on the star map, or on a route (its card opens). */
  | 'pickStar'
  /** A side star of a route chosen: a branch opened. */
  | 'pickBranch'
  /** A chapter's header on a route tapped. */
  | 'pickChapter'
  /** An entrance from another cluster on a route tapped. */
  | 'pickEntrance'
  /** The route moved sideways by the student. */
  | 'scrollRoute'
  /** "Back to the star map" from a route. */
  | 'leaveRoute'
  /** A star's "Practise" on its card: the student leaves for the exercise. */
  | 'practise'

export type GuideStepDef = {
  id: string
  surface: GuideSurface
  /** The student's actions that move this step on (to the next one). */
  advanceOn?: readonly GuideAction[]
  /** Actions that end the whole stage as done, with no question after it: the student has left for it. */
  endsOn?: readonly GuideAction[]
  /**
   * Next does what the step shows rather than step past it: the next step is
   * on the other screen, which only this action reaches (open the cluster, go
   * back to the star map).
   */
  nextPerforms?: GuideAction
}

export const GUIDE_STAGE_IDS = ['map', 'practise', 'ask', 'classroom', 'advanced'] as const
export type GuideStageId = (typeof GUIDE_STAGE_IDS)[number]

export type GuideStageDef = {
  id: GuideStageId
  /** Empty: listed as coming, starts nothing yet. */
  steps: readonly GuideStepDef[]
}

/**
 * The stages, in order. 3 to 5 (asking, a teacher and the classroom, the
 * whiteboard and reviews) are coming: their screens (a demo classroom) are
 * being built.
 */
export const GUIDE_STAGES: readonly GuideStageDef[] = [
  {
    id: 'map',
    steps: [
      // The gold ring round a cluster is its learning route: a ghost hand taps it (a tap of the student's own is the enter step's).
      { id: 'ring', surface: 'map' },
      { id: 'zoom', surface: 'map', advanceOn: ['zoomIn'] },
      // Zoomed in, any star may be chosen.
      { id: 'explore', surface: 'map', advanceOn: ['pickStar'] },
      { id: 'overview', surface: 'map', advanceOn: ['zoomOut'] },
      { id: 'enter', surface: 'map', advanceOn: ['openRoute'], nextPerforms: 'openRoute' },
      { id: 'main', surface: 'route', advanceOn: ['scrollRoute'] },
      { id: 'branch', surface: 'route', advanceOn: ['pickBranch'] },
      { id: 'chapter', surface: 'route', advanceOn: ['pickChapter'] },
      { id: 'entrance', surface: 'route', advanceOn: ['pickEntrance'] },
      { id: 'leave', surface: 'route', advanceOn: ['leaveRoute'], nextPerforms: 'leaveRoute' },
    ],
  },
  {
    id: 'practise',
    steps: [
      { id: 'open', surface: 'map', advanceOn: ['openRoute'], nextPerforms: 'openRoute' },
      { id: 'star', surface: 'route', advanceOn: ['pickStar', 'pickBranch'] },
      { id: 'card', surface: 'route' },
      // Murmi stops at the button: the student taps it when ready, the guide never does.
      { id: 'practise', surface: 'route', endsOn: ['practise'] },
      { id: 'progress', surface: 'route' },
      { id: 'leave', surface: 'route', advanceOn: ['leaveRoute'], nextPerforms: 'leaveRoute' },
    ],
  },
  { id: 'ask', steps: [] },
  { id: 'classroom', steps: [] },
  { id: 'advanced', steps: [] },
]

export function stageOf(id: GuideStageId): GuideStageDef {
  return GUIDE_STAGES.find((stage) => stage.id === id)!
}

/** Whether a stage can be started: it has steps. */
export function isReady(id: GuideStageId): boolean {
  return stageOf(id).steps.length > 0
}

/** The stage after `id` that can be started, if any. */
export function nextStage(id: GuideStageId): GuideStageId | null {
  const at = GUIDE_STAGE_IDS.indexOf(id)
  return GUIDE_STAGE_IDS.slice(at + 1).find(isReady) ?? null
}

/** What the guide remembers per account. */
export type GuideProgress = {
  /** Stages walked to their end. */
  done: GuideStageId[]
  /** Stage one has started by itself once: it never does again. */
  started: boolean
  /** Where the student left a stage they did not finish: "Continue where I left off". */
  resume: { stage: GuideStageId; index: number } | null
}

export const NO_PROGRESS: GuideProgress = { done: [], started: false, resume: null }

/** What is on screen now. */
export type GuideRun =
  /** A step of a stage; `dir` is the way the student last moved (a step with nothing to point at is passed that way). */
  | { phase: 'step'; stage: GuideStageId; index: number; dir: 1 | -1 }
  /** The stage is over: on to `next`? */
  | { phase: 'ask'; stage: GuideStageId; next: GuideStageId }
  /** Murmi says once where to come back (the star's menu): after No, after Skip, or with no next part yet. */
  | { phase: 'later'; stage: GuideStageId; reason: 'no' | 'skip' | 'more' }

export type GuideState = { run: GuideRun | null; progress: GuideProgress }

export type GuideEvent =
  | { type: 'start'; stage: GuideStageId; index?: number; auto?: boolean }
  /** "Continue where I left off": the stage left unfinished, else the first not done. */
  | { type: 'continue' }
  | { type: 'next' }
  | { type: 'back' }
  | { type: 'skip' }
  | { type: 'act'; action: GuideAction }
  /** The step's element is not on this screen (a route with no side path): passed, the way the student was going. */
  | { type: 'absent' }
  /** Where the student is now. */
  | { type: 'at'; surface: GuideSurface }
  | { type: 'answer'; yes: boolean }
  /** Murmi's last word heard: the guide goes. */
  | { type: 'close' }

/** The step on screen, or null. */
export function currentStep(run: GuideRun | null): GuideStepDef | null {
  if (!run || run.phase !== 'step') return null
  return stageOf(run.stage).steps[run.index] ?? null
}

function toStep(state: GuideState, stage: GuideStageId, index: number, dir: 1 | -1): GuideState {
  return {
    run: { phase: 'step', stage, index, dir },
    progress: { ...state.progress, resume: { stage, index } },
  }
}

/** The stage walked to its end: remembered as done, and the question (or, with no next part, where to come back). */
function finish(state: GuideState, stage: GuideStageId, ask = true): GuideState {
  const done = state.progress.done.includes(stage) ? state.progress.done : [...state.progress.done, stage]
  const progress = { ...state.progress, done, resume: null }
  if (!ask) return { run: null, progress }
  const next = nextStage(stage)
  return { run: next ? { phase: 'ask', stage, next } : { phase: 'later', stage, reason: 'more' }, progress }
}

function go(state: GuideState, stage: GuideStageId, index: number, dir: 1 | -1): GuideState {
  const steps = stageOf(stage).steps
  if (index >= steps.length) return finish(state, stage)
  return toStep(state, stage, Math.max(0, index), dir)
}

export function startState(state: GuideState, stage: GuideStageId, index = 0): GuideState {
  const steps = stageOf(stage).steps
  if (steps.length === 0) return state
  const started = { ...state, progress: { ...state.progress, started: true } }
  return toStep(started, stage, Math.min(Math.max(0, index), steps.length - 1), 1)
}

export function guideReducer(state: GuideState, event: GuideEvent): GuideState {
  const run = state.run
  switch (event.type) {
    case 'start':
      if (event.auto && state.progress.started) return state
      return startState(state, event.stage, event.index)
    case 'continue': {
      const resume = state.progress.resume
      if (resume && isReady(resume.stage)) return startState(state, resume.stage, resume.index)
      const first = GUIDE_STAGE_IDS.find((id) => isReady(id) && !state.progress.done.includes(id))
      return first ? startState(state, first) : state
    }
    case 'answer':
      if (run?.phase !== 'ask') return state
      return event.yes ? startState(state, run.next) : { ...state, run: { phase: 'later', stage: run.stage, reason: 'no' } }
    case 'close':
      return run?.phase === 'step' ? state : { ...state, run: null }
    default:
      break
  }
  if (run?.phase !== 'step') return state
  const steps = stageOf(run.stage).steps
  const step = steps[run.index]
  switch (event.type) {
    case 'next':
      return go(state, run.stage, run.index + 1, 1)
    case 'back': {
      // One step back, on the same screen only: the other screen is reached by doing, not by Back.
      const before = steps[run.index - 1]
      return before && before.surface === step.surface ? toStep(state, run.stage, run.index - 1, -1) : state
    }
    case 'skip':
      return { ...state, run: { phase: 'later', stage: run.stage, reason: 'skip' } }
    case 'absent': {
      if (run.dir === -1 && run.index > 0 && steps[run.index - 1].surface === step.surface) return toStep(state, run.stage, run.index - 1, -1)
      return go(state, run.stage, run.index + 1, 1)
    }
    case 'act': {
      if (step.endsOn?.includes(event.action)) return finish(state, run.stage, false)
      // This step, or a later one on the same screen, waiting for it: done, on to the one after.
      for (let i = run.index; i < steps.length && steps[i].surface === step.surface; i += 1) {
        if (steps[i].advanceOn?.includes(event.action)) return go(state, run.stage, i + 1, 1)
      }
      return state
    }
    case 'at': {
      if (step.surface === event.surface) return state
      // Gone back the way they came (a route left mid-stage): the last step on this screen before; else the first after.
      for (let i = run.index - 1; i >= 0; i -= 1) if (steps[i].surface === event.surface) return toStep(state, run.stage, i, 1)
      for (let i = run.index + 1; i < steps.length; i += 1) if (steps[i].surface === event.surface) return toStep(state, run.stage, i, 1)
      return state
    }
  }
}
