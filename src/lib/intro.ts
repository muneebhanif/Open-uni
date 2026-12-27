import type { ContinentFilter } from './types'

/**
 * The greeting plays only for a plain visit. A shared link that already names a
 * continent, country, city, or search opens that view directly.
 */
export function showIntroOnLoad(state: {
  continent: ContinentFilter
  country: string | null
  city: string | null
  query: string
}): boolean {
  return state.continent === 'Europe' && !state.country && !state.city && state.query.trim() === ''
}
