#!/usr/bin/env node
/*
 * 从 stoa-docs 的星座素材与卡 137 重组表生成星图用的精简数据。
 *
 *   node scripts/build-constellation-sky.mjs [planet-system 目录]
 *
 * 默认读 ../stoa-docs/design/planet-system 的 regroup-137.json 与 constellations/constellations.json，
 * 四语名取自本仓 src/i18n/locales/<lang>/starmap.json 的 regions137，输出
 * src/features/starmap/constellation/constellationSky.data.ts。
 * 连线星按星表原顺序，第 i 个知识点占第 i 颗；坐标按 viewBox 宽度归一，保留 3 位小数。
 */
import { readFileSync, writeFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const source = resolve(process.argv[2] ?? resolve(root, '../stoa-docs/design/planet-system'))
const out = resolve(root, 'src/features/starmap/constellation/constellationSky.data.ts')

/** 星座区之外为新增知识点留的界内暗星数。 */
const SPARE_FIELD = 6
const LANGUAGES = ['de', 'en', 'fr', 'it']
/** 每个学科的分区 id，按重组表里分区首次出现的顺序。 */
const SECTOR_IDS = {
  math: ['math-numbers', 'math-algebra', 'math-geometry', 'math-data'],
  english: ['english-language', 'english-everyday', 'english-out', 'english-world'],
  german: ['german-words', 'german-sentences-spelling', 'german-reading-literature', 'german-vocabulary'],
  physics: ['physics-mechanics', 'physics-heat', 'physics-waves', 'physics-electricity'],
}

const regroup = JSON.parse(readFileSync(resolve(source, 'regroup-137.json'), 'utf8'))
const catalogue = JSON.parse(readFileSync(resolve(source, 'constellations/constellations.json'), 'utf8')).constellations
const byId = new Map(catalogue.map((c) => [c.id, c]))
const copy = Object.fromEntries(LANGUAGES.map((lang) => [lang, JSON.parse(readFileSync(resolve(root, `src/i18n/locales/${lang}/starmap.json`), 'utf8')).regions137]))

const namesOf = (group, id) =>
  Object.fromEntries(
    LANGUAGES.map((lang) => {
      const name = copy[lang]?.[group]?.[id]
      if (!name) throw new Error(`regions137.${group}.${id} 缺 ${lang}`)
      return [lang, name]
    }),
  )

const r3 = (v) => Math.round(v * 1000) / 1000
const r1 = (v) => Math.round(v * 10) / 10

const sectors = []
const regions = []
const used = new Map()
const seen = new Set()
for (const [subjectId, list] of Object.entries(regroup)) {
  const ids = SECTOR_IDS[subjectId]
  if (!ids) throw new Error(`学科 ${subjectId} 没有分区 id`)
  const order = [...new Set(list.map((r) => r.sector_zh))]
  if (order.length !== ids.length) throw new Error(`${subjectId} 有 ${order.length} 个分区，SECTOR_IDS 给了 ${ids.length} 个`)
  ids.forEach((id) => sectors.push({ id, subjectId, names: namesOf('sectors', id) }))
  for (const r of list) {
    const c = byId.get(r.constellation)
    if (!c) throw new Error(`星座 ${r.constellation} 不在星表里`)
    if (used.has(r.constellation)) throw new Error(`星座 ${r.constellation} 用了两次`)
    if (r.units.length > c.stars.length) throw new Error(`${r.regionId} 的知识点多于连线星`)
    for (const unitId of r.units) {
      if (seen.has(unitId)) throw new Error(`${unitId} 归属两个星座区`)
      seen.add(unitId)
    }
    const width = c.viewBox?.[2] ?? 200
    const field = c.fieldStars.slice(0, SPARE_FIELD)
    used.set(r.constellation, {
      id: c.id,
      la: c.la,
      names: namesOf('constellations', c.id),
      stars: c.stars.flatMap((s) => [r3(s.x / width), r3(s.y / width)]),
      mag: c.stars.map((s) => r1(s.mag)),
      lines: c.lines,
      field: field.flatMap((s) => [r3(s.x / width), r3(s.y / width)]),
      fieldMag: field.map((s) => r1(s.mag)),
    })
    regions.push({
      regionId: r.regionId,
      subjectId,
      sector: ids[order.indexOf(r.sector_zh)],
      constellation: c.id,
      topics: r.fromTopics,
      units: r.units,
      names: namesOf('regions', r.regionId),
    })
  }
}

const body = `/*
 * 由 scripts/build-constellation-sky.mjs 生成，不要手改。
 * 来源：stoa-docs/design/planet-system/regroup-137.json 与星表（取自 d3-celestial，BSD 3-Clause，© 2015 Olaf Frohn）；
 * 四语名取自 starmap.json 的 regions137。
 */
import type { ConstellationData, RegionData, SectorData } from '@/features/starmap/constellation/constellationTypes'

// untranslated-ok: la 是 IAU 拉丁学名，只作键与后备；界面显示 names 里的本地名。
export const CONSTELLATIONS: readonly ConstellationData[] = ${JSON.stringify([...used.values()].sort((a, b) => a.id.localeCompare(b.id)))}

export const SECTORS_137: readonly SectorData[] = ${JSON.stringify(sectors)}

export const REGIONS_137: readonly RegionData[] = ${JSON.stringify(regions)}
`
writeFileSync(out, body)
console.log(`${regions.length} 个星座区，${seen.size} 个知识点，${sectors.length} 个分区 -> ${out}`)
