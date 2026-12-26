import { describe, expect, it } from 'vitest'
import directoryJson from '../data/directory.json'
import universitiesJson from '../data/universities.json'
import { COUNTRIES } from './geo'
import { indexByCountry, normalizeForSearch, parseDirectory, safeWebsite } from './directory'

describe('parseDirectory', () => {
  it('turns rows into entries and keeps missing coordinates as null', () => {
    const entries = parseDirectory([
      ['a', 'Alpha University', 'IT', 45.1, 9.2, 'https://alpha.example/'],
      ['b', 'Beta College', 'IT', null, null, ''],
      ['broken'],
    ])
    expect(entries).toHaveLength(2)
    expect(entries[1]).toMatchObject({ lat: null, lng: null, website: '' })
    expect(indexByCountry(entries).get('IT')).toHaveLength(2)
  })

  it('returns nothing for non-array input', () => {
    expect(parseDirectory({})).toEqual([])
  })
})

describe('helpers', () => {
  it('searches without caring about accents or case', () => {
    expect(normalizeForSearch('Universität Zürich')).toBe('universitat zurich')
  })

  it('only allows http(s) website links', () => {
    expect(safeWebsite('https://example.edu/')).toBe('https://example.edu/')
    expect(safeWebsite('javascript:alert(1)')).toBeNull()
    expect(safeWebsite('')).toBeNull()
  })
})

describe('shipped directory.json', () => {
  const entries = parseDirectory(directoryJson)
  const codes = new Set(COUNTRIES.map((c) => c.code))

  it('is large and has unique ids', () => {
    expect(entries.length).toBeGreaterThan(10000)
    expect(new Set(entries.map((e) => e.id)).size).toBe(entries.length)
  })

  it('uses known country codes and sane coordinates', () => {
    for (const e of entries) {
      expect(codes.has(e.countryCode), e.id).toBe(true)
      if (e.lat !== null) expect(Math.abs(e.lat)).toBeLessThanOrEqual(90)
      if (e.lng !== null) expect(Math.abs(e.lng)).toBeLessThanOrEqual(180)
    }
  })

  it('carries no requirement data and does not repeat curated universities', () => {
    for (const row of directoryJson as unknown[][]) expect(row).toHaveLength(7)
    const curated = new Set(
      (universitiesJson as { countryCode: string; name: string }[]).map(
        (u) => `${u.countryCode}|${normalizeForSearch(u.name)}`,
      ),
    )
    const repeated = entries.filter((e) =>
      curated.has(`${e.countryCode}|${normalizeForSearch(e.name)}`),
    )
    expect(repeated).toEqual([])
  })
})
