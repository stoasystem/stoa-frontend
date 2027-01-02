#!/usr/bin/env node
/*
 * The frontend's copy of the constellation regions against the backend's table (#835).
 *
 *   node scripts/check-zones.mjs --zones <constellation_zones.json>
 *
 * The backend's `src/stoa/services/constellation_zones.json` is the authority (ADR 0008, point 8): it sends the zones
 * with the knowledge map. The frontend keeps `REGIONS_137` (src/features/starmap/constellation/constellationSky.data.ts)
 * so the map draws its planets at the first paint, offline, and on pages that have no knowledge map; this checks that
 * the copy says what the backend says: the same zones in the same order, each with the same subject, the same
 * knowledge points in the same star order, and the same four names.
 *
 * What only the copy has is not checked, because the backend's table does not carry it: the topics a zone takes new
 * knowledge points from, and the constellation that decides how a planet is drawn.
 *
 * Runs in the pull request gate only (redesign-gate.yml), not in the production deploy: a zone added in the backend
 * should stop the next frontend pull request, not an unrelated fix on its way out.
 */
import { readFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const COPY = 'src/features/starmap/constellation/constellationSky.data.ts'
const LANGUAGES = ['de', 'en', 'fr', 'it']

/** The frontend's regions, read from the generated data file. */
export function readCopy(text = readFileSync(resolve(root, COPY), 'utf8')) {
  const match = /export const REGIONS_137[^=]*=\s*(\[.*?\])\s*$/ms.exec(text)
  if (!match) throw new Error(`${COPY}: REGIONS_137 not found`)
  return JSON.parse(match[1]).map((r) => ({ id: r.regionId, subjectId: r.subjectId, units: r.units, names: r.names }))
}

/** Every way the copy differs from the backend's zones, one line each; none when they agree. */
export function differences(copy, zones) {
  const out = []
  const copyIds = copy.map((r) => r.id)
  const zoneIds = zones.map((z) => z.id)
  for (const id of zoneIds) if (!copyIds.includes(id)) out.push(`${id}: in the backend, missing from the copy`)
  for (const id of copyIds) if (!zoneIds.includes(id)) out.push(`${id}: in the copy, not in the backend`)
  const shared = zoneIds.filter((id) => copyIds.includes(id))
  const inCopyOrder = copyIds.filter((id) => zoneIds.includes(id))
  if (shared.join('\n') !== inCopyOrder.join('\n')) {
    const first = shared.findIndex((id, i) => id !== inCopyOrder[i])
    out.push(`order: the backend has ${shared[first]} where the copy has ${inCopyOrder[first]} (zone ${first + 1} of the ones both have)`)
  }
  for (const zone of zones) {
    const own = copy.find((r) => r.id === zone.id)
    if (!own) continue
    if (own.subjectId !== zone.subjectId) out.push(`${zone.id}: subject ${zone.subjectId} in the backend, ${own.subjectId} in the copy`)
    if (own.units.join('\n') !== zone.units.join('\n')) {
      const added = zone.units.filter((u) => !own.units.includes(u))
      const gone = own.units.filter((u) => !zone.units.includes(u))
      const what = [added.length ? `the backend adds ${added.join(', ')}` : '', gone.length ? `the copy still has ${gone.join(', ')}` : ''].filter(Boolean).join('; ')
      out.push(`${zone.id}: knowledge points differ: ${what || 'same ones, another star order'}`)
    }
    for (const language of LANGUAGES) if (own.names?.[language] !== zone.names?.[language]) out.push(`${zone.id}: ${language} name is "${zone.names?.[language]}" in the backend, "${own.names?.[language]}" in the copy`)
  }
  return out
}

const HOW_TO_FIX = `
The backend's constellation_zones.json is the authority (ADR 0008, point 8). To bring the frontend's copy in line:
  1. zones, their order and their knowledge points: scripts/starmap-plan-140.json (regions);
     the four names: regions137 in src/i18n/locales/{de,en,fr,it}/starmap.json;
  2. node scripts/build-constellation-sky.mjs   (writes ${COPY});
  3. a new zone also needs its constellation and topics in the plan, and a planet picture of its own;
  4. run this check again, and the star map tests (tests/component/starmapRegions137.test.ts and clusterCleanup835.test.ts).
If the backend is the one that is wrong, fix constellation_zones.json there first; this check reads the backend's main.`

function main(argv) {
  const at = argv.indexOf('--zones')
  if (at < 0 || !argv[at + 1]) {
    console.error('usage: node scripts/check-zones.mjs --zones <constellation_zones.json>')
    return 2
  }
  const zones = JSON.parse(readFileSync(argv[at + 1], 'utf8')).zones
  const found = differences(readCopy(), zones)
  if (found.length === 0) {
    console.log(`Zones guard: the copy agrees with the backend's ${zones.length} zones.`)
    return 0
  }
  console.error(`Zones guard: the frontend's copy of the constellation regions differs from the backend's table in ${found.length} place(s):`)
  for (const line of found) console.error(`  - ${line}`)
  console.error(HOW_TO_FIX)
  return 1
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) process.exit(main(process.argv.slice(2)))
