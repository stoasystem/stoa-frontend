/*
 * Murmi, the observatory marmot.
 *
 * An alpine marmot, because it is the animal of this country's mountains and
 * the word has the same root in all four languages.
 *
 * A 3D character rendered in Blender, one still per mood, in
 * `src/components/brand/murmi/` (WebP, transparent, all 76:72, one camera and
 * one ground line, so moods swap in place). Three pictures of each:
 *   - `<mood>.bust`: the face close up with the pose's gesture or prop, for
 *     below 40px and `--murmi-inline`, where a whole figure's face is a few
 *     pixels wide;
 *   - `<mood>.full`: the whole figure, up to `--murmi-state`, and in a bubble
 *     it speaks in (`MurmiStands`, `--murmi-stands`);
 *   - `<mood>.large`: the same, for the places where it is the picture
 *     (`--murmi-says`).
 * `<mood>.blink` is `large` with the eyelids shut; moods whose eyes are shut
 * already have none. `<mood>.loop` is a four-second animated performance, for
 * `waving` and `pointing` (264 px, 48 of the 96 frames: every blink frame, the
 * rest where it moves most; about 330 kB each, #900). Only the pictures a page shows are loaded; with data
 * saver on, or on a slow connection, a loop is not loaded at all and the still
 * picture stays, with the CSS breathing below, which costs nothing to load; a
 * loop already downloaded plays on when the connection gets slower (#900).
 *
 * `animated` plays the pose's loop where it has one and is 40px or more
 * (`MurmiStands` leaves it out); otherwise a quiet idle loop in CSS
 * (murmi.css): breathing, a blink, and a movement of the whole figure for the
 * lively ones. `entrance` is
 * the one-shot instead: the figure pops up into place, plays its movement
 * once, and rests (for a notice that appears, such as the usage period
 * banner, #616). Both are off by default, and under
 * `prefers-reduced-motion: reduce` the figure holds still whatever the props
 * say.
 *
 * It is decorative. Everything Murmi is used to say is also said in text, so
 * the figure carries `aria-hidden` and a reader who never sees it misses
 * nothing.
 */
import { useEffect, useState, useSyncExternalStore } from 'react'
import { useMediaQuery } from '@/hooks/layout/useMediaQuery'
import { cn } from '@/lib/utils'
import '@/components/brand/murmi.css'

export type MurmiMood =
  /** Beside an empty state, a greeting, the quiet moments. */
  | 'calm'
  /** At the telescope: a lesson is waiting, something is worth looking at. */
  | 'watching'
  /** A knowledge point has just lit. A big open smile; used sparingly. */
  | 'delighted'
  /** An answer was wrong. Not disappointed — looking again, paw at the chin. */
  | 'thinking'
  /** A greeting: one paw raised. The first screen of the day, a welcome. */
  | 'waving'
  /** A paw pointing to the side, toward the star it suggests next. */
  | 'pointing'
  /**
   * One arm reaching out and down, a digit pointing at what is below and to
   * the right; the other paw under the muzzle, three thought dots rising
   * beside the head; eyes on the place it points to: "tell me here" over
   * Ask's composer (#586). `thinking`'s face, `pointing`'s paw turned down.
   */
  | 'guiding'
  /** Both paws up: a whole set finished. Bigger than `delighted`; rarer still. */
  | 'cheering'
  /** A star quiz passed with a slip: well done, not the big one. Paws clapping at the chest. */
  | 'clapping'
  /** Holding an open star chart: loading, a lesson in progress. */
  | 'reading'
  /** Eyes closed, a few z's: nothing is due right now. */
  | 'sleeping'
  /** Head tilted, one ear up, a small question mark: `thinking`'s lighter cousin. */
  | 'curious'
  /** Upright, paws at the mouth: the marmot's alarm whistle. Something needs attention (reviews due). */
  | 'calling'
  /**
   * Round glasses, a slate held up with three step marks: the `concise` answer
   * style. Focused, never stern: the usual smile stays.
   */
  | 'steps'
  /** Eyes smiling shut, cheeks warm, a glowing star held out in both paws: the `encouraging` answer style. */
  | 'offering'
  /** An apple in one paw, a ringed planet in the other, a bulb overhead: the `vivid` answer style (an analogy). */
  | 'storytelling'
  /**
   * A small hourglass held in both paws, looked at attentively (not worried):
   * the usage period ends soon (#616). Moving, the sand runs down and the glass
   * is turned over once.
   */
  | 'hourglass'
  /** A sealed letter held out in both paws, smiling: the usage period has ended, ask to renew it (#616). */
  | 'letter'

/** Every mood, in the order the gallery shows them. */
export const MURMI_MOODS = [
  'calm',
  'watching',
  'delighted',
  'thinking',
  'waving',
  'pointing',
  'guiding',
  'cheering',
  'clapping',
  'reading',
  'sleeping',
  'curious',
  'calling',
  'steps',
  'offering',
  'storytelling',
  'hourglass',
  'letter',
] as const satisfies readonly MurmiMood[]

type Picture = 'bust' | 'full' | 'large' | 'blink' | 'loop'

const PICTURES = import.meta.glob<string>('./murmi/*.webp', { eager: true, query: '?url', import: 'default' })

function picture(mood: MurmiMood, kind: Picture): string | undefined {
  return PICTURES[`./murmi/${mood}.${kind}.webp`]
}

/**
 * Which picture a size takes. A token's pixels are not known here, so each is
 * named; an unknown length takes the large one, which is sharp at any size.
 */
function pictureFor(size: number | string): 'bust' | 'full' | 'large' {
  if (typeof size === 'number') return size < 40 ? 'bust' : size <= 80 ? 'full' : 'large'
  if (size.includes('--murmi-inline')) return 'bust'
  return size.includes('--murmi-state') || size.includes('--murmi-stands') ? 'full' : 'large'
}

type Connection = EventTarget & { saveData?: boolean; effectiveType?: string }

const connection = () => (typeof navigator === 'undefined' ? undefined : (navigator as Navigator & { connection?: Connection }).connection)

/** Data saver on, or a connection at 3G or slower (the Network Information API; where there is none, it is fast). */
function lightOnData(): boolean {
  const now = connection()
  return now?.saveData === true || ['slow-2g', '2g', '3g'].includes(now?.effectiveType ?? '')
}

function onConnectionChange(changed: () => void) {
  const now = connection()
  now?.addEventListener('change', changed)
  return () => now?.removeEventListener('change', changed)
}

/** The performances this page has downloaded: the connection decides only whether one is fetched, not whether one here plays. */
const downloaded = new Set<string>()

/** Forgets them, so each test starts on a page that has downloaded nothing. */
export function forgetDownloadedLoops() {
  downloaded.clear()
}

/**
 * Whether a performance has been downloaded. It is the heaviest picture, so the
 * still pose stands in until then, and stays if it never comes. Fetched off the
 * page: an SVG `<image>` does not reliably report its first load.
 */
function useArrived(url: string | undefined): boolean {
  const [arrived, setArrived] = useState<string>()
  useEffect(() => {
    if (!url) return
    const image = new Image()
    image.onload = () => {
      downloaded.add(url)
      setArrived(url)
    }
    image.src = url
    return () => {
      image.onload = null
    }
  }, [url])
  return url !== undefined && arrived === url
}

export function Murmi({
  mood = 'calm',
  size = 'var(--murmi-state)',
  animated = false,
  facing = 'right',
  entrance = false,
  className,
}: {
  mood?: MurmiMood
  /** A number is a count of pixels; anything else is a CSS length, such as a token. */
  size?: number | string
  /** A quiet idle loop for the pose (breath, blink, a movement for the lively ones). Still under reduced motion. */
  animated?: boolean
  /**
   * Which way the figure looks and points. Rendered facing right; `left` mirrors
   * it on an inner group, so the box, its size and its data attributes stay.
   */
  facing?: 'left' | 'right'
  /**
   * A one-shot entrance for a notice that appears: the figure pops up into
   * place, plays its pose's movement once, and rests (about two seconds). Never loops. Under reduced motion it is simply
   * there, at rest. Replay it by remounting (a new `key`).
   */
  entrance?: boolean
  className?: string
}) {
  const measured = typeof size === 'number'
  const kind = pictureFor(size)
  const still = useMediaQuery('(prefers-reduced-motion: reduce)')
  // The close-up is too small for a blink to be seen.
  const moves = animated && kind !== 'bust'
  // The pose's own performance, rendered from the rig; it carries its own breath and blink.
  // With data saver on or a slow connection, no loop and no blink to download; a loop already here plays on.
  // Not in a bubble (`MurmiStands`): a third of a megabyte for a figure beside two lines of text, which breathes and blinks as it is.
  const light = useSyncExternalStore(onConnectionChange, lightOnData, () => false)
  const own = size === 'var(--murmi-stands)' ? undefined : picture(mood, 'loop')
  const loop = moves && !still && own && (!light || downloaded.has(own)) ? own : undefined
  const performing = useArrived(loop)
  const blink = moves && !light && !loop ? picture(mood, 'blink') : undefined

  const figure = (
    <g className={loop ? undefined : 'murmi-part murmi-figure'}>
      <image href={performing ? loop : picture(mood, kind)} width="76" height="72" />
      {blink && <image href={blink} width="76" height="72" className="murmi-part murmi-blink" />}
    </g>
  )

  return (
    <svg
      viewBox="0 0 76 72"
      width={measured ? size : undefined}
      height={measured ? size : undefined}
      style={measured ? undefined : { width: size, height: size }}
      data-murmi={mood}
      data-murmi-picture={kind}
      data-murmi-animated={animated ? '' : undefined}
      data-murmi-facing={facing}
      data-murmi-entrance={entrance ? '' : undefined}
      aria-hidden="true"
      focusable="false"
      className={cn('shrink-0', animated && 'murmi--animated', entrance && 'murmi--entrance', className)}
    >
      {/* The mirror is its own group: the part inside may take a CSS transform, which would replace it. */}
      <g transform={facing === 'left' ? 'matrix(-1 0 0 1 76 0)' : undefined}>
        {/* The entrance's rise is a group of its own too, outside the pose's own movement. */}
        {entrance ? <g className="murmi-part murmi-rise">{figure}</g> : figure}
      </g>
    </svg>
  )
}
