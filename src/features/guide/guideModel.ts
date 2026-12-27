/*
 * Murmi's guide (#787): one continuous, step-by-step walk through the app,
 * cut into stages, as pure data and a pure reducer. Nothing here draws or
 * waits: the screens draw each step beside the element it is about
 * (`MapGuide.tsx` on the star map, `ClassroomGuide.tsx` in the demo
 * classroom), tell the guide what the student did (`act`) and where they are
 * (`at`), and the store (`src/store/guideStore.ts`) keeps the run and
 * remembers the progress per account (`guideProgress.ts`).
 *
 * The rules, as the product owner set them (2026-12-07):
 *
 *   - No step ever moves on by itself: no timer. A step moves on when the
 *     student does what it shows (`act`, an action the step lists in
 *     `advanceOn`; or by being where it leads, `at`) or presses Next. Back
 *     goes one step back; Skip ends the stage.
 *   - A stage ends with a question: on to the next part? Yes starts it; No
 *     (or Skip) has Murmi say once where to come back: the star in the
 *     bottom-left corner of the star map (`later`). After the last part Murmi
 *     says the guide is complete (`later`, `done`).
 *   - Stage one starts by itself, once per account, for a student who has
 *     started nothing, on their first time on a subject's star map; every
 *     other start is the student's own (Yes, or the star's menu).
 *   - Murmi only points and explains: no question is ever sent, no recording
 *     started, no file picker opened, no review or exercise begun for the
 *     student. Each of those is the student's own tap, and counts when they
 *     make it.
 *
 * Adding a stage: its steps here, its words (`starmap.json`,
 * `guide.steps.<stage>.<step>`) and an anchor for each step on its screen.
 */

/**
 * Where a step is drawn: the subject's constellation tree (`tree`), one
 * constellation with its stars (`zone`), the map page around either of them
 * -- Ask's bar, Ask risen, the status strip -- (`ask`), or the demo classroom.
 */
export type GuideSurface = 'tree' | 'zone' | 'ask' | 'classroom'

/** Where a student can be: the map page at the tree or in a constellation, or the demo classroom. */
export type GuideScreen = 'tree' | 'zone' | 'classroom'

/** Whether a step's surface is on this screen: the Ask layer is the map page's, tree or constellation. */
export function isOn(surface: GuideSurface, screen: GuideScreen): boolean {
  return surface === 'ask' ? screen !== 'classroom' : surface === screen
}

/** What a student does that a step may be waiting for. */
export type GuideAction =
  /** A constellation picked on the tree: its card opens. */
  | 'pickConstellation'
  /** A star chosen in a constellation: its card opens. */
  | 'pickStar'
  /** A star's Start, Practise or Review on its card, or its island on the planet's map: the student leaves to learn. */
  | 'startStar'
  /** Murmi's lighthouse chat opened from its button. */
  | 'openLighthouse'
  /** Ask's field tapped or typed in by the student (nothing is sent). */
  | 'askField'
  /** Ask's microphone pressed by the student. */
  | 'askMic'
  /** Ask's "+" menu opened by the student. */
  | 'askAdd'
  /** Out of the demo classroom. */
  | 'leaveClassroom'
  /** The demo teacher answered. */
  | 'chatReply'
  /** A line drawn with the pen on the demo board. */
  | 'draw'
  /** A line drawn with the pen while a photo is on the demo board: the task marked. */
  | 'markPhoto'
  /** Something rubbed out with the eraser. */
  | 'erase'
  /** The demo board wiped. */
  | 'clearBoard'
  /** A photo put on the demo board. */
  | 'photo'

/** What Next does for the student on a step that only doing it can finish. */
export type GuidePerform = 'pickConstellation' | 'openConstellation' | 'pickStar' | 'backToTree' | 'openClassroom' | 'leaveClassroom'

export type GuideStepDef = {
  id: string
  surface: GuideSurface
  /** The student's actions that move this step on (to the next one). */
  advanceOn?: readonly GuideAction[]
  /** Actions that end the whole stage as done, with no question after it: the student has left for it. */
  endsOn?: readonly GuideAction[]
  /** Next does what the step shows; the guide moves on once it has happened, as when the student does it. */
  nextPerforms?: GuidePerform
  /** Left for the screen before, this step has done its job: the guide goes on there, not back. */
  leavesOn?: boolean
  /** The step is about a card that is open; closed (`lost`), the guide is back at the step that opens it. */
  onCard?: boolean
}

export const GUIDE_STAGE_IDS = ['map', 'ask', 'classroom', 'advanced'] as const
export type GuideStageId = (typeof GUIDE_STAGE_IDS)[number]

export type GuideStageDef = { id: GuideStageId; steps: readonly GuideStepDef[] }

/** The stages, in order. */
export const GUIDE_STAGES: readonly GuideStageDef[] = [
  {
    id: 'map',
    steps: [
      { id: 'tree', surface: 'tree' },
      { id: 'next', surface: 'tree', advanceOn: ['pickConstellation'], nextPerforms: 'pickConstellation' },
      // Done once the constellation is open (`at` zone).
      { id: 'card', surface: 'tree', nextPerforms: 'openConstellation', onCard: true },
      // On a planet's map a tap goes right into the island, so it ends the stage; Next opens the card there as well.
      { id: 'light', surface: 'zone', advanceOn: ['pickStar'], endsOn: ['startStar'], nextPerforms: 'pickStar' },
      // Murmi stops at the card: its button is the student's to press, and pressing it ends the stage.
      { id: 'star', surface: 'zone', endsOn: ['startStar'], leavesOn: true, onCard: true },
      { id: 'back', surface: 'zone', endsOn: ['startStar'], nextPerforms: 'backToTree', leavesOn: true },
      { id: 'lighthouse', surface: 'tree', advanceOn: ['openLighthouse'] },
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
      { id: 'try', surface: 'ask', nextPerforms: 'openClassroom' },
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
      { id: 'open', surface: 'ask', nextPerforms: 'openClassroom' },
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

/** The stage after `id`, if any. */
export function nextStage(id: GuideStageId): GuideStageId | null {
  return GUIDE_STAGE_IDS[GUIDE_STAGE_IDS.indexOf(id) + 1] ?? null
}

/** What the guide remembers per account. */
export type GuideProgress = {
  /** Stages walked to their end. */
  done: GuideStageId[]
  /** Stage one has started once: it never does by itself again. */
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
  /** Murmi says once where to come back (the star's menu): after No, after Skip, or after the last part (`done`). */
  | { phase: 'later'; stage: GuideStageId; reason: 'no' | 'skip' | 'done' }

export type GuideState = { run: GuideRun | null; progress: GuideProgress }

export type GuideEvent =
  | { type: 'start'; stage: GuideStageId; index?: number; auto?: boolean }
  /** "Continue where I left off": the stage left unfinished, else the first not done. */
  | { type: 'continue' }
  | { type: 'next' }
  | { type: 'back' }
  | { type: 'skip' }
  | { type: 'act'; action: GuideAction }
  /** The step's element is not on this screen (no microphone, no lighthouses): passed, the way the student was going. */
  | { type: 'absent' }
  /** The card the step is about was closed. */
  | { type: 'lost' }
  /** Where the student is now. */
  | { type: 'at'; screen: GuideScreen }
  | { type: 'answer'; yes: boolean }
  /** Murmi's last word heard: the guide goes. */
  | { type: 'close' }

/** The step on screen, or null. */
export function currentStep(run: GuideRun | null): GuideStepDef | null {
  if (!run || run.phase !== 'step') return null
  return stageOf(run.stage).steps[run.index] ?? null
}

/** Both steps can be on one screen: Back between them, or passing one, moves nobody. */
function together(a: GuideStepDef, b: GuideStepDef | undefined): boolean {
  return b !== undefined && (a.surface === 'classroom') === (b.surface === 'classroom')
}

/** Whether Back leads anywhere: the way out of the classroom is its own button, not Back. */
export function canGoBack(run: GuideRun | null): boolean {
  const step = currentStep(run)
  return step !== null && run?.phase === 'step' && together(step, stageOf(run.stage).steps[run.index - 1])
}

function toStep(state: GuideState, stage: GuideStageId, index: number, dir: 1 | -1): GuideState {
  return {
    run: { phase: 'step', stage, index, dir },
    progress: { ...state.progress, resume: { stage, index } },
  }
}

/** The stage walked to its end: remembered as done, and the question (after the last one: the guide is complete). */
function finish(state: GuideState, stage: GuideStageId, ask = true): GuideState {
  const done = state.progress.done.includes(stage) ? state.progress.done : [...state.progress.done, stage]
  const progress = { ...state.progress, done, resume: null }
  if (!ask) return { run: null, progress }
  const next = nextStage(stage)
  return { run: next ? { phase: 'ask', stage, next } : { phase: 'later', stage, reason: 'done' }, progress }
}

function go(state: GuideState, stage: GuideStageId, index: number, dir: 1 | -1): GuideState {
  if (index >= stageOf(stage).steps.length) return finish(state, stage)
  return toStep(state, stage, Math.max(0, index), dir)
}

function startState(state: GuideState, stage: GuideStageId, index = 0): GuideState {
  const started = { ...state, progress: { ...state.progress, started: true } }
  return toStep(started, stage, Math.min(Math.max(0, index), stageOf(stage).steps.length - 1), 1)
}

export function guideReducer(state: GuideState, event: GuideEvent): GuideState {
  const run = state.run
  switch (event.type) {
    case 'start':
      if (event.auto && state.progress.started) return state
      return startState(state, event.stage, event.index)
    case 'continue': {
      const resume = state.progress.resume
      if (resume) return startState(state, resume.stage, resume.index)
      const first = GUIDE_STAGE_IDS.find((id) => !state.progress.done.includes(id))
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
    case 'back':
      return canGoBack(run) ? toStep(state, run.stage, run.index - 1, -1) : state
    case 'skip':
      return { ...state, run: { phase: 'later', stage: run.stage, reason: 'skip' } }
    case 'absent':
      return run.dir === -1 && canGoBack(run) ? toStep(state, run.stage, run.index - 1, -1) : go(state, run.stage, run.index + 1, 1)
    case 'lost':
      return step.onCard ? toStep(state, run.stage, run.index - 1, 1) : state
    case 'act': {
      if (step.endsOn?.includes(event.action)) return finish(state, run.stage, false)
      // This step, or a later one on the same surface, waiting for it: done, on to the one after.
      for (let i = run.index; i < steps.length && steps[i].surface === step.surface; i += 1) {
        if (steps[i].advanceOn?.includes(event.action)) return go(state, run.stage, i + 1, 1)
      }
      return state
    }
    case 'at': {
      if (isOn(step.surface, event.screen)) return state
      const there = steps.flatMap((other, i) => (isOn(other.surface, event.screen) ? [i] : []))
      const before = there.filter((i) => i < run.index).pop() ?? -1
      const after = there.find((i) => i > run.index) ?? -1
      // Gone back the way they came: the last step there; a step that leads there, or none before: the first one after.
      const index = (step.leavesOn && after >= 0) || before < 0 ? after : before
      return index < 0 ? state : toStep(state, run.stage, index, 1)
    }
  }
}
