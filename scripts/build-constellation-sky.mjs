#!/usr/bin/env node
/*
 * 从 stoa-docs 的星座素材与卡 137 重组表生成星图用的精简数据。
 *
 *   node scripts/build-constellation-sky.mjs [planet-system 目录]
 *
 * 默认读 ../stoa-docs/design/planet-system 的 regroup-137.json 与 constellations/constellations.json，
 * 四语名取自本仓 src/i18n/locales/<lang>/starmap.json 的 regions137，输出
 * src/features/starmap/constellation/constellationSky.data.ts。
 * 连线星按星表原顺序；坐标按 viewBox 宽度归一，保留 3 位小数。
 * 卡 140 原型：星座、组内顺序、星下标、孤星、连线种类与星座树取自 scripts/starmap-plan-140.json。
 */
import { readFileSync, writeFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const source = resolve(process.argv[2] ?? resolve(root, '../stoa-docs/design/planet-system'))
const out = resolve(root, 'src/features/starmap/constellation/constellationSky.data.ts')

/** 星座区之外为新增知识点留的界内暗星数。 */
const SPARE_FIELD = 6
/** 卡 140：两颗知识点星至少相距这么多 viewBox 单位，不够就互相推开（同设计稿）。 */
const MIN_GAP = 19
const LANGUAGES = ['de', 'en', 'fr', 'it']
/** 每个学科的分区 id，按重组表里分区首次出现的顺序。 */
const SECTOR_IDS = {
  math: ['math-numbers', 'math-algebra', 'math-geometry', 'math-data'],
  english: ['english-language', 'english-everyday', 'english-out', 'english-world'],
  german: ['german-words', 'german-sentences-spelling', 'german-reading-literature', 'german-vocabulary'],
  physics: ['physics-mechanics', 'physics-heat', 'physics-waves', 'physics-electricity'],
}

const plan = JSON.parse(readFileSync(resolve(root, 'scripts/starmap-plan-140.json'), 'utf8')).regions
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
const old = new Map(Object.values(regroup).flatMap((list) => list.map((r) => [r.regionId, r])))
for (const [subjectId, list] of Object.entries(regroup)) {
  const ids = SECTOR_IDS[subjectId]
  if (!ids) throw new Error(`学科 ${subjectId} 没有分区 id`)
  const own = plan.filter((p) => p.subject === subjectId)
  const order = own.some((p) => p.sectorId)
    ? ids.map((id) => own.find((p) => p.sectorId === id)?.sector)
    : [...new Set(list.map((r) => r.sector_zh))]
  if (order.length !== ids.length || order.includes(undefined)) throw new Error(`${subjectId} 有 ${order.length} 个分区，SECTOR_IDS 给了 ${ids.length} 个`)
  ids.forEach((id) => sectors.push({ id, subjectId, names: namesOf('sectors', id) }))
  for (const r of plan.filter((p) => p.subject === subjectId)) {
    // #753 重分与 2026-12-22 拆细的星座区不在重组表里：分区与主题由计划自带。
    const was = old.get(r.id) ?? (r.sectorId ? { sector_zh: r.sector, fromTopics: r.topics } : null)
    if (!was) throw new Error(`星座区 ${r.id} 不在重组表里`)
    const c = byId.get(r.con)
    if (!c) throw new Error(`星座 ${r.con} 不在星表里`)
    if (used.has(r.con)) throw new Error(`星座 ${r.con} 用了两次`)
    const units = [...r.units].sort((a, b) => a.n - b.n)
    for (const u of units) {
      if (seen.has(u.id)) throw new Error(`${u.id} 归属两个星座区`)
      seen.add(u.id)
      if (u.star === null && !u.lone) throw new Error(`${u.id} 没有落位`)
    }
    const width = c.viewBox?.[2] ?? 200
    const field = c.fieldStars.slice(0, SPARE_FIELD)
    const xy = c.stars.map((s) => [s.x, s.y])
    const loneAt = new Map()
    for (const u of units) {
      if (u.star !== null) continue
      loneAt.set(u.id, xy.length)
      xy.push([u.lone[0], u.lone[1]])
    }
    const held = units.map((u) => u.star ?? loneAt.get(u.id))
    for (let round = 0; round < 60; round += 1) {
      let moved = false
      for (const i of held) {
        for (const j of held) {
          if (i >= j) continue
          const dx = xy[j][0] - xy[i][0]
          const dy = xy[j][1] - xy[i][1]
          const d = Math.hypot(dx, dy) || 0.01
          if (d >= MIN_GAP) continue
          const k = (MIN_GAP - d) / 2 + 0.1
          xy[i][0] -= (dx / d) * k
          xy[i][1] -= (dy / d) * k
          xy[j][0] += (dx / d) * k
          xy[j][1] += (dy / d) * k
          moved = true
        }
      }
      if (!moved) break
    }
    used.set(r.con, {
      id: c.id,
      la: c.la,
      names: namesOf('constellations', c.id),
      stars: c.stars.flatMap((_, i) => [r3(xy[i][0] / width), r3(xy[i][1] / width)]),
      mag: c.stars.map((s) => r1(s.mag)),
      lines: c.lines,
      field: field.flatMap((s) => [r3(s.x / width), r3(s.y / width)]),
      fieldMag: field.map((s) => r1(s.mag)),
    })
    const pairs = (kind) => r.lines.filter((l) => l.kind === kind).flatMap((l) => [l.a, l.b])
    regions.push({
      regionId: r.id,
      subjectId,
      sector: ids[order.indexOf(was.sector_zh)],
      constellation: c.id,
      topics: was.fromTopics,
      units: units.map((u) => u.id),
      names: namesOf('regions', r.id),
      parent: r.parent,
      also: r.also,
      level: r.level,
      star: units.map((u) => u.star ?? -1),
      lone: units.filter((u) => u.star === null).flatMap((u) => [r3(xy[loneAt.get(u.id)][0] / width), r3(xy[loneAt.get(u.id)][1] / width), r1(u.lone[2] ?? 4.5)]),
      seq: pairs('seq'),
      shape: pairs('shape'),
      deco: pairs('deco'),
    })
  }
}

const body = `/*
 * 由 scripts/build-constellation-sky.mjs 生成，不要手改。
 * 来源：scripts/starmap-plan-140.json、stoa-docs/design/planet-system/regroup-137.json 与星表（取自 d3-celestial，BSD 3-Clause，© 2015 Olaf Frohn）；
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
