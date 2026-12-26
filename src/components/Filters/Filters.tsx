import { useId } from 'react'
import type { CityOption, CountryOption } from '../../lib/listings'
import { CONTINENTS, type ContinentFilter } from '../../lib/types'
import { useFilters } from '../../store/useFilters'
import styles from './Filters.module.css'

type FiltersProps = {
  countries: CountryOption[]
  cities: CityOption[]
  /** Country code of the selected country. */
  selectedCode: string | null
}

export function Filters({ countries, cities, selectedCode }: FiltersProps) {
  const continent = useFilters((s) => s.continent)
  const selectedCountry = useFilters((s) => s.selectedCountry)
  const city = useFilters((s) => s.city)
  const query = useFilters((s) => s.query)
  const { setContinent, selectCountry, setCity, setQuery, clearFilters } = useFilters.getState()

  const countryId = useId()
  const cityId = useId()
  const searchId = useId()
  const continents: ContinentFilter[] = ['All', ...CONTINENTS]
  const dirty = selectedCountry !== null || city !== null || query !== ''

  return (
    <div className={styles.filters}>
      <div className={styles.intro}>
        <h1 className={styles.title}>Explore universities</h1>
        <p className={styles.lead}>
          Browse universities by country and city, or search by name. The map opens on Europe.
          Pick a country on the globe or from the list.
        </p>
      </div>

      <div className={styles.selects}>
        <div className={styles.field}>
          <label className={styles.label} htmlFor={countryId}>
            Country
          </label>
          <select
            id={countryId}
            className={styles.select}
            value={selectedCountry ?? ''}
            onChange={(event) => selectCountry(event.target.value || null)}
          >
            <option value="">All countries</option>
            {countries.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name} ({c.count.toLocaleString('en')})
              </option>
            ))}
          </select>
        </div>

        <div className={styles.field}>
          <label className={styles.label} htmlFor={cityId}>
            City
          </label>
          <select
            id={cityId}
            className={styles.select}
            value={city ?? ''}
            disabled={!selectedCode}
            onChange={(event) => setCity(event.target.value || null)}
          >
            <option value="">{selectedCode ? 'All cities' : 'Pick a country first'}</option>
            {cities.map((c) => (
              <option key={c.name} value={c.name}>
                {c.name} ({c.count.toLocaleString('en')})
              </option>
            ))}
          </select>
        </div>
      </div>

      <div className={styles.field}>
        <label className={styles.label} htmlFor={searchId}>
          University name
        </label>
        <input
          id={searchId}
          className={styles.input}
          type="search"
          autoComplete="off"
          placeholder={selectedCode ? 'Search in this country' : 'Search all universities'}
          value={query}
          onChange={(event) => setQuery(event.target.value)}
        />
      </div>

      <div className={styles.field}>
        <span className={styles.label} id="continent-label">
          Continent
        </span>
        <div className={styles.chips} role="group" aria-labelledby="continent-label">
          {continents.map((name) => (
            <button
              key={name}
              type="button"
              className={styles.chip}
              aria-pressed={continent === name}
              onClick={() => setContinent(name)}
            >
              {name}
            </button>
          ))}
        </div>
      </div>

      {dirty && (
        <button type="button" className={styles.clear} onClick={clearFilters}>
          <svg width="12" height="12" viewBox="0 0 12 12" aria-hidden="true">
            <path d="M2.5 2.5l7 7M9.5 2.5l-7 7" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
          </svg>
          Clear filters
        </button>
      )}
    </div>
  )
}
