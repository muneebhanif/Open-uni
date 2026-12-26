import { countryByCode } from '../lib/geo'
import { CONTINENTS, type ContinentFilter } from '../lib/types'

/** Europe is the default so the first view is not every university in the world. */
export const DEFAULT_CONTINENT: ContinentFilter = 'Europe'

function continentOf(raw: string | null, countryCode: string | null): ContinentFilter {
  if (raw === 'All') return 'All'
  if (raw && (CONTINENTS as readonly string[]).includes(raw)) return raw as ContinentFilter
  if (countryCode) return countryByCode(countryCode)?.continent ?? DEFAULT_CONTINENT
  return DEFAULT_CONTINENT
}

export type UrlState = {
  continent: ContinentFilter
  /** ISO 3166-1 alpha-2 code, or null. */
  country: string | null
  city: string | null
  query: string
}

export const DEFAULT_STATE: UrlState = {
  continent: DEFAULT_CONTINENT,
  country: null,
  city: null,
  query: '',
}

export function readUrlState(search: string): UrlState {
  const params = new URLSearchParams(search)
  const rawCountry = (params.get('country') ?? '').toUpperCase()
  const country = /^[A-Z]{2}$/.test(rawCountry) ? rawCountry : null
  const city = params.get('city')
  return {
    continent: continentOf(params.get('continent'), country),
    country,
    city: country && city ? city.slice(0, 80) : null,
    query: (params.get('q') ?? '').slice(0, 80),
  }
}

export function writeUrlState(state: UrlState): string {
  const params = new URLSearchParams()
  if (state.continent !== DEFAULT_CONTINENT) params.set('continent', state.continent)
  if (state.country) params.set('country', state.country)
  if (state.country && state.city) params.set('city', state.city)
  if (state.query) params.set('q', state.query)
  const query = params.toString()
  return query ? `?${query}` : ''
}
