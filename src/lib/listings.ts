import type { DirectoryEntry } from './directory'
import { normalizeForSearch } from './directory'
import { countryByCode } from './geo'
import type { University } from './types'

/** One university as shown in lists and on the globe, from either data layer. */
export type Listing = {
  id: string
  name: string
  countryCode: string
  city: string | null
  lat: number | null
  lng: number | null
  website: string | null
  applyUrl: string | null
  sourceUrl: string | null
  lastChecked: string | null
  /** True for hand-checked records in universities.json. */
  curated: boolean
  /** Lower-case, accent-free name for searching. */
  key: string
}

export function buildListings(
  curated: readonly University[],
  directory: readonly DirectoryEntry[],
): Listing[] {
  const list: Listing[] = []
  for (const u of curated) {
    list.push({
      id: u.id,
      name: u.name,
      countryCode: u.countryCode,
      city: u.city ?? null,
      lat: u.lat,
      lng: u.lng,
      website: u.website ?? null,
      applyUrl: u.applyUrl,
      sourceUrl: u.sourceUrl,
      lastChecked: u.lastChecked,
      curated: true,
      key: normalizeForSearch(u.name),
    })
  }
  for (const e of directory) {
    list.push({
      id: e.id,
      name: e.name,
      countryCode: e.countryCode,
      city: e.city || null,
      lat: e.lat,
      lng: e.lng,
      website: e.website || null,
      applyUrl: null,
      sourceUrl: null,
      lastChecked: null,
      curated: false,
      key: normalizeForSearch(e.name),
    })
  }
  // Hand-checked records first, then A to Z.
  return list.sort(
    (a, b) => Number(b.curated) - Number(a.curated) || a.name.localeCompare(b.name),
  )
}

export const MIN_QUERY_LENGTH = 2

export type ListFilter = {
  /** Country codes allowed (for example, one continent). */
  codes?: ReadonlySet<string>
  country: string | null
  city: string | null
  query: string
}

export function isSearching(query: string): boolean {
  return query.trim().length >= MIN_QUERY_LENGTH
}

export function hasActiveFilter(filter: ListFilter): boolean {
  return filter.country !== null || filter.city !== null || isSearching(filter.query)
}

/**
 * How many search hits to draw before a country is open.
 * A short name can match thousands of universities; the list still has all of them.
 */
export const SEARCH_MARKER_CAP = 80

/**
 * Dots for the globe. Until a country is open, one dot per country (a hand-checked
 * record when there is one). Opening a country draws every matching university.
 */
export function markersForGlobe(
  listings: readonly Listing[],
  filter: ListFilter,
  /** Drawn even when the overview cap would leave it out, so a chosen card can fly to it. */
  pinId?: string | null,
): Listing[] {
  const onMap = (listing: Listing) =>
    listing.lat !== null &&
    listing.lng !== null &&
    (!filter.codes || filter.codes.has(listing.countryCode))

  if (filter.country) return withPin(listings, filter, filterListings(listings, filter).filter(onMap), pinId)

  if (isSearching(filter.query)) {
    return withPin(
      listings,
      filter,
      filterListings(listings, filter).filter(onMap).slice(0, SEARCH_MARKER_CAP),
      pinId,
    )
  }

  // Listings are hand-checked first, so the first dot kept for a country is curated.
  const seen = new Set<string>()
  const overview: Listing[] = []
  for (const listing of listings) {
    if (!onMap(listing) || seen.has(listing.countryCode)) continue
    seen.add(listing.countryCode)
    overview.push(listing)
  }
  return withPin(listings, filter, overview, pinId)
}

function withPin(
  listings: readonly Listing[],
  filter: ListFilter,
  chosen: Listing[],
  pinId?: string | null,
): Listing[] {
  if (!pinId || chosen.some((listing) => listing.id === pinId)) return chosen
  const extra = listings.find(
    (listing) =>
      listing.id === pinId &&
      listing.lat !== null &&
      listing.lng !== null &&
      (!filter.codes || filter.codes.has(listing.countryCode)) &&
      (!filter.country || listing.countryCode === filter.country),
  )
  return extra ? [...chosen, extra] : chosen
}

export function filterListings(listings: readonly Listing[], filter: ListFilter): Listing[] {
  const term = isSearching(filter.query) ? normalizeForSearch(filter.query.trim()) : ''
  return listings.filter((l) => {
    if (filter.codes && !filter.codes.has(l.countryCode)) return false
    if (filter.country && l.countryCode !== filter.country) return false
    if (filter.city && l.city !== filter.city) return false
    return term === '' || l.key.includes(term)
  })
}

export type CountryOption = { code: string; id: string; name: string; count: number }

export function countryOptions(
  listings: readonly Listing[],
  codes?: ReadonlySet<string>,
): CountryOption[] {
  const counts = new Map<string, number>()
  for (const l of listings) {
    if (codes && !codes.has(l.countryCode)) continue
    counts.set(l.countryCode, (counts.get(l.countryCode) ?? 0) + 1)
  }
  const options: CountryOption[] = []
  for (const [code, count] of counts) {
    const country = countryByCode(code)
    if (country) options.push({ code, id: country.id, name: country.name, count })
  }
  return options.sort((a, b) => a.name.localeCompare(b.name))
}

export type CityOption = { name: string; count: number }

export function cityOptions(listings: readonly Listing[], countryCode: string): CityOption[] {
  const counts = new Map<string, number>()
  for (const l of listings) {
    if (l.countryCode !== countryCode || !l.city) continue
    counts.set(l.city, (counts.get(l.city) ?? 0) + 1)
  }
  return [...counts]
    .map(([name, count]) => ({ name, count }))
    .sort((a, b) => a.name.localeCompare(b.name))
}

export function centerOf(listings: readonly Listing[]): { lat: number; lng: number } | null {
  let lat = 0
  let x = 0
  let y = 0
  let n = 0
  for (const l of listings) {
    if (l.lat === null || l.lng === null) continue
    lat += l.lat
    // Average on the unit circle so longitudes near 180 degrees do not break.
    x += Math.cos((l.lng * Math.PI) / 180)
    y += Math.sin((l.lng * Math.PI) / 180)
    n++
  }
  if (n === 0) return null
  return { lat: lat / n, lng: (Math.atan2(y, x) * 180) / Math.PI }
}

export function countByCountry(listings: readonly Listing[]): Map<string, number> {
  const counts = new Map<string, number>()
  for (const l of listings) counts.set(l.countryCode, (counts.get(l.countryCode) ?? 0) + 1)
  return counts
}
