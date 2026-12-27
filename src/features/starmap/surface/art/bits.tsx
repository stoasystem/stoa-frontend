/** A colour of the way down, by its name in `surface.css`. */
export const tone = (name: string) => `var(--ground-${name})`

/** Round (0, 0). */
export function Cloud() {
  return (
    <>
      <g fill={tone('cloud')}>
        <rect x="-46" y="0" width="92" height="17" rx="8.5" />
        <rect x="-22" y="-13" width="56" height="17" rx="8.5" />
        <rect x="-64" y="13" width="66" height="13" rx="6.5" />
      </g>
      <path d="M-1 14H39M-55.5 23.5H-6.5M6 -1H28" stroke={tone('cloud-shade')} strokeWidth="5" />
    </>
  )
}
