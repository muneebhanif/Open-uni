import { describe, expect, it } from 'vitest'
import { readUrlState, writeUrlState } from './urlState'

describe('url state', () => {
  it('round-trips filters', () => {
    const state = { continent: 'Europe', country: 'IT', city: 'Milan', query: 'poli' } as const
    expect(readUrlState(writeUrlState(state))).toEqual(state)
  })

  it('writes nothing for the defaults', () => {
    expect(writeUrlState({ continent: 'Europe', country: null, city: null, query: '' })).toBe('')
  })

  it('opens on Europe, and keeps All only when it is asked for', () => {
    expect(readUrlState('')).toEqual({ continent: 'Europe', country: null, city: null, query: '' })
    expect(writeUrlState({ continent: 'All', country: null, city: null, query: '' })).toBe('?continent=All')
    expect(readUrlState('?continent=All')).toEqual({
      continent: 'All',
      country: null,
      city: null,
      query: '',
    })
  })

  it('infers the continent from a shared country link', () => {
    expect(readUrlState('?country=US')).toEqual({
      continent: 'North America',
      country: 'US',
      city: null,
      query: '',
    })
  })

  it('ignores bad values and a city without a country', () => {
    expect(readUrlState('?continent=Mars&country=ITALY&city=Milan')).toEqual({
      continent: 'Europe',
      country: null,
      city: null,
      query: '',
    })
  })
})
