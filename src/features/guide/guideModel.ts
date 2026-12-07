/*
 * Murmi's guide (#787): one continuous, step-by-step walk through the app,
 * cut into stages, as pure data and a pure reducer. Nothing here draws or
 * waits: the screens draw each step beside the element it is about (the star
 * map: `MapGuideStep.tsx`; a cluster's route: `RouteGuide.tsx`; the map
 * page's Ask bar and corners, and the demo classroom: `PageGuideStep.tsx`),
 * tell the guide what the student did (`act`) and where they are (`at`), and
 * the store (`src/store/guideStore.ts`) keeps the run and remembers the
 * progress per account (`guideProgress.ts`).
 *
 * The rules, as the product owner set them (2026-12-07):
 *
 *   - No step ever moves on by itself: no timer. A step moves on when the
 *     student does what it shows (`act`, an action the step lists in
 *     `advanceOn`) or presses Next. Back goes one step back on the same
 *     screen; Skip ends the stage.
 *   - A stage ends with a question: on to the next part? Yes starts it; No
 *     (or Skip) has Murmi say once where to come back: the star in the
 *     bottom-left corner of the star map (`later`). After the last part Murmi
 *     says the guide is complete (`later`, `done`).
 *   - Stage one starts by itself, once per account, on a student's first
 *     whole view of a sky of clusters; every other start is the student's
 *     own (Yes, or the star's menu).
 *   - Murmi only points and explains: no question is ever sent, no recording
 *     started, no file picker opened, no review begun for the student. Each
 *     of those is the student's own tap, and counts when they make it.
 *
 * Adding a stage: its steps here (an id, the surface it is drawn on, the
 * actions that move it on), its words (`starmap.json`,
 * `guide.steps.<stage>.<step>`) and an anchor for each step on its screen. A
 * stage with no steps is listed in the menu as coming, and starts nothing.
 */

/**
 * Where a step is drawn: the star map's sky (`map`), one cluster's route
 * scene over it (`route`), the map page around the sky -- Ask's bar, Ask
 * risen, the corners -- in a layer over all of it (`ask`), or the demo
 * classroom (`classroom`).
 */
export type GuideSurface = 'map' | 'route' | 'ask' | 'classroom'

/** The screens a student can be on: the map page (its sky and Ask), a cluster's route, the demo classroom. */
export type GuideScreen = 'map' | 'route' | 'classroom'

/** The screen a surface is on: the Ask layer is the map page's. */
export function screenOf(surface: GuideSurface): GuideScreen {
  return surface === 'ask' ? 'map' : surface
}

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
  /** Ask's field focused or typed in by the student (nothing is sent). */
  | 'askField'
  /** Ask's microphone pressed by the student. */
  | 'askMic'
  /** Ask's "+" menu opened by the student. */
  | 'askAdd'
  /** Into the demo classroom. */
  | 'openClassroom'
  /** Out of the demo classroom. */
  | 'leaveClassroom'
  /** A message sent to the demo teacher. */
  | 'chatSent'
  /** The demo teacher answered. */
  | 'chatReply'
  /** A line drawn with the pen on the demo board. */
  | 'draw'
  /** A line drawn with the pen while a photo is on the demo board: the task marked. */
  | 'markPhoto'
  /** A pen colour picked. */
  | 'pickColor'
  /** Something rubbed out with the eraser. */
  | 'erase'
  /** The demo board wiped. */
  | 'clearBoard'
  /** A photo put on the demo board. */
  | 'photo'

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
   * back to the star map, into or out of the demo classroom); or the step's
   * gesture the guide can make itself (back to the whole view).
   */
  nextPerforms?: GuideAction
  /**
   * The step is about the gold ring, which only the whole view draws: it is
   * shown on the whole view of the galaxy holding the guide's cluster, and
   * the guide brings the map back there when the step comes up away from it.
   */
  wholeView?: boolean
}

export const GUIDE_STAGE_IDS = ['map', 'practise', 'ask', 'classroom', 'advanced'] as const
export type GuideStageId = (typeof GUIDE_STAGE_IDS)[number]

export type GuideStageDef = {
  id: GuideStageId
  /** Empty: listed as coming, starts nothing yet. */
  steps: readonly GuideStepDef[]
}

/** The stages, in order. */
export const GUIDE_STAGES: readonly GuideStageDef[] = [
  {
    id: 'map',
    steps: [
      // The gold ring round a cluster is its learning route: a ghost hand taps it (a tap of the student's own is the enter step's).
      { id: 'ring', surface: 'map', wholeView: true },
      { id: 'zoom', surface: 'map', advanceOn: ['zoomIn'] },
      // Zoomed in, any star may be chosen.
      { id: 'explore', surface: 'map', advanceOn: ['pickStar'] },
      // Next zooms out for the student; the step is done once the map really is at its whole view.
      { id: 'overview', surface: 'map', advanceOn: ['zoomOut'], nextPerforms: 'zoomOut' },
      { id: 'enter', surface: 'map', advanceOn: ['openRoute'], nextPerforms: 'openRoute', wholeView: true },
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
      { id: 'open', surface: 'map', advanceOn: ['openRoute'], nextPerforms: 'openRoute', wholeView: true },
      { id: 'star', surface: 'route', advanceOn: ['pickStar', 'pickBranch'] },
      { id: 'card', surface: 'route' },
      // Murmi stops at the button: the student taps it when ready, the guide never does.
      { id: 'practise', surface: 'route', endsOn: ['practise'] },
      { id: 'progress', surface: 'route' },
      { id: 'leave', surface: 'route', advanceOn: ['leaveRoute'], nextPerforms: 'leaveRoute' },
    ],
  },
  {
    id: 'ask',
    steps: [
      // Ask's bar on the map page: the field, the microphone (passed on a device without one), the "+" and what it adds.
      { id: 'field', surface: 'ask', advanceOn: ['askField'] },
      { id: 'mic', surface: 'ask', advanceOn: ['askMic'] },
      { id: 'add', surface: 'ask', advanceOn: ['askAdd'] },
      { id: 'sources', surface: 'ask' },
    ],
  },
  {
    id: 'classroom',
    steps: [
      // "Ask a teacher" under an answer (its picture, with none on screen); the two ways a teacher helps.
      { id: 'teacher', surface: 'ask' },
      { id: 'ways', surface: 'ask' },
      { id: 'try', surface: 'ask', advanceOn: ['openClassroom'], nextPerforms: 'openClassroom' },
      // In the demo classroom: write to the demo teacher, the whiteboard, the way out.
      { id: 'chat', surface: 'classroom', advanceOn: ['chatReply'] },
      { id: 'board', surface: 'classroom', advanceOn: ['draw', 'markPhoto'] },
      { id: 'leave', surface: 'classroom', advanceOn: ['leaveClassroom'], nextPerforms: 'leaveClassroom' },
    ],
  },
  {
    id: 'advanced',
    steps: [
      // Reviews and mistakes, on the map page: where they are; no review is started for the student.
      { id: 'review', surface: 'ask' },
      { id: 'mistakes', surface: 'ask' },
      { id: 'open', surface: 'ask', advanceOn: ['openClassroom'], nextPerforms: 'openClassroom' },
      // The whiteboard's tools, in the demo classroom; the guide ends there.
      { id: 'pen', surface: 'classroom', advanceOn: ['draw', 'markPhoto'] },
      { id: 'eraser', surface: 'classroom', advanceOn: ['erase'] },
      { id: 'clear', surface: 'classroom', advanceOn: ['clearBoard'] },
      { id: 'photo', surface: 'classroom', advanceOn: ['photo'] },
      { id: 'mark', surface: 'classroom', advanceOn: ['markPhoto'] },
    ],
  },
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

/** Where stage one reaches a cluster's route: its first step there. */
export const MAP_ROUTE_PART = stageOf('map').steps.findIndex((step) => step.surface === 'route')

/**
 * Stage one has taken the student into a route: walked to its end, or left
 * there. A newcomer's landing (#769) then has nothing left to show them: the
 * guide opened the recommended cluster on its star.
 */
export function routeShown(progress: GuideProgress): boolean {
  return progress.done.includes('map') || (progress.resume?.stage === 'map' && progress.resume.index >= MAP_ROUTE_PART)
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
  /**
   * Murmi says once where to come back (the star's menu): after No, after
   * Skip, with a next part still being built (`more`), or after the last part
   * (`done`: the guide is complete).
   */
  | { phase: 'later'; stage: GuideStageId; reason: 'no' | 'skip' | 'more' | 'done' }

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
  | { type: 'at'; surface: GuideScreen }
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
  if (next) return { run: { phase: 'ask', stage, next }, progress }
  // The last part there is: the guide is complete, unless a later part is still being built.
  const coming = GUIDE_STAGE_IDS.slice(GUIDE_STAGE_IDS.indexOf(stage) + 1).some((id) => !isReady(id))
  return { run: { phase: 'later', stage, reason: coming ? 'more' : 'done' }, progress }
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
  const screen = screenOf(step.surface)
  /** A step on the screen the student is on now. */
  const here = (other: GuideStepDef | undefined) => other !== undefined && screenOf(other.surface) === screen
  switch (event.type) {
    case 'next':
      return go(state, run.stage, run.index + 1, 1)
    case 'back':
      // One step back, on the same screen only: the other screen is reached by doing, not by Back.
      return here(steps[run.index - 1]) ? toStep(state, run.stage, run.index - 1, -1) : state
    case 'skip':
      return { ...state, run: { phase: 'later', stage: run.stage, reason: 'skip' } }
    case 'absent': {
      if (run.dir === -1 && here(steps[run.index - 1])) return toStep(state, run.stage, run.index - 1, -1)
      return go(state, run.stage, run.index + 1, 1)
    }
    case 'act': {
      if (step.endsOn?.includes(event.action)) return finish(state, run.stage, false)
      // This step, or a later one on the same screen, waiting for it: done, on to the one after.
      for (let i = run.index; i < steps.length && here(steps[i]); i += 1) {
        if (steps[i].advanceOn?.includes(event.action)) return go(state, run.stage, i + 1, 1)
      }
      return state
    }
    case 'at': {
      if (screen === event.surface) return state
      // Gone back the way they came (a route left mid-stage): the last step on this screen before; else the first after.
      for (let i = run.index - 1; i >= 0; i -= 1) if (screenOf(steps[i].surface) === event.surface) return toStep(state, run.stage, i, 1)
      for (let i = run.index + 1; i < steps.length; i += 1) if (screenOf(steps[i].surface) === event.surface) return toStep(state, run.stage, i, 1)
      return state
    }
  }
}
