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

function inRing(lng: number, lat: number, ring: Ring): boolean {
  let inside = false
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, yi] = ring[i]
    const [xj, yj] = ring[j]
    if (yi > lat !== yj > lat && lng < ((xj - xi) * (lat - yi)) / (yj - yi) + xi) inside = !inside
  }
  return inside
}

export function createCountryLookup(features: readonly Feature[]) {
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

  return function countryAt(lat: number, lng: number): string | null {
    for (const country of index) {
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
        if (!inHole) return country.id
      }
    }
    return null
  }
}
