import { CONTINENTS, type ContinentFilter } from '../lib/types'

export type UrlState = {
  continent: ContinentFilter
  /** ISO 3166-1 alpha-2 code, or null. */
  country: string | null
  city: string | null
  query: string
}

export const DEFAULT_STATE: UrlState = { continent: 'All', country: null, city: null, query: '' }

export function readUrlState(search: string): UrlState {
  const params = new URLSearchParams(search)
  const continent = params.get('continent') ?? ''
  const rawCountry = (params.get('country') ?? '').toUpperCase()
  const country = /^[A-Z]{2}$/.test(rawCountry) ? rawCountry : null
  const city = params.get('city')
  return {
    continent: (CONTINENTS as readonly string[]).includes(continent)
      ? (continent as ContinentFilter)
      : 'All',
    country,
    city: country && city ? city.slice(0, 80) : null,
    query: (params.get('q') ?? '').slice(0, 80),
  }
}

export function writeUrlState(state: UrlState): string {
  const params = new URLSearchParams()
  if (state.continent !== 'All') params.set('continent', state.continent)
  if (state.country) params.set('country', state.country)
  if (state.country && state.city) params.set('city', state.city)
  if (state.query) params.set('q', state.query)
  const query = params.toString()
  return query ? `?${query}` : ''
}
