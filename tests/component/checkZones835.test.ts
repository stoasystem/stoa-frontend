/*
 * #835: the zones guard (scripts/check-zones.mjs) compares the frontend's copy of the constellation regions with the
 * backend's table, the authority. Here on the copy itself and on a backend table that moved on.
 */
import { describe, expect, it } from 'vitest'
import { differences, readCopy, type Zone } from '../../scripts/check-zones.mjs'

const copy = readCopy()
const backend = (): Zone[] => structuredClone(copy)

describe('the zones guard', () => {
  it('reads the 71 regions of the copy, with what the backend has of each', () => {
    expect(copy).toHaveLength(71)
    expect(Object.keys(copy[0]).sort()).toEqual(['id', 'names', 'subjectId', 'units'])
    expect(differences(copy, backend())).toEqual([])
  })

  it('names each difference: a zone added or gone, the order, the subject, the knowledge points, a name', () => {
    const zones = backend()
    zones.push({ id: 'math-new', subjectId: 'math', units: ['x'], names: zones[0].names })
    zones.splice(zones.findIndex((z) => z.id === copy[70].id), 1)
    ;[zones[0], zones[1]] = [zones[1], zones[0]]
    zones[2] = { ...zones[2], subjectId: 'physics', units: [...zones[2].units, 'y'], names: { ...zones[2].names, fr: 'Autre' } }
    const found = differences(copy, zones)
    expect(found).toEqual([
      'math-new: in the backend, missing from the copy',
      `${copy[70].id}: in the copy, not in the backend`,
      `order: the backend has ${copy[1].id} where the copy has ${copy[0].id} (zone 1 of the ones both have)`,
      `${copy[2].id}: subject physics in the backend, math in the copy`,
      `${copy[2].id}: knowledge points differ: the backend adds y`,
      `${copy[2].id}: fr name is "Autre" in the backend, "${copy[2].names.fr}" in the copy`,
    ])
  })
})
