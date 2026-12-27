/* What Saturn's islands have of their own from inside (stoa-frontend#859), by land: see `landDetails.ts`. */
import { ink } from '@/features/chapter/island/drawings'
import type { LandDetails } from '@/features/chapter/island/landDetails'
import { Cactus, Pine } from '@/features/starmap/islands/scenery'

const Boulders = () => (
  <>
    <ellipse cx="4" cy="5" rx="32" ry="6" fill={ink('shade')} />
    <path d="M-30 5C-32 -12 -20 -24 -6 -22C8 -22 14 -8 13 5Z" fill={ink('rock')} />
    <path d="M-6 -22C8 -22 14 -8 13 5H0C3 -8 2 -16 -6 -22Z" fill={ink('rock-shade')} />
    <path d="M10 7C10 -4 17 -10 23 -9C30 -8 33 0 32 7Z" fill={ink('rock')} />
  </>
)
const Firs = () => (
  <>
    <g transform="translate(-13 0) scale(.5)"><Pine /></g>
    <g transform="translate(14 6) scale(.36)"><Pine /></g>
  </>
)
const Snowman = () => (
  <>
    <ellipse cx="6" cy="5" rx="26" ry="6" fill={ink('shade')} />
    <circle cy="-10" r="17" fill={ink('snow')} />
    <path d="M7 -25a17 17 0 0 1 0 30a22 22 0 0 0 0 -30Z" fill={ink('snow-shade')} />
    <circle cy="-36" r="12" fill={ink('snow')} />
    <path d="M-12 -28Q0 -20 13 -28L12 -23Q0 -16 -12 -23Z" fill={ink('fin')} />
    <path d="M9 -26L16 -14L10 -13L5 -24Z" fill={ink('fin-shade')} />
    <circle cx="-5" cy="-39" r="1.8" fill={ink('button-edge')} />
    <circle cx="4" cy="-39" r="1.8" fill={ink('button-edge')} />
    <path d="M0 -36L11 -33L0 -32Z" fill={ink('nose')} />
    <path d="M-8 -47H8V-58H-8ZM-12 -47H12V-44H-12Z" fill={ink('trunk')} />
  </>
)
const SmallCactus = () => <g transform="scale(.56)"><Cactus /></g>

export const SATURN_DETAILS: Partial<Record<string, LandDetails>> = {
  ice: { small: [Firs, Snowman, Boulders] },
  dunes: { small: [SmallCactus, Boulders] },
}
