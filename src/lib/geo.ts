import countryMetaJson from '../data/countryMeta.json'
import type { ContinentFilter, CountryMeta } from './types'

export const COUNTRIES: readonly CountryMeta[] = countryMetaJson as CountryMeta[]

const byId = new Map(COUNTRIES.map((c) => [c.id, c]))
const byCode = new Map(COUNTRIES.filter((c) => c.code).map((c) => [c.code as string, c]))

export const countryById = (id: string) => byId.get(id)
export const countryByCode = (code: string) => byCode.get(code)

/** Countries this small are hard to hit on a globe, so they also get a marker. */
export const SMALL_COUNTRY_KM2 = 5000

export type View = { lat: number; lng: number; altitude: number }

export const CONTINENT_VIEW: Record<ContinentFilter, View> = {
  All: { lat: 20, lng: 15, altitude: 2.3 },
  Africa: { lat: 3, lng: 20, altitude: 1.9 },
  Asia: { lat: 33, lng: 90, altitude: 2 },
  Europe: { lat: 52, lng: 14, altitude: 1.1 },
  'North America': { lat: 45, lng: -100, altitude: 1.9 },
  'South America': { lat: -18, lng: -60, altitude: 1.9 },
  Oceania: { lat: -25, lng: 145, altitude: 1.9 },
}

export function countryCodesIn(continent: ContinentFilter): ReadonlySet<string> | undefined {
  if (continent === 'All') return undefined
  return new Set(
    COUNTRIES.filter((c) => c.continent === continent && c.code).map((c) => c.code as string),
  )
}

export function countryView(country: CountryMeta): View {
  // Zoom so the country roughly fills the view: small countries get a closer camera.
  const altitude = Math.min(1.6, Math.max(0.14, Math.sqrt(country.areaKm2Approx) / 1100))
  return { lat: country.labelLat, lng: country.labelLng, altitude }
}
