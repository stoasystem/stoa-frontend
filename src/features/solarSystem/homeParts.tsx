/* What the home draws in either tier (ADR 0009): a planet with its share lit, and the search. */
import { useCallback, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { useLocation, useNavigate } from 'react-router-dom'
import { ConstellationSearch, FIND_BUTTON } from '@/features/starmap/components/ConstellationSearch'
import { jumpRoute, type JumpTarget } from '@/features/starmap/search/searchIndex'
import { isWide } from '@/features/starmap/view/layers'
import { PlanetGlyph } from '@/features/solarSystem/PlanetGlyph'
import type { Planet } from '@/features/solarSystem/solarHome'
import { useTopBarSlot } from '@/layouts/topBarSlot'

/** 卡 137：「上次学到」的金环比进度环再外一圈；静止时两圈。 */
const LAST_RING = { r: 56, still: 63 }

/** A planet's glyph with its share lit as a gold arc round it; the planet last studied ripples a gold ring (card 137). */
export function Lit({ body, size, share, last, still, badge, beacon, grow }: { body: Planet['body'] | 'sun'; size: number; share: number; last?: boolean; still?: boolean; badge?: ReactNode; beacon?: boolean; grow?: boolean }) {
  // Round the body, clear of the sun's rays.
  const r = body === 'sun' ? 62 : 48
  return (
    <span className="solar-planet-glyph" style={{ width: size, height: size }}>
      <PlanetGlyph body={body} size={`${size}px`} />
      <svg aria-hidden="true" viewBox="-72 -72 144 144" width={size} height={size} data-solar-ring={Math.round(share * 100)}>
        <circle className="solar-ring-track" r={r} />
        {share > 0 && (
          <circle className={grow ? 'solar-ring-lit solar-ring-grow' : 'solar-ring-lit'} data-solar-ring-grow={grow || undefined} r={r} pathLength={100} strokeDasharray={`${share * 100} 100`} transform="rotate(-90)" />
        )}
        {last && (
          <g data-solar-last-ring={still ? 'still' : 'ripple'}>
            <circle className="solar-last-ring" r={LAST_RING.r} />
            {still && <circle className="solar-last-ring" r={LAST_RING.still} />}
          </g>
        )}
      </svg>
      {/* The ring that goes out is a picture of its own (#983): the browser moves it on the graphics card, nothing is laid out again each frame. */}
      {last && !still && (
        <svg aria-hidden="true" viewBox="-72 -72 144 144" width={size} height={size} className="attn-ripple" data-solar-ripple>
          <circle className="solar-last-ring" r={LAST_RING.r} />
        </svg>
      )}
      {/* The start beacon of the motion library (卡 137): two thin rings going out, each a picture of its own (#983); reduced motion keeps one, still. */}
      {beacon && (
        <span data-solar-beacon className="contents">
          {(['1', '2'] as const).map((ring) => (
            <svg key={ring} aria-hidden="true" viewBox="-72 -72 144 144" width={size} height={size} className="attn-beacon" data-attn-ring={ring}>
              <circle className="solar-last-ring" r={LAST_RING.r} />
            </svg>
          ))}
        </span>
      )}
      {badge && (
        // On the progress ring at its top right (45°), whatever the planet's size.
        <span className="solar-due-anchor" style={{ left: size / 2 + (size * r * Math.SQRT1_2) / 144, top: size / 2 - (size * r * Math.SQRT1_2) / 144 }}>
          {badge}
        </span>
      )}
    </span>
  )
}

/**
 * 卡 139：首页的搜索，与星图同一个组件、同一个索引、同一个 / 快捷键；选中跳到那一科的星座或知识点。
 * 在应用外壳里，按钮与星图一样在顶栏那一行（铃铛左边，`TopBarSlotContext`），宽窄也按星图的 `isWide`；
 * 面板开在首页里、按钮下方。没有外壳时（测试、预览台）画在首页右上角。
 */
export function HomeSearch({ map, subjectId, width, getContainer }: { map: Parameters<typeof ConstellationSearch>[0]['map']; subjectId: string; width: number; getContainer: () => HTMLElement | null }) {
  const slot = useTopBarSlot()
  const navigate = useNavigate()
  const { search } = useLocation()
  const onJump = useCallback(
    (target: JumpTarget) => {
      const { to, state } = jumpRoute(map, target, search)
      navigate(to, { state })
    },
    [map, navigate, search],
  )
  const wide = width === 0 || isWide({ width, height: 0 })
  const tool = <ConstellationSearch map={map} subjectId={subjectId} wide={wide} onJump={onJump} getContainer={getContainer} triggerClassName={FIND_BUTTON} place={slot ? 'topBar' : 'stage'} />
  if (slot) return createPortal(tool, slot)
  return (
    <div data-solar-search className="solar-search">
      {tool}
    </div>
  )
}
