import type { Chapter } from '@/features/chapter/useChapter'
import { regionOfUnit } from '@/features/starmap/constellation/regions'
import { CLUSTER_TABLE, clusterIdOf } from '@/features/starmap/route/clusters'
import { pathForTarget } from '@/features/starmap/view/layers'
import { isSupportedLanguage } from '@/i18n/languages'

/**
 * The way back, one step up (card 136): the sky region the star sits in, as
 * the map's trail names it, else its subject, else the map.
 */
export function wayBackOf(
  chapter: Pick<Chapter, 'unitId' | 'subjectId' | 'topicId'>,
  sky:
    | {
        stars: readonly { unitId: string; nebulaId: string }[]
        nebulae: readonly { topicId: string; name: string; subjectId: string }[]
        galaxies?: readonly { subjectId: string; name: string }[]
      }
    | undefined,
  language: string,
): { to: string; name: string } | null {
  // 卡 137：知识点按 unitId 归星座区，不按主题取第一个区。
  const own = regionOfUnit(chapter.unitId)
  const ownNames = own ? CLUSTER_TABLE.find((definition) => definition.clusterId === own.regionId)?.names : undefined
  if (own && ownNames) {
    const name = isSupportedLanguage(language) ? ownNames[language] : ownNames.en
    return { to: pathForTarget(own.subjectId, { layer: 'nebula', nebulaId: own.regionId }), name }
  }
  const topicId = sky?.stars.find((star) => star.unitId === chapter.unitId)?.nebulaId ?? chapter.topicId
  const nebula = sky?.nebulae.find((candidate) => candidate.topicId === topicId)
  const subjectId = nebula?.subjectId ?? chapter.subjectId
  const cluster = CLUSTER_TABLE.find((definition) => definition.topicIds.includes(topicId) || definition.clusterId === topicId)
  const region = (cluster && isSupportedLanguage(language) ? cluster.names[language] : undefined) ?? nebula?.name ?? cluster?.names.en
  if (region) return { to: pathForTarget(subjectId, { layer: 'nebula', nebulaId: clusterIdOf(topicId) }), name: region }
  const subject = sky?.galaxies?.find((galaxy) => galaxy.subjectId === subjectId)?.name
  if (subject) return { to: pathForTarget(subjectId, { layer: 'map' }), name: subject }
  return null
}
