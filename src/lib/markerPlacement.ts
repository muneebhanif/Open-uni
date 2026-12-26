/**
 * Where university dots are allowed to sit.
 * Campuses recorded on the same spot are eased apart on the ground, by a few kilometres,
 * and a shift that would enter another country is rejected. Dots therefore
 * stay inside the country they belong to instead of sliding across the border.
 */

export type MarkerPoint = {
  lat: number | null
  lng: number | null
  countryCode: string
}

export type PlacedMarker = {
  lat: number
  lng: number
  visible: boolean
}

/**
 * Dots closer than this are the same campus recorded twice. Only those are eased
 * apart. Distinct campuses stay on their real coordinates, so a university near a
 * border is never walked into the next country.
 */
const STACK_DEG = 0.012
/** About 3.3 km between eased dots, still inside one city. */
const SEP_DEG = 0.03
const MAX_SHIFT = 12
const GOLDEN_ANGLE = 2.399963229728653

function wrapLng(lng: number): number {
  let x = lng
  while (x > 180) x -= 360
  while (x < -180) x += 360
  return x
}

function cellKey(lat: number, lng: number): string {
  return `${Math.round(lat / STACK_DEG)}:${Math.round(lng / STACK_DEG)}`
}

export function placeMarkerDots(
  markers: readonly MarkerPoint[],
  contains: (countryCode: string, lat: number, lng: number) => boolean,
  options?: { spread?: boolean },
): PlacedMarker[] {
  const spread = options?.spread ?? false
  const placed: PlacedMarker[] = new Array(markers.length)
  const occupied = new Map<string, number[]>()

  const stackedOn = (lat: number, lng: number): boolean => {
    const cx = Math.round(lat / STACK_DEG)
    const cy = Math.round(lng / STACK_DEG)
    const cos = Math.cos((lat * Math.PI) / 180)
    for (let dx = -1; dx <= 1; dx++) {
      for (let dy = -1; dy <= 1; dy++) {
        const list = occupied.get(`${cx + dx}:${cy + dy}`)
        if (!list) continue
        for (const index of list) {
          const other = placed[index]
          const dlat = other.lat - lat
          const dlng = (other.lng - lng) * cos
          if (dlat * dlat + dlng * dlng < STACK_DEG * STACK_DEG) return true
        }
      }
    }
    return false
  }

  const occupy = (index: number, lat: number, lng: number) => {
    const key = cellKey(lat, lng)
    const list = occupied.get(key)
    if (list) list.push(index)
    else occupied.set(key, [index])
  }

  for (let i = 0; i < markers.length; i++) {
    const marker = markers[i]
    if (marker.lat === null || marker.lng === null || !contains(marker.countryCode, marker.lat, marker.lng)) {
      placed[i] = { lat: marker.lat ?? 0, lng: marker.lng ?? 0, visible: false }
      continue
    }

    let lat = marker.lat
    let lng = marker.lng
    if (spread && stackedOn(lat, lng)) {
      const cos = Math.cos((marker.lat * Math.PI) / 180) || 0.2
      for (let n = 1; n <= MAX_SHIFT; n++) {
        const angle = n * GOLDEN_ANGLE
        const radius = SEP_DEG * Math.sqrt(n)
        const nextLat = Math.max(-85, Math.min(85, marker.lat + Math.sin(angle) * radius))
        const nextLng = wrapLng(marker.lng + (Math.cos(angle) * radius) / cos)
        if (stackedOn(nextLat, nextLng)) continue
        if (!contains(marker.countryCode, nextLat, nextLng)) continue
        lat = nextLat
        lng = nextLng
        break
      }
    }

    placed[i] = { lat, lng, visible: true }
    if (spread) occupy(i, lat, lng)
  }

  return placed
}
