import { describe, expect, it } from 'vitest'
import { dependencyRoutes, directNeeds } from '@/features/starmap/fold/dependencies'
import { FOUNDATIONS } from '@/features/starmap/fold/foldTree'
import { PLANET } from '@/features/starmap/lighthouse/treeRoute'

// top needs mid (hangs from it), side and low; mid needs low; low and side need the folded base.
const NEEDS: Record<string, string[]> = { top: ['mid', 'side', 'low', 'base'], mid: ['low'], side: ['base', 'mid2'], mid2: ['base'], low: ['base'], base: [] }
const PARENT: Record<string, string | null> = { top: 'mid', mid: 'low', side: 'mid2', mid2: 'base', low: 'base', base: null }
const needs = (id: string) => NEEDS[id] ?? []
const parentOf = (id: string) => PARENT[id] ?? null
const none = () => false
const pairs = (id: string, reached: (id: string) => boolean = none, folded: (id: string) => boolean = none) =>
  dependencyRoutes(id, needs, parentOf, reached, folded).map((step) => `${step.from}>${step.to}`)

describe('what a constellation builds on', () => {
  it('leaves out a prerequisite that another of its prerequisites already builds on', () => {
    expect(directNeeds('top', needs)).toEqual(['mid', 'side'])
  })

  it('draws a route from each direct prerequisite, then the way back along what each hangs from', () => {
    expect(pairs('top')).toEqual(['mid>top', 'side>top', 'low>mid', 'base>low', `${PLANET}>base`, 'mid2>side', 'base>mid2'])
  })

  it('stops at what is reached; what is folded away comes from the Foundations glyph', () => {
    expect(pairs('top', (id) => id === 'mid', (id) => id === 'base')).toEqual(['mid>top', 'side>top', 'mid2>side', `${FOUNDATIONS}>mid2`])
    expect(pairs('low', none, (id) => id === 'base')).toEqual([`${FOUNDATIONS}>low`])
  })

  it('comes from the planet when it builds on nothing, and ends on constellations that need each other', () => {
    expect(pairs('base')).toEqual([`${PLANET}>base`])
    const round = (id: string) => ({ a: ['b'], b: ['a'] })[id] ?? []
    expect(dependencyRoutes('a', round, (id) => round(id)[0] ?? null, none, none).map((step) => `${step.from}>${step.to}`)).toEqual(['b>a', 'a>b'])
  })
})
