import { create } from 'zustand'
import { countryByCode, countryById } from '../lib/geo'
import type { ContinentFilter } from '../lib/types'
import { readUrlState, writeUrlState } from './urlState'

type FiltersState = {
  continent: ContinentFilter
  /** Country id (see CountryMeta) pinned by the dropdown, a click or a tap. */
  selectedCountry: string | null
  city: string | null
  query: string
  hoveredCountry: string | null
  /** University hovered in the list or on the globe. */
  hoveredUniversity: string | null
  /** University whose info card is open on the globe. */
  selectedUniversity: string | null
  sheetOpen: boolean

  setContinent: (continent: ContinentFilter) => void
  selectCountry: (id: string | null) => void
  setCity: (city: string | null) => void
  setQuery: (query: string) => void
  clearFilters: () => void
  hoverCountry: (id: string | null) => void
  hoverUniversity: (id: string | null) => void
  selectUniversity: (id: string | null) => void
  setSheetOpen: (open: boolean) => void
}

const initial = readUrlState(typeof window === 'undefined' ? '' : window.location.search)

export const useFilters = create<FiltersState>((set) => ({
  continent: initial.continent,
  selectedCountry: initial.country ? (countryByCode(initial.country)?.id ?? null) : null,
  city: initial.country && countryByCode(initial.country) ? initial.city : null,
  query: initial.query,
  hoveredCountry: null,
  hoveredUniversity: null,
  selectedUniversity: null,
  sheetOpen: false,

  setContinent: (continent) =>
    set({ continent, selectedCountry: null, city: null, selectedUniversity: null }),
  selectCountry: (selectedCountry) =>
    set((s) => ({
      selectedCountry,
      city: null,
      selectedUniversity: null,
      sheetOpen: selectedCountry ? true : s.sheetOpen,
    })),
  setCity: (city) => set({ city, selectedUniversity: null }),
  setQuery: (query) => set({ query }),
  clearFilters: () =>
    set({ selectedCountry: null, city: null, query: '', selectedUniversity: null }),
  hoverCountry: (hoveredCountry) => set({ hoveredCountry }),
  hoverUniversity: (hoveredUniversity) => set({ hoveredUniversity }),
  // On phones the sheet closes so the info card on the globe is visible.
  selectUniversity: (selectedUniversity) =>
    set((s) => ({ selectedUniversity, sheetOpen: selectedUniversity ? false : s.sheetOpen })),
  setSheetOpen: (sheetOpen) => set({ sheetOpen }),
}))

if (typeof window !== 'undefined') {
  useFilters.subscribe((state, previous) => {
    if (
      state.continent === previous.continent &&
      state.selectedCountry === previous.selectedCountry &&
      state.city === previous.city &&
      state.query === previous.query
    )
      return
    const next = writeUrlState({
      continent: state.continent,
      country: state.selectedCountry ? (countryById(state.selectedCountry)?.code ?? null) : null,
      city: state.city,
      query: state.query,
    })
    window.history.replaceState(null, '', `${window.location.pathname}${next}${window.location.hash}`)
  })
}
