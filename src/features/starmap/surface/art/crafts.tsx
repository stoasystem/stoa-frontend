/* What crosses from one topic to the next: a saucer, a sailing boat, a rover, a balloon. All face right. */
import type { ReactNode } from 'react'
import type { SurfacePlanet } from '@/features/starmap/surface/themes'
import { Shade, tone } from '@/features/starmap/surface/art/bits'

const WHEELS = [-16, 0, 16]

export const CRAFTS: Record<SurfacePlanet, ReactNode> = {
  saturn: (
    <>
      <ellipse cy="17" rx="17" ry="4" fill={tone('shade')} opacity="0.2" />
      <path d="M-34 -4h-12M-30 3h-9" stroke={tone('paper')} strokeWidth="3" opacity="0.75" />
      <path d="M-10 -5C-10 -21 12 -21 12 -5Z" fill={tone('crystal')} />
      <Shade d="M3 -17C10 -16 12 -11 12 -5H5C7 -9 6 -14 3 -17Z" by={0.16} />
      <path d="M-25 0C-22 -8 24 -8 27 0C22 9 -20 9 -25 0Z" fill={tone('craft')} />
      <path d="M27 0C22 9 -20 9 -25 0C-14 4 16 4 27 0Z" fill={tone('craft-shade')} />
      <path d="M-12 0h.01M1 1h.01M14 0h.01" stroke={tone('paper')} strokeWidth="4" />
    </>
  ),
  earth: (
    <>
      <path d="M-42 9h16M-34 15h22" stroke={tone('paper')} strokeWidth="4" opacity="0.7" />
      <path d="M-19 2H21C19 10 14 14 7 14H-9C-15 14 -18 9 -19 2Z" fill={tone('flag')} />
      <Shade d="M8 2H21C19 10 14 14 7 14H2C7 11 8 7 8 2Z" by={0.22} />
      <rect x="-1.5" y="-29" width="3" height="32" fill={tone('trunk')} />
      <path d="M3 -28C15 -21 19 -10 19 -2H3Z" fill={tone('paper')} />
      <path d="M-3 -22C-12 -16 -15 -8 -15 -2H-3Z" fill={tone('craft')} />
    </>
  ),
  mars: (
    <>
      <path d="M-30 14h-14M-32 10h-7" stroke={tone('beach')} strokeWidth="3" opacity="0.8" />
      <path d="M-14 9L-4 3L12 9" stroke={tone('axle')} strokeWidth="3" />
      <path d="M-20 -7H16L20 3H-17Z" fill={tone('metal')} />
      <Shade d="M4 -7H16L20 3H8Z" by={0.16} />
      <path d="M-23 -11H4L7 -7H-20Z" fill={tone('panel')} />
      <path d="M11 -7V-24" stroke={tone('axle')} strokeWidth="2.6" />
      <rect x="5" y="-31" width="15" height="9" rx="3" fill={tone('metal')} />
      <circle cx="16" cy="-26.5" r="2.4" fill={tone('shade')} />
      {WHEELS.map((x) => (
        <circle key={x} cx={x} cy="12" r="4.1" fill={tone('hub')} stroke={tone('axle')} strokeWidth="3.8" />
      ))}
    </>
  ),
  jupiter: (
    <>
      <path d="M0 -44C20 -44 24 -26 16 -13L6 0H-6L-16 -13C-24 -26 -20 -44 0 -44Z" fill={tone('craft')} />
      <path d="M0 -44C-8 -38 -8 -14 -3 0H3C8 -14 8 -38 0 -44Z" fill={tone('paper')} />
      <Shade d="M8 -42.5C22 -38 23 -25 16 -13L6 0H2C12 -14 14 -32 8 -42.5Z" by={0.18} />
      <path d="M-5 0L-4 6M5 0L4 6" stroke={tone('trunk')} strokeWidth="1.6" />
      <rect x="-6" y="6" width="12" height="9" rx="2.5" fill={tone('wood')} />
    </>
  ),
}
