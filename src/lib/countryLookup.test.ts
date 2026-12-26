import { describe, expect, it } from 'vitest'
import countriesGeojson from '../data/countries.geojson?raw'
import { createCountryLookup } from './countryLookup'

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
