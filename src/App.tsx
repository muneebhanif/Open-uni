import { useDeferredValue, useMemo, useState } from 'react'
import universitiesJson from './data/universities.json'
import { About } from './components/About/About'
import { Filters } from './components/Filters/Filters'
import { GlobeStage } from './components/GlobeStage/GlobeStage'
import { AppShell } from './components/Layout/AppShell'
import { ResultsPanel } from './components/ResultsPanel/ResultsPanel'
import { useDirectory } from './lib/directory'
import { countryById, countryCodesIn } from './lib/geo'
import { showIntroOnLoad } from './lib/intro'
import {
  buildListings,
  centerOf,
  cityOptions,
  countByCountry,
  countryOptions,
  filterListings,
  hasActiveFilter,
  markersForGlobe,
} from './lib/listings'
import { DESKTOP_QUERY, useMediaQuery } from './lib/useMediaQuery'
import { loadUniversities } from './lib/validateUniversities'
import { useFilters } from './store/useFilters'

const { universities, problems } = loadUniversities(universitiesJson)
if (problems.length > 0) console.warn('OpenUni data problems:', problems)

export default function App() {
  const continent = useFilters((s) => s.continent)
  const selectedCountry = useFilters((s) => s.selectedCountry)
  const selectedUniversity = useFilters((s) => s.selectedUniversity)
  const city = useFilters((s) => s.city)
  const query = useDeferredValue(useFilters((s) => s.query))
  const sheetOpen = useFilters((s) => s.sheetOpen)
  const { selectCountry, setSheetOpen } = useFilters.getState()
  const isDesktop = useMediaQuery(DESKTOP_QUERY)
  const [intro, setIntro] = useState(() => {
    const landing = useFilters.getState()
    return showIntroOnLoad({
      continent: landing.continent,
      country: landing.selectedCountry,
      city: landing.city,
      query: landing.query,
    })
  })

  const directory = useDirectory()
  const listings = useMemo(
    () => buildListings(universities, directory.entries),
    [directory.entries],
  )
  const scope = useMemo(() => countryCodesIn(continent), [continent])
  const selectedCode = selectedCountry ? (countryById(selectedCountry)?.code ?? null) : null

  const countries = useMemo(() => countryOptions(listings, scope), [listings, scope])
  const cities = useMemo(
    () => (selectedCode ? cityOptions(listings, selectedCode) : []),
    [listings, selectedCode],
  )
  const listedByCode = useMemo(() => countByCountry(listings), [listings])

  const filter = useMemo(
    () => ({ codes: scope, country: selectedCode, city, query }),
    [scope, selectedCode, city, query],
  )
  const hasFilter = hasActiveFilter(filter)
  const results = useMemo(
    () => (hasFilter ? filterListings(listings, filter) : []),
    [listings, filter, hasFilter],
  )
  const resultCodes = useMemo(() => new Set(results.map((l) => l.countryCode)), [results])
  const resultIds = useMemo(
    () => (hasFilter ? new Set(results.map((l) => l.id)) : null),
    [hasFilter, results],
  )
  // One dot per country until a country is open, then every university in that country.
  // The array keeps its identity when the chosen university is already in that set.
  const markerSource = useMemo(
    () => markersForGlobe(listings, { codes: scope, country: selectedCode, city, query }),
    [listings, scope, selectedCode, city, query],
  )
  const globeMarkers = useMemo(() => {
    if (!selectedUniversity || markerSource.some((dot) => dot.id === selectedUniversity)) return markerSource
    return markersForGlobe(listings, { codes: scope, country: selectedCode, city, query }, selectedUniversity)
  }, [markerSource, selectedUniversity, listings, scope, selectedCode, city, query])

  // Centre the globe in the area beside the sidebar (desktop) or between the bars (mobile).
  const viewOffset = useMemo(() => {
    if (intro) return { x: 0, y: 0 }
    return isDesktop ? { x: (392 + 32) / 2, y: 30 } : { x: 0, y: 40 }
  }, [intro, isDesktop])
  const insets = useMemo(
    () =>
      isDesktop
        ? { top: 96, left: 16 + 392 + 24, right: 16, bottom: 16 }
        : { top: 230, left: 8, right: 8, bottom: 96 },
    [isDesktop],
  )

  const focus = useMemo(() => {
    if (!city) return null
    const center = centerOf(results)
    return center ? { ...center, altitude: 0.16 } : null
  }, [city, results])

  const signature = `${continent}|${selectedCountry}|${city}|${query}`

  return (
    <AppShell
      intro={intro}
      sheetOpen={sheetOpen}
      onSheetOpenChange={setSheetOpen}
      resultsTitle={
        hasFilter
          ? `${results.length.toLocaleString('en')} ${results.length === 1 ? 'university' : 'universities'}`
          : 'Browse universities'
      }
      stats={
        <>
          <strong>{listings.length.toLocaleString('en')}</strong> universities ·{' '}
          <strong>{listedByCode.size}</strong> countries
        </>
      }
      filters={<Filters countries={countries} cities={cities} selectedCode={selectedCode} />}
      results={
        <>
          <ResultsPanel
            key={signature}
            results={results}
            hasFilter={hasFilter}
            loading={directory.status === 'loading'}
            countries={countries}
          />
          <About total={listings.length} />
        </>
      }
      globe={
        <GlobeStage
          continent={continent}
          markers={globeMarkers}
          resultIds={resultIds}
          resultCodes={resultCodes}
          scopeCodes={scope}
          listedByCode={listedByCode}
          selectedCountry={selectedCountry}
          selectedCity={city}
          focus={focus}
          viewOffset={viewOffset}
          insets={insets}
          onSelectCountry={selectCountry}
          intro={intro}
          onLeaveIntro={() => setIntro(false)}
          universityTotal={listings.length}
          totalReady={directory.status !== 'loading'}
        />
      }
    />
  )
}
