export type Level = 'BS' | 'MS'
export type Scale = 'cgpa' | 'percent'

export const CONTINENTS = [
  'Africa',
  'Asia',
  'Europe',
  'North America',
  'South America',
  'Oceania',
] as const
export type Continent = (typeof CONTINENTS)[number]
export type ContinentFilter = 'All' | Continent

export type Program = {
  level: Level
  /** Minimum CGPA out of 4. null means not published or not verified. */
  minCgpa4: number | null
  /** Minimum percentage. null means not published or not verified. */
  minPercent: number | null
  /** Which program or page the number came from. */
  note?: string
}

export type University = {
  id: string
  name: string
  countryCode: string
  city?: string
  lat: number | null
  lng: number | null
  website?: string
  programs: Program[]
  applyUrl: string | null
  sourceUrl: string | null
  lastChecked: string
  verified: boolean
}

export type CountryMeta = {
  /** ISO_A2_EH code, or "X-<ADM0_A3>" for the few without one. */
  id: string
  code: string | null
  name: string
  continent: Continent
  labelLat: number
  labelLng: number
  areaKm2Approx: number
}
