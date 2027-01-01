/*
 * 星球徽章的尺寸（#871）：星球画在进度圈里面，圈的线条谁也不碰。纯函数，PlanetBadge 来画。
 */
import { MOON, PLANET_RADIUS, regionPlanetArt, ringReach } from '@/features/starmap/regionPlanet/regionPlanetArt'

/** 徽章自己的单位：边长，进度圈的半径与线宽，星球的画最多放多大，以及它离圈至少多远。 */
export const BADGE = { box: 108, ring: 51, line: 4, scale: 0.73, gap: 3 } as const

/** 星球连同它的环和所有卫星，伸到离中心多远（画自己的单位）。 */
export function wholeReach(regionId: string): number {
  const free = regionPlanetArt(regionId)?.moons?.some((moon) => !moon.orbit)
  return Math.max(ringReach(regionId), free ? MOON.orbit + MOON.r : 0)
}

/** 星球的画按多大放进徽章：平常都一样大，环或卫星会碰到圈的才缩小一点。没有圈时也照这个大小，点亮第一颗时不会变。 */
export function badgeScale(regionId: string): number {
  const reach = wholeReach(regionId)
  const room = BADGE.ring - BADGE.line / 2 - BADGE.gap
  return reach > PLANET_RADIUS ? Math.min(BADGE.scale, room / reach) : BADGE.scale
}
