/** A colour of the planet's map, by its name in `planetMap.css`. */
export const isle = (name: string) => `var(--isle-${name})`

/** A colour of the ground, as it is by night (`islands/scenery.css`). */
export const night = (name: string) => `color-mix(in srgb, ${isle(name)} var(--isle-daylight), var(--isle-dusk))`
