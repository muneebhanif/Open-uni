import { memo } from 'react'
import { safeWebsite } from '../../lib/directory'
import { countryByCode } from '../../lib/geo'
import type { Listing } from '../../lib/listings'
import { useFilters } from '../../store/useFilters'
import styles from './UniversityCard.module.css'

type UniversityCardProps = {
  listing: Listing
  showCountry?: boolean
}

function hostOf(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./, '')
  } catch {
    return url
  }
}

export const UniversityCard = memo(function UniversityCard({ listing, showCountry }: UniversityCardProps) {
  const selected = useFilters((s) => s.selectedUniversity === listing.id)
  const { hoverUniversity, selectUniversity } = useFilters.getState()
  const country = countryByCode(listing.countryCode)
  const website = listing.website ? safeWebsite(listing.website) : null
  const applyUrl = listing.applyUrl ? safeWebsite(listing.applyUrl) : null
  const place = [listing.city, showCountry ? country?.name : undefined].filter(Boolean).join(', ')
  const onMap = listing.lat !== null && listing.lng !== null

  return (
    <article
      className={styles.card}
      data-selected={selected}
      aria-label={listing.name}
      onPointerEnter={onMap ? () => hoverUniversity(listing.id) : undefined}
      onPointerLeave={onMap ? () => hoverUniversity(null) : undefined}
    >
      <div className={styles.main}>
        {onMap ? (
          <button
            type="button"
            className={styles.nameButton}
            onClick={() => selectUniversity(selected ? null : listing.id)}
            onFocus={() => hoverUniversity(listing.id)}
            onBlur={() => hoverUniversity(null)}
            aria-pressed={selected}
          >
            <span className={styles.name}>{listing.name}</span>
            <span className="visually-hidden">, show on map</span>
          </button>
        ) : (
          <h3 className={styles.name}>{listing.name}</h3>
        )}
        <p className={styles.place}>
          <svg className={styles.pin} width="12" height="12" viewBox="0 0 16 16" aria-hidden="true">
            <path
              d="M8 1.5A4.6 4.6 0 0 0 3.4 6c0 3.3 4.6 8.5 4.6 8.5S12.6 9.3 12.6 6A4.6 4.6 0 0 0 8 1.5Zm0 6.3a1.8 1.8 0 1 1 0-3.6 1.8 1.8 0 0 1 0 3.6Z"
              fill="currentColor"
            />
          </svg>
          {place || 'City not listed'}
          {!onMap && <span className={styles.noMap}> · not on map</span>}
        </p>
      </div>

      {(website || applyUrl) && (
        <div className={styles.links}>
          {applyUrl && (
            <a className={styles.apply} href={applyUrl} target="_blank" rel="noopener noreferrer">
              Apply page
              <span className="visually-hidden"> for {listing.name} (opens in a new tab)</span>
            </a>
          )}
          {website && (
            <a className={styles.site} href={website} target="_blank" rel="noopener noreferrer">
              <svg width="12" height="12" viewBox="0 0 12 12" aria-hidden="true">
                <path
                  d="M4.5 2.5h-2v7h7v-2M7 2.5h2.5V5M9.5 2.5L5.5 6.5"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.3"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </svg>
              {hostOf(website)}
              <span className="visually-hidden"> (official website of {listing.name}, opens in a new tab)</span>
            </a>
          )}
        </div>
      )}
    </article>
  )
})
