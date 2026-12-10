/*
 * 卡 137：哪些星座是上次来过之后新收集的，翻入动效只给它们播一次。
 * 按账号与位置（首页、收藏册）各记一份在本地；第一次来只记下不播，免得老账号一进来全部翻一遍。
 */
import { useEffect, useState } from 'react'

const EMPTY: ReadonlySet<string> = new Set()

const storageKey = (place: string, owner: string) => `stoa.collection137.${place}.${owner}`

function readSeen(key: string): string[] | null {
  try {
    const raw = window.localStorage.getItem(key)
    if (raw === null) return null
    const parsed: unknown = JSON.parse(raw)
    return Array.isArray(parsed) ? parsed.filter((id): id is string => typeof id === 'string') : []
  } catch {
    return null
  }
}

function writeSeen(key: string, ids: readonly string[]) {
  try {
    window.localStorage.setItem(key, JSON.stringify(ids))
  } catch {
    // 存不了就每次都不播
  }
}

/** done 为 null 表示数据还没到。 */
export function useNewlyCollected(place: 'home' | 'album', owner: string, done: readonly string[] | null): ReadonlySet<string> {
  const key = storageKey(place, owner)
  const joined = done ? done.join(',') : null
  const [decided, setDecided] = useState<{ id: string | null; fresh: ReadonlySet<string> }>({ id: null, fresh: EMPTY })
  const id = joined === null ? null : `${key}|${joined}`
  if (id !== null && decided.id === null) {
    const seen = readSeen(key)
    const fresh = seen === null ? EMPTY : new Set((done ?? []).filter((regionId) => !seen.includes(regionId)))
    setDecided({ id, fresh })
  }
  useEffect(() => {
    if (joined !== null) writeSeen(key, joined === '' ? [] : joined.split(','))
  }, [key, joined])
  return decided.fresh
}
