import { useState } from 'react'
import { countryById } from '../../lib/geo'
import type { CountryOption, Listing } from '../../lib/listings'
import { useFilters } from '../../store/useFilters'
import { UniversityCard } from '../UniversityCard/UniversityCard'
import styles from './ResultsPanel.module.css'

type ResultsPanelProps = {
  results: readonly Listing[]
  hasFilter: boolean
  loading: boolean
  /** Countries in the chosen continent, shown before any filter is set. */
  countries: CountryOption[]
}

const PAGE = 30

export function ResultsPanel({ results, hasFilter, loading, countries }: ResultsPanelProps) {
  const selectedCountry = useFilters((s) => s.selectedCountry)
  const city = useFilters((s) => s.city)
  const selectCountry = useFilters((s) => s.selectCountry)
  const [shown, setShown] = useState(PAGE)
  const country = selectedCountry ? countryById(selectedCountry) : undefined

  if (!hasFilter) {
    const byCount = [...countries].sort((a, b) => b.count - a.count || a.name.localeCompare(b.name))
    return (
      <div className={styles.panel}>
        <section className={styles.section} aria-labelledby="browse-title">
          <h2 id="browse-title" className={styles.sectionTitle}>
            Browse by country
          </h2>
          <p className={styles.muted}>
            {loading
              ? 'Loading universities…'
              : 'Choose a country to see its universities, or search by name above.'}
          </p>
          <ul className={styles.countries}>
            {byCount.map((c) => (
              <li key={c.id}>
                <button type="button" className={styles.country} onClick={() => selectCountry(c.id)}>
                  <span>{c.name}</span>
                  <span className={styles.count}>{c.count.toLocaleString('en')}</span>
                </button>
              </li>
            ))}
          </ul>
        </section>
      </div>
    )
  }

  const where = [city, country?.name].filter(Boolean).join(', ')
  const visible = results.slice(0, shown)

  return (
    <div className={styles.panel}>
      <p className={styles.summary} aria-live="polite">
        <strong>{results.length.toLocaleString('en')}</strong>{' '}
        {results.length === 1 ? 'university' : 'universities'}
        {where ? ` in ${where}` : ''}
        {loading ? ' so far (still loading)' : ''}
      </p>

      {results.length === 0 ? (
        <div className={styles.empty}>
          <p className={styles.emptyTitle}>No universities match.</p>
          <p className={styles.muted}>Try another country, city or name.</p>
        </div>
      ) : (
        <ul className={styles.list}>
          {visible.map((listing) => (
            <li key={listing.id}>
              <UniversityCard listing={listing} showCountry={!country} />
            </li>
          ))}
        </ul>
      )}

      {shown < results.length && (
        <button type="button" className={styles.more} onClick={() => setShown(shown + PAGE)}>
          Show {Math.min(PAGE, results.length - shown)} more
        </button>
      )}
    </div>
  )
}
