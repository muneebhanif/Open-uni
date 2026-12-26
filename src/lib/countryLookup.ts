/** Finds which country a latitude/longitude falls in, using the globe's own shapes. */

type Ring = number[][]
type Feature = {
  properties: { id: string }
  geometry: { type: 'MultiPolygon'; coordinates: Ring[][] }
}

type Indexed = {
  id: string
  polygons: { box: [number, number, number, number]; rings: Ring[] }[]
}

/**
 * How far (degrees) past a simplified coastline a dot may sit before it is dropped.
 * Natural Earth coasts are coarse, so a harbour university is often just offshore.
 * About 0.45 degrees is 50 km. A point that lands inside another country is never kept.
 */
const COAST_MARGIN = 0.45

function inRing(lng: number, lat: number, ring: Ring): boolean {
  let inside = false
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, yi] = ring[i]
    const [xj, yj] = ring[j]
    if (yi > lat !== yj > lat && lng < ((xj - xi) * (lat - yi)) / (yj - yi) + xi) inside = !inside
  }
  return inside
}

function hitCountry(country: Indexed, lat: number, lng: number): boolean {
  for (const { box, rings } of country.polygons) {
    if (lng < box[0] || lng > box[2] || lat < box[1] || lat > box[3]) continue
    if (!inRing(lng, lat, rings[0])) continue
    let inHole = false
    for (let h = 1; h < rings.length; h++) {
      if (inRing(lng, lat, rings[h])) {
        inHole = true
        break
      }
    }
    if (!inHole) return true
  }
  return false
}

export type CountryLocator = {
  countryAt: (lat: number, lng: number) => string | null
  /**
   * True when the point is inside that country, or just offshore of it and not
   * inside any other country. False when it falls on a neighbour's land.
   */
  contains: (countryId: string, lat: number, lng: number) => boolean
}

/** Spatial buckets, in degrees. A click only tests the countries whose shapes overlap that cell. */
const BUCKET = 18
/** Trusted-cell size. A cell is trusted only when every sample lands in the same country. */
const CELL = 3
const COLS = Math.round(360 / CELL)
const ROWS = Math.round(180 / CELL)

export function createCountryLocator(features: readonly Feature[]): CountryLocator {
  const index: Indexed[] = features.map((f) => ({
    id: f.properties.id,
    polygons: f.geometry.coordinates.map((rings) => {
      let minX = Infinity
      let minY = Infinity
      let maxX = -Infinity
      let maxY = -Infinity
      for (const [x, y] of rings[0]) {
        if (x < minX) minX = x
        if (x > maxX) maxX = x
        if (y < minY) minY = y
        if (y > maxY) maxY = y
      }
      return { box: [minX, minY, maxX, maxY], rings }
    }),
  }))
  const shapesById = new Map<string, Indexed[]>()
  const buckets = new Map<string, Indexed[]>()
  const addBucket = (key: string, country: Indexed) => {
    const list = buckets.get(key)
    if (!list) buckets.set(key, [country])
    else if (!list.includes(country)) list.push(country)
  }
  for (const country of index) {
    const group = shapesById.get(country.id)
    if (group) group.push(country)
    else shapesById.set(country.id, [country])
    for (const { box } of country.polygons) {
      let x0 = Math.floor(box[0] / BUCKET)
      let x1 = Math.floor(box[2] / BUCKET)
      const y0 = Math.floor(box[1] / BUCKET)
      const y1 = Math.floor(box[3] / BUCKET)
      // A bbox wider than half the world wraps the antimeridian. Cover every column.
      if (box[2] - box[0] > 180) {
        x0 = Math.floor(-180 / BUCKET)
        x1 = Math.floor(180 / BUCKET)
      }
      for (let x = x0; x <= x1; x++) {
        for (let y = y0; y <= y1; y++) addBucket(`${x}:${y}`, country)
      }
    }
  }

  function nearby(lat: number, lng: number): readonly Indexed[] {
    return buckets.get(`${Math.floor(lng / BUCKET)}:${Math.floor(lat / BUCKET)}`) ?? []
  }

  function countryAt(lat: number, lng: number): string | null {
    for (const country of nearby(lat, lng)) {
      if (hitCountry(country, lat, lng)) return country.id
    }
    return null
  }

  function near(country: Indexed, lat: number, lng: number): boolean {
    return country.polygons.some(
      ({ box }) =>
        lng >= box[0] - COAST_MARGIN &&
        lng <= box[2] + COAST_MARGIN &&
        lat >= box[1] - COAST_MARGIN &&
        lat <= box[3] + COAST_MARGIN,
    )
  }

  function exactContains(countryId: string, lat: number, lng: number): boolean {
    // One ISO code can be several shapes (Australia and its islands). Any of them counts.
    const own = shapesById.get(countryId)
    if (!own) return true
    for (const country of own) {
      if (hitCountry(country, lat, lng)) return true
    }
    for (const country of nearby(lat, lng)) {
      if (country.id !== countryId && hitCountry(country, lat, lng)) return false
    }
    return own.some((country) => near(country, lat, lng))
  }

  // Filled in idle slices so the first paint is not blocked. Empty means "not trusted yet".
  const trusted = new Array<string>(COLS * ROWS).fill('')
  let cursor = 0

  function fillCell(index: number) {
    const x = index % COLS
    const y = (index - x) / COLS
    const lng0 = -180 + x * CELL
    const lat0 = -90 + y * CELL
    const inset = 0.12
    const samples = [
      countryAt(Math.min(90, lat0 + CELL / 2), Math.min(179.9, lng0 + CELL / 2)),
      countryAt(Math.min(90, lat0 + inset), Math.min(179.9, lng0 + inset)),
      countryAt(Math.min(90, lat0 + inset), Math.min(179.9, lng0 + CELL - inset)),
      countryAt(Math.max(-90, Math.min(90, lat0 + CELL - inset)), Math.min(179.9, lng0 + inset)),
      countryAt(Math.max(-90, Math.min(90, lat0 + CELL - inset)), Math.min(179.9, lng0 + CELL - inset)),
    ]
    const first = samples[0]
    trusted[index] = first && samples.every((id) => id === first) ? first : ''
  }

  const schedule = (fn: () => void) => {
    const ric = (globalThis as { requestIdleCallback?: (cb: () => void) => number }).requestIdleCallback
    if (typeof ric === 'function') ric(fn)
  }
  const step = () => {
    const start = performance.now()
    while (cursor < trusted.length && performance.now() - start < 8) {
      fillCell(cursor)
      cursor++
    }
    if (cursor < trusted.length) schedule(step)
  }
  schedule(step)

  function contains(countryId: string, lat: number, lng: number): boolean {
    if (cursor > 0) {
      const x = Math.min(COLS - 1, Math.max(0, Math.floor((lng + 180) / CELL)))
      const y = Math.min(ROWS - 1, Math.max(0, Math.floor((lat + 90) / CELL)))
      const index = y * COLS + x
      // Only cells that have been filled, and only when the whole cell is one country.
      if (index < cursor && trusted[index] === countryId) return true
    }
    return exactContains(countryId, lat, lng)
  }

  return { countryAt, contains }
}

export function createCountryLookup(features: readonly Feature[]) {
  return createCountryLocator(features).countryAt
}
