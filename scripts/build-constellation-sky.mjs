#!/usr/bin/env node
/*
 * 从 stoa-docs 的星座素材生成星图用的精简数据（卡 136）。
 *
 *   node scripts/build-constellation-sky.mjs [planet-system 目录]
 *
 * 默认读 ../stoa-docs/design/planet-system，输出
 * src/features/starmap/constellation/constellationSky.data.ts。
 * 只取 mapping.json 用到的星座；坐标按 viewBox 宽度归一，保留 3 位小数。
 */
import { readFileSync, writeFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const source = resolve(process.argv[2] ?? resolve(root, '../stoa-docs/design/planet-system'))
const out = resolve(root, 'src/features/starmap/constellation/constellationSky.data.ts')

/** 借星之外为新增知识点留的暗星数。 */
const SPARE_FIELD = 6

const NAMES = {
  And: { de: 'Andromeda', en: 'Andromeda', fr: 'Andromède', it: 'Andromeda' },
  Aql: { de: 'Adler', en: 'Aquila', fr: 'Aigle', it: 'Aquila' },
  Ari: { de: 'Widder', en: 'Aries', fr: 'Bélier', it: 'Ariete' },
  Aur: { de: 'Fuhrmann', en: 'Auriga', fr: 'Cocher', it: 'Auriga' },
  Boo: { de: 'Bärenhüter', en: 'Boötes', fr: 'Bouvier', it: 'Boote' },
  CMi: { de: 'Kleiner Hund', en: 'Canis Minor', fr: 'Petit Chien', it: 'Cane Minore' },
  CVn: { de: 'Jagdhunde', en: 'Canes Venatici', fr: 'Chiens de chasse', it: 'Cani da Caccia' },
  Cas: { de: 'Kassiopeia', en: 'Cassiopeia', fr: 'Cassiopée', it: 'Cassiopea' },
  Cep: { de: 'Kepheus', en: 'Cepheus', fr: 'Céphée', it: 'Cefeo' },
  Cnc: { de: 'Krebs', en: 'Cancer', fr: 'Cancer', it: 'Cancro' },
  CrB: { de: 'Nördliche Krone', en: 'Corona Borealis', fr: 'Couronne boréale', it: 'Corona Boreale' },
  Crt: { de: 'Becher', en: 'Crater', fr: 'Coupe', it: 'Cratere' },
  Crv: { de: 'Rabe', en: 'Corvus', fr: 'Corbeau', it: 'Corvo' },
  Cyg: { de: 'Schwan', en: 'Cygnus', fr: 'Cygne', it: 'Cigno' },
  Del: { de: 'Delphin', en: 'Delphinus', fr: 'Dauphin', it: 'Delfino' },
  Dra: { de: 'Drache', en: 'Draco', fr: 'Dragon', it: 'Dragone' },
  For: { de: 'Chemischer Ofen', en: 'Fornax', fr: 'Fourneau', it: 'Fornace' },
  Gem: { de: 'Zwillinge', en: 'Gemini', fr: 'Gémeaux', it: 'Gemelli' },
  Leo: { de: 'Löwe', en: 'Leo', fr: 'Lion', it: 'Leone' },
  Lib: { de: 'Waage', en: 'Libra', fr: 'Balance', it: 'Bilancia' },
  Lyn: { de: 'Luchs', en: 'Lynx', fr: 'Lynx', it: 'Lince' },
  Lyr: { de: 'Leier', en: 'Lyra', fr: 'Lyre', it: 'Lira' },
  Oph: { de: 'Schlangenträger', en: 'Ophiuchus', fr: 'Ophiuchus', it: 'Ofiuco' },
  Ori: { de: 'Orion', en: 'Orion', fr: 'Orion', it: 'Orione' },
  Peg: { de: 'Pegasus', en: 'Pegasus', fr: 'Pégase', it: 'Pegaso' },
  Per: { de: 'Perseus', en: 'Perseus', fr: 'Persée', it: 'Perseo' },
  Sct: { de: 'Schild', en: 'Scutum', fr: 'Écu de Sobieski', it: 'Scudo' },
  Ser: { de: 'Schlange', en: 'Serpens', fr: 'Serpent', it: 'Serpente' },
  Sex: { de: 'Sextant', en: 'Sextans', fr: 'Sextant', it: 'Sestante' },
  Sge: { de: 'Pfeil', en: 'Sagitta', fr: 'Flèche', it: 'Freccia' },
  Tau: { de: 'Stier', en: 'Taurus', fr: 'Taureau', it: 'Toro' },
  Tri: { de: 'Dreieck', en: 'Triangulum', fr: 'Triangle', it: 'Triangolo' },
  UMa: { de: 'Grosser Bär', en: 'Ursa Major', fr: 'Grande Ourse', it: 'Orsa Maggiore' },
  UMi: { de: 'Kleiner Bär', en: 'Ursa Minor', fr: 'Petite Ourse', it: 'Orsa Minore' },
  Vir: { de: 'Jungfrau', en: 'Virgo', fr: 'Vierge', it: 'Vergine' },
}

const mapping = JSON.parse(readFileSync(resolve(source, 'mapping.json'), 'utf8'))
const catalogue = JSON.parse(readFileSync(resolve(source, 'constellations/constellations.json'), 'utf8')).constellations
const byId = new Map(catalogue.map((c) => [c.id, c]))

const r3 = (v) => Math.round(v * 1000) / 1000
const r1 = (v) => Math.round(v * 10) / 10

const topics = {}
const used = new Map()
for (const [topicId, topic] of Object.entries(mapping.topics)) {
  const id = topic.constellation
  topics[topicId] = id
  const c = byId.get(id)
  if (!c) throw new Error(`星座 ${id} 不在星表里`)
  if (!NAMES[id]) throw new Error(`星座 ${id} 缺四语名`)
  const width = c.viewBox?.[2] ?? 200
  // 连线星按 starOrder 排，其余连线星按原顺序接在后面。
  const order = [...(topic.starOrder ?? [])]
  for (const s of c.stars) if (!order.includes(s.hip)) order.push(s.hip)
  const at = new Map(c.stars.map((s, i) => [s.hip, i]))
  const stars = order.map((hip) => c.stars[at.get(hip)])
  const remap = new Map(order.map((hip, i) => [at.get(hip), i]))
  // 借星在前，之后是界内余下的暗星，从亮到暗。
  const borrowed = (topic.borrowedStars ?? []).map((b) => b.hip)
  const field = [
    ...borrowed.map((hip) => c.fieldStars.find((f) => f.hip === hip)).filter(Boolean),
    ...c.fieldStars.filter((f) => !borrowed.includes(f.hip)).slice(0, SPARE_FIELD),
  ]
  const known = used.get(id)
  if (known && known.field.length >= field.length) continue
  used.set(id, {
    id,
    la: c.la,
    names: NAMES[id],
    stars: stars.flatMap((s) => [r3(s.x / width), r3(s.y / width)]),
    mag: stars.map((s) => r1(s.mag)),
    lines: c.lines.map((line) => line.map((i) => remap.get(i))),
    field: field.flatMap((s) => [r3(s.x / width), r3(s.y / width)]),
    fieldMag: field.map((s) => r1(s.mag)),
  })
}

const body = `/*
 * 由 scripts/build-constellation-sky.mjs 生成，不要手改。
 * 来源：stoa-docs/design/planet-system（星表取自 d3-celestial，BSD 3-Clause，© 2015 Olaf Frohn）。
 */
import type { ConstellationData } from '@/features/starmap/constellation/constellationTypes'

// untranslated-ok: la 是 IAU 拉丁学名，只作键与后备；界面显示 names 里的本地名。
export const CONSTELLATIONS: readonly ConstellationData[] = ${JSON.stringify([...used.values()].sort((a, b) => a.id.localeCompare(b.id)))}

export const TOPIC_CONSTELLATION: Readonly<Record<string, string>> = ${JSON.stringify(topics)}
`
writeFileSync(out, body)
console.log(`${used.size} 个星座，${Object.keys(topics).length} 个主题 -> ${out}`)
