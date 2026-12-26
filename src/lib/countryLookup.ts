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
  for (const country of index) {
    const group = shapesById.get(country.id)
    if (group) group.push(country)
    else shapesById.set(country.id, [country])
  }

  function countryAt(lat: number, lng: number): string | null {
    for (const country of index) {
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

  function contains(countryId: string, lat: number, lng: number): boolean {
    // One ISO code can be several shapes (Australia and its islands). Any of them counts.
    const own = shapesById.get(countryId)
    if (!own) return true
    for (const country of own) {
      if (hitCountry(country, lat, lng)) return true
    }
    for (const country of index) {
      if (country.id !== countryId && hitCountry(country, lat, lng)) return false
    }
    return own.some((country) => near(country, lat, lng))
  }

  return { countryAt, contains }
}

export function createCountryLookup(features: readonly Feature[]) {
  return createCountryLocator(features).countryAt
}
