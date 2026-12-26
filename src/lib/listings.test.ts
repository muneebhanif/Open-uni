import { describe, expect, it } from 'vitest'
import type { DirectoryEntry } from './directory'
import {
  buildListings,
  centerOf,
  cityOptions,
  countByCountry,
  countryOptions,
  filterListings,
  hasActiveFilter,
} from './listings'
import { FAKE_UNIVERSITIES } from '../test/fixtures/FAKE_universities.fixture'

const entry = (
  id: string,
  name: string,
  countryCode: string,
  city: string,
  lat: number | null = 1,
  lng: number | null = 1,
): DirectoryEntry => ({ id, name, countryCode, city, lat, lng, website: '' })

const directory = [
  entry('a', 'Università di Milano', 'IT', 'Milan'),
  entry('b', 'Politecnico di Milano', 'IT', 'Milan'),
  entry('c', 'University of Pisa', 'IT', 'Pisa'),
  entry('d', 'Technische Universität München', 'DE', 'Munich'),
  entry('e', 'Unknown Place College', 'DE', '', null, null),
]
const listings = buildListings(FAKE_UNIVERSITIES, directory)

describe('buildListings', () => {
  it('puts curated records first, then sorts by name', () => {
    expect(listings.slice(0, FAKE_UNIVERSITIES.length).every((l) => l.curated)).toBe(true)
    const rest = listings.slice(FAKE_UNIVERSITIES.length).map((l) => l.name)
    expect(rest).toEqual([...rest].sort((a, b) => a.localeCompare(b)))
  })

  it('uses null for a missing city', () => {
    expect(listings.find((l) => l.id === 'e')?.city).toBeNull()
  })
})

describe('filterListings', () => {
  const base = { country: null, city: null, query: '' }

  it('returns everything with no filter', () => {
    expect(filterListings(listings, base)).toHaveLength(listings.length)
    expect(hasActiveFilter(base)).toBe(false)
  })

  it('filters by country, then city', () => {
    const italy = filterListings(listings, { ...base, country: 'IT' })
    expect(italy.map((l) => l.id).sort()).toEqual(['a', 'b', 'c'])
    const milan = filterListings(listings, { ...base, country: 'IT', city: 'Milan' })
    expect(milan.map((l) => l.id).sort()).toEqual(['a', 'b'])
  })

  it('searches names ignoring accents and case', () => {
    expect(filterListings(listings, { ...base, query: 'UNIVERSITA' }).map((l) => l.id)).toContain('a')
    expect(filterListings(listings, { ...base, query: 'munchen' }).map((l) => l.id)).toEqual(['d'])
  })

  it('ignores a one-letter query', () => {
    const f = { ...base, query: 'm' }
    expect(hasActiveFilter(f)).toBe(false)
    expect(filterListings(listings, f)).toHaveLength(listings.length)
  })

  it('combines search with country and a continent scope', () => {
    const f = { ...base, country: 'IT', query: 'milano' }
    expect(filterListings(listings, f).map((l) => l.id).sort()).toEqual(['a', 'b'])
    expect(filterListings(listings, { ...base, codes: new Set(['DE']) }).every((l) => l.countryCode === 'DE')).toBe(true)
  })

  it('returns nothing when no university matches', () => {
    expect(filterListings(listings, { ...base, country: 'IT', city: 'Pisa', query: 'zzz' })).toEqual([])
  })
})

describe('options', () => {
  it('lists countries with counts, A to Z', () => {
    const options = countryOptions(listings, new Set(['IT', 'DE']))
    expect(options.map((o) => [o.code, o.count])).toEqual([
      ['DE', 4], // two fake curated records plus two directory entries
      ['IT', 3],
    ])
  })

  it('lists only cities that exist in the chosen country', () => {
    expect(cityOptions(listings, 'IT')).toEqual([
      { name: 'Milan', count: 2 },
      { name: 'Pisa', count: 1 },
    ])
  })

  it('counts per country', () => {
    expect(countByCountry(listings).get('IT')).toBe(3)
  })
})

describe('centerOf', () => {
  it('averages coordinates and skips entries without a position', () => {
    const c = centerOf([
      listings.find((l) => l.id === 'a')!,
      listings.find((l) => l.id === 'e')!,
    ])
    expect(c).toEqual({ lat: 1, lng: 1 })
  })

  it('returns null when nothing has coordinates', () => {
    expect(centerOf([listings.find((l) => l.id === 'e')!])).toBeNull()
  })
})
