/** The rocket that carries Murmi from island to island (stoa-frontend#859), flying to the right, its middle at (0, 0). */
import { isle } from '@/features/starmap/planetMap/art/tone'

export function Rocket() {
  return (
    <>
      <path d="M-52 -7L-86 0L-52 7Z" fill={isle('flame')} />
      <path d="M-50 -5L-68 0L-50 5Z" fill={isle('flame-core')} />
      <path d="M-34 -12L-54 -28L-20 -17Z" fill={isle('fin')} />
      <path d="M-34 12L-54 28L-20 17Z" fill={isle('fin-dim')} />
      <path d="M-52 -10C-20 -26 26 -20 52 0C26 20 -20 26 -52 10Z" fill={isle('hull')} />
      <path d="M-52 10C-20 26 26 20 52 0C20 8 -20 10 -52 4Z" fill={isle('hull-dim')} />
      <path d="M28 -12.5C38 -9 46 -4 52 0C46 4 38 9 28 12.5Z" fill={isle('nose')} />
      <circle cx="4" cy="-3" r="9.5" fill={isle('hull-dim')} />
      <circle cx="4" cy="-3" r="6.5" fill={isle('glass')} />
      <path d="M0 -6a5 5 0 0 1 6 -2" stroke={isle('glass-glint')} strokeWidth="2" fill="none" strokeLinecap="round" />
    </>
  )
}
