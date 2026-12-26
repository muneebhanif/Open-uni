import { describe, expect, it } from 'vitest'
import { countryByCode, countryById } from './geo'

describe('country lookup tables', () => {
  it('keeps the main landmass when several shapes share an ISO code', () => {
    expect(countryByCode('AU')?.name).toBe('Australia')
    expect(countryById('AU')?.name).toBe('Australia')
    expect(countryByCode('AU')?.continent).toBe('Oceania')
  })
})