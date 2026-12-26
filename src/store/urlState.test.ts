import { describe, expect, it } from 'vitest'
import { readUrlState, writeUrlState } from './urlState'

describe('url state', () => {
  it('round-trips filters', () => {
    const state = { continent: 'Europe', country: 'IT', city: 'Milan', query: 'poli' } as const
    expect(readUrlState(writeUrlState(state))).toEqual(state)
  })

  it('writes nothing for the defaults', () => {
    expect(writeUrlState({ continent: 'All', country: null, city: null, query: '' })).toBe('')
  })

  it('ignores bad values and a city without a country', () => {
    expect(readUrlState('?continent=Mars&country=ITALY&city=Milan')).toEqual({
      continent: 'All',
      country: null,
      city: null,
      query: '',
    })
  })
})
