import { describe, expect, it } from 'vitest'
import countriesGeojson from '../data/countries.geojson?raw'
import { createCountryLocator, createCountryLookup } from './countryLookup'

const geojson = JSON.parse(countriesGeojson)
const countryAt = createCountryLookup(geojson.features)

describe('countryAt', () => {
  it.each([
    ['Rome', 41.9, 12.5, 'IT'],
    ['Paris', 48.86, 2.35, 'FR'],
    ['Berlin', 52.52, 13.4, 'DE'],
    ['Stockholm', 59.33, 18.07, 'SE'],
    ['Valletta, Malta', 35.9, 14.51, 'MT'],
    ['Singapore', 1.35, 103.82, 'SG'],
  ])('finds the country for %s', (_, lat, lng, id) => {
    expect(countryAt(lat, lng)).toBe(id)
  })

  it('returns null in the ocean', () => {
    expect(countryAt(30, -40)).toBeNull()
  })
})

describe('contains real coastlines', () => {
  const locator = createCountryLocator(geojson.features)

  it('keeps a city inside its own country', () => {
    expect(locator.contains('IT', 41.9, 12.5)).toBe(true)
    expect(locator.contains('FR', 48.86, 2.35)).toBe(true)
    expect(locator.contains('DE', 52.52, 13.4)).toBe(true)
    expect(locator.contains('MT', 35.9, 14.51)).toBe(true)
    expect(locator.contains('SG', 1.35, 103.82)).toBe(true)
  })

  it('rejects a city that sits in a neighbour', () => {
    expect(locator.contains('DE', 48.86, 2.35)).toBe(false)
    expect(locator.contains('FR', 52.52, 13.4)).toBe(false)
  })
})

describe('contains', () => {
  const square = (id: string, minLng: number, minLat: number, maxLng: number, maxLat: number) => ({
    properties: { id },
    geometry: {
      type: 'MultiPolygon' as const,
      coordinates: [
        [
          [
            [minLng, minLat],
            [maxLng, minLat],
            [maxLng, maxLat],
            [minLng, maxLat],
            [minLng, minLat],
          ],
        ],
      ],
    },
  })
  const locator = createCountryLocator([square('AA', 0, 0, 10, 10), square('BB', 10, 0, 20, 10)])

  it('keeps a point on its own land or just offshore', () => {
    expect(locator.contains('AA', 5, 5)).toBe(true)
    expect(locator.contains('AA', -0.3, 5)).toBe(true)
  })

  it('rejects a point that has crossed into the neighbour, even within the coast margin', () => {
    expect(locator.contains('AA', 5, 10.2)).toBe(false)
    expect(locator.countryAt(5, 10.2)).toBe('BB')
  })

  it('rejects a point far from the country', () => {
    expect(locator.contains('AA', 5, -2)).toBe(false)
  })

  it('treats every shape that shares an id as the same country', () => {
    const split = createCountryLocator([
      square('AA', 0, 0, 2, 2),
      square('AA', 30, 30, 40, 40),
      square('BB', 30, 0, 40, 10),
    ])
    expect(split.contains('AA', 35, 35)).toBe(true)
    expect(split.contains('AA', 1, 1)).toBe(true)
    expect(split.contains('AA', 35, 5)).toBe(false)
  })
})
