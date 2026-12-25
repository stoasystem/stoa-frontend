/*
 * Murmi's guide on the star map (#787): whether it is up, and where the
 * student is in it. The route (`StarMapRoute`) says where they are -- at the
 * tree or in a constellation, what is picked, which star is chosen -- and this
 * tells the guide, so a step moves on by what the student does however they do
 * it: a tap, a search, the keyboard, or the guide's own Next.
 *
 * It starts by itself once per account, for a student who has started nothing
 * (`isNewcomer`), when they first stand at a subject's tree with nothing else
 * going on (`ready`). `on` holds every other bubble and tip of the map back,
 * from the first frame of a visit the guide will start in.
 *
 * `student`: someone the guide is for, a student in the full tier (ADR 0009);
 * for anyone else it is never up.
 */
import { useEffect, useLayoutEffect, useMemo, useRef } from 'react'
import { currentStep, type GuideProgress, type GuideRun, type GuideScreen } from '@/features/guide/guideModel'
import { readGuideProgress } from '@/features/guide/guideProgress'
import { useGuideStore } from '@/store/guideStore'

export type MapPlace = {
  screen: GuideScreen
  /** The constellation picked on the tree, its card open. */
  picked: string | null
  /** The star chosen in a constellation. */
  star: string | null
}

export type MapGuideState = {
  run: GuideRun | null
  progress: GuideProgress
  /** The guide is up, or about to start by itself: every other bubble waits. */
  on: boolean
  /** The tree is what the guide talks about now: it is shown, whatever else the student last looked at. */
  onTree: boolean
}

export function useMapGuide({ ownerId, student, newcomer, loaded, ready, place }: { ownerId: string; student: boolean; newcomer: boolean; loaded: boolean; ready: boolean; place: MapPlace }): MapGuideState {
  const mine = useGuideStore((state) => state.ownerId === ownerId)
  const run = useGuideStore((state) => (student && state.ownerId === ownerId ? state.run : null))
  const held = useGuideStore((state) => state.progress)
  // Known from the first render on, so nothing else shows for a frame before the guide does.
  const stored = useMemo(() => readGuideProgress(ownerId), [ownerId])
  const progress = mine ? held : stored
  const enter = useGuideStore((state) => state.enter)
  const dispatch = useGuideStore((state) => state.dispatch)
  useLayoutEffect(() => {
    if (student) enter(ownerId)
  }, [student, ownerId, enter])

  const due = student && run === null && newcomer && !progress.started && place.screen === 'tree'
  useEffect(() => {
    if (due && ready && mine) dispatch({ type: 'start', stage: 'map', auto: true })
  }, [due, ready, mine, dispatch])

  const { screen, picked, star } = place
  const was = useRef<MapPlace>({ screen, picked: null, star: null })
  useEffect(() => {
    // Until the map is here, no address on it means anything yet.
    if (!loaded) return
    const before = was.current
    was.current = { screen, picked, star }
    if (run?.phase !== 'step') return
    dispatch({ type: 'at', screen })
    if (screen === 'tree' && picked && picked !== before.picked) dispatch({ type: 'act', action: 'pickConstellation' })
    if (screen === 'zone' && star && star !== before.star) dispatch({ type: 'act', action: 'pickStar' })
    const step = currentStep(useGuideStore.getState().run)
    if (step?.onCard && !(step.surface === 'tree' ? picked : star)) dispatch({ type: 'lost' })
  }, [loaded, run, screen, picked, star, dispatch])

  return {
    run,
    progress,
    on: run !== null || due,
    onTree: due || run?.stage === 'map',
  }
}
