/*
 * The read model behind the star map, as the application mounts it (#48, #984).
 *
 * This is the light half of `readModelSource.tsx`: the queries, the kept sky
 * (#757) and the source the routes read. Placing the sky as constellations
 * (`projectStarMap`, with the constellation tables) is the heavy half, about
 * 46 kB gzip, and only a student's star map needs it. It used to sit on every
 * first screen - a parent's, a teacher's, the sign-in page's - because the
 * router imports this provider. Now the provider loads it once the account
 * is known to be a student's, beside the page's own chunk, and until it is in
 * the source says `pending`, which the route draws as the skeleton it draws
 * while the sky is on the wire.
 *
 * `readModelSource.tsx` hands its projection over when it is evaluated, so a
 * page or a test that imported it already finds it here at once.
 *
 * Every page that draws the map imports `readModelSource.tsx` as well, so a
 * failure to fetch it is that page's failure too, and lazyPage reloads the tab
 * once (#447; tests/e2e-dist/chunkFailure.spec.ts). Should a sky still be
 * shown without its projection, it is a sky that could not be read, and "Try
 * again" cannot simply import it again: Chromium keeps a failed import for the
 * rest of the document and answers it without asking the network, and the
 * projection's chunk imports five more of its own, any of which may be the
 * one that failed. So "Try again" reloads the tab by chunkReload.ts's rules -
 * once, online, while the reader is still where they asked - and only where
 * those rules reload nothing (the document a reload just made, or a failure
 * Vite did not announce) imports in place again.
 * tests/component/firstScreenChunks415.test.ts holds that the constellation
 * modules stay out of the first screen.
 */
import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore, type ReactNode } from 'react'
import { hashKey, useQueryClient } from '@tanstack/react-query'
import {
  StarMapSourceContext,
  emptyStarMap,
  emptyStarMapSource,
  useStarMapSource,
  type StarMapRequest,
  type StarMapSource,
} from '@/features/starmap/starMapSource'
import type { StarMap } from '@/features/starmap/model/starMap'
import { KNOWLEDGE_MAP_KEY, KNOWLEDGE_MAP_STALE_MS, useHasSky, useKnowledgeMapQuery } from '@/hooks/practice/useKnowledgeMapQuery'
import { useKnowledgeMapStarsQuery, useStarDetails, type StarDetails } from '@/hooks/practice/useKnowledgeMapStars'
import { useAuthStore } from '@/store/authStore'
import type { KnowledgeMapResponse } from '@/types/practice'
import { activeLanguage } from '@/i18n/languages'
import { readCachedSky, writeCachedSky } from '@/lib/skyCache'
import { reloadForFailedPage } from '@/app/chunkReload'

/** `projectStarMap` of `readModelSource.tsx`. */
export type ProjectStarMap = (
  response: KnowledgeMapResponse,
  request: Pick<StarMapRequest, 'subjectId' | 'language'>,
  details?: StarDetails,
  failed?: string | null,
) => StarMap

let projector: ProjectStarMap | null = null
let loading: Promise<unknown> | null = null
/** Why the last load failed, until one succeeds. */
let lastFailure: unknown = null
const waiting = new Set<() => void>()

/** Called by `readModelSource.tsx` when it is evaluated. */
export function provideProjection(project: ProjectStarMap) {
  if (projector) return
  projector = project
  for (const notify of waiting) notify()
}

/**
 * Fetch the projection if nobody has yet. The page that draws the map asks
 * too, so a student coming in by the map loads it beside the page's own chunk.
 */
export function loadProjection(): Promise<unknown> {
  if (projector) return Promise.resolve()
  loading ??= import('@/features/starmap/readModelSource').then(
    () => {
      lastFailure = null
    },
    (error: unknown) => {
      // A failed chunk is asked for again by the next caller, not remembered.
      loading = null
      lastFailure = error
      throw error
    },
  )
  return loading
}

/**
 * "Try again" after the projection failed: the tab reloads if chunkReload.ts
 * says a reload may cure it, and the promise then never settles, so the map
 * keeps waiting for the new document. Otherwise it is loaded again in place.
 */
export async function retryProjection(): Promise<unknown> {
  if (projector) return
  const failure = lastFailure
  if (failure !== null && (await reloadForFailedPage(failure, window.location.pathname)) === 'reloading') {
    return new Promise(() => {})
  }
  return loadProjection()
}

function useProjection(): ProjectStarMap | null {
  return useSyncExternalStore(
    (notify) => {
      waiting.add(notify)
      return () => void waiting.delete(notify)
    },
    () => projector,
  )
}

const LAID_OUT = ['galaxies', 'nebulae', 'prerequisites', 'stars'] as const

/**
 * The server's sky with each array that came back as the cached sky had it
 * replaced by the cached one (#757): the placement is kept per array, and the
 * engine keeps its scene while the arrays are the same, so a sky that did not
 * change is not drawn anew when it is confirmed. One that did keeps the
 * camera where it is (the same layout) and draws what changed.
 */
export function keepUnchanged(fresh: KnowledgeMapResponse, cached: KnowledgeMapResponse | null): KnowledgeMapResponse {
  if (!cached) return fresh
  let kept: KnowledgeMapResponse | null = null
  for (const field of LAID_OUT) {
    if (fresh[field] !== cached[field] && JSON.stringify(fresh[field]) === JSON.stringify(cached[field])) {
      kept ??= { ...fresh }
      ;(kept as Record<string, unknown>)[field] = cached[field]
    }
  }
  return kept ?? fresh
}

/**
 * Put the read model behind the star map for everything under it.
 *
 * Mounted once, around the signed-in application: the sky is the same for
 * every route that draws it, and one query serves them all.
 */
export function KnowledgeMapSourceProvider({ children }: { children: ReactNode }) {
  // Somebody above may already have supplied a sky — the design preview, the
  // bench, a test. This sits inside the router, so without yielding to them it
  // would silently replace theirs with the read model's and no override would
  // ever take effect.
  const provided = useStarMapSource()
  if (provided !== emptyStarMapSource) return <>{children}</>
  return <ReadModelSource>{children}</ReadModelSource>
}

function ReadModelSource({ children }: { children: ReactNode }) {
  // Only a signed-in student has a sky. Asking for one from the sign-in page,
  // or as a parent or teacher, would be a request that can only be refused.
  const isStudent = useAuthStore(
    (state) => Boolean(state.isAuthenticated) && state.user?.role === 'student',
  )
  // The constellations only a student's map draws, fetched once the account is known (#984).
  const project = useProjection()
  const [projectionFailed, setProjectionFailed] = useState(false)
  useEffect(() => {
    if (!isStudent || project) return
    let current = true
    setProjectionFailed(false)
    loadProjection().catch(() => {
      if (current) setProjectionFailed(true)
    })
    return () => {
      current = false
    }
  }, [isStudent, project])

  // The whole sky, once. The galaxy in focus is a projection the route asks
  // `read` for, and the route derives it from this very source - so keying the
  // query by subject would make every switch of galaxy a fetch, and the first
  // read a chicken-and-egg. The query is the chapter's too: one definition (#368).
  const { data: fresh, status, refetch } = useKnowledgeMapQuery()
  const hasSky = useHasSky()
  const accountId = useAuthStore((state) => state.user?.id ?? null)
  // The last sky kept for this account, read once per account (#757): only for drawing.
  const cached = useMemo(() => (hasSky && accountId ? readCachedSky(accountId, activeLanguage()) : null), [hasSky, accountId])
  const data = useMemo(() => (fresh ? keepUnchanged(fresh, cached) : undefined), [fresh, cached])
  const sky = data ?? cached ?? undefined
  const provisional = !data && Boolean(cached)
  // Each new answer is kept for next time (an acknowledged lighting too), under the account
  // it was read for. Only a new answer: the account changing under the same one writes nothing.
  const written = useRef<KnowledgeMapResponse | undefined>(undefined)
  useEffect(() => {
    if (!fresh || fresh === written.current) return
    written.current = fresh
    if (accountId && hasSky) writeCachedSky(accountId, activeLanguage(), fresh)
  }, [fresh, accountId, hasSky])
  const skeleton = sky?.view === 'skeleton'
  const client = useQueryClient()
  const { stars: details, outdated } = useStarDetails()
  // What the map is on, and so the one neighbourhood read and watched (#503).
  const [wanted, setWanted] = useState<{ subjectId: string; unitId: string | null; named: boolean } | null>(null)
  // Read beside the skeleton, not after it, when the galaxy is known before it comes (#757):
  // the route names it, or the cached sky did. On `/` with nothing cached it comes from the skeleton.
  const galaxyKnown = Boolean(cached) || Boolean(wanted?.named)
  const around = useKnowledgeMapStarsQuery(wanted?.subjectId ?? null, wanted?.unitId ?? null, {
    enabled: data ? skeleton : galaxyKnown,
  })
  const failed = around.isError && !around.data ? (wanted?.unitId ?? null) : null

  const focus = useCallback(
    ({ subjectId, unitId, named = false }: { subjectId: string; unitId: string | null; named?: boolean }) => {
      // A star already here, in the language on screen, is not read again: the map stays on what it reads.
      if (unitId && details.has(unitId) && !outdated.has(unitId)) return
      setWanted((before) =>
        before?.subjectId === subjectId && before.unitId === unitId && before.named === named ? before : { subjectId, unitId, named },
      )
    },
    [details, outdated],
  )
  const { refetch: refetchAround } = around
  const retrySkills = useCallback(() => void refetchAround(), [refetchAround])
  // 卡 139：天空被标作过期过，就欠一次到场重读。只看 isInvalidated 不够：
  // 标记后落地的读取会清掉它，可那次读取可能早于这次点亮。
  const owed = useRef(false)
  useEffect(() => {
    const key = hashKey(KNOWLEDGE_MAP_KEY)
    return client.getQueryCache().subscribe((event) => {
      if (event.type === 'updated' && event.action.type === 'invalidate' && event.query.queryHash === key) owed.current = true
    })
  }, [client])
  // Exercises answered elsewhere refresh only their own stars; the skeleton
  // follows when the map is back on screen (#503).
  // Read from the cache when called, so it stays one function: the map calls it once, on arrival.
  const arrive = useCallback(() => {
    const read = client.getQueryState(KNOWLEDGE_MAP_KEY)
    if (!read?.data || !(owed.current || read.isInvalidated || Date.now() - read.dataUpdatedAt > KNOWLEDGE_MAP_STALE_MS)) return
    owed.current = false
    void refetch().then((result) => {
      if (result.isError) owed.current = true
    })
  }, [client, refetch])

  const source = useMemo<StarMapSource>(() => {
    // A sky that came before the code that places it waits for that code, as
    // it would wait on the wire; a chunk that could not be fetched is a sky
    // that could not be read, with the same retry (#984).
    const placeable = Boolean(sky) && Boolean(project)
    const skyStatus = data ? 'success' : isStudent ? (cached && status === 'pending' ? 'success' : status) : 'success'
    return {
      read: (request) => (sky && project ? project(sky, request, details, failed) : emptyStarMap(request.subjectId)),
      demo: false,
      // A sky already drawn stays drawn when a later refetch fails. Nobody
      // but a student asks for one, so for anybody else there is nothing to wait for.
      // A cached sky is drawn while the server's is on the wire; if that read fails,
      // the student is told so rather than left on a sky nobody confirmed.
      status: sky && !placeable && skyStatus === 'success' ? (projectionFailed ? 'error' : 'pending') : skyStatus,
      provisional,
      retry: () => {
        if (!project) {
          setProjectionFailed(false)
          retryProjection().catch(() => setProjectionFailed(true))
        }
        void refetch()
      },
      focus,
      retrySkills,
      arrive,
    }
  }, [sky, data, cached, provisional, details, failed, status, isStudent, refetch, focus, retrySkills, arrive, project, projectionFailed])

  return <StarMapSourceContext.Provider value={source}>{children}</StarMapSourceContext.Provider>
}
