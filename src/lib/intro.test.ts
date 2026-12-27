import { describe, expect, it } from 'vitest'
import { showIntroOnLoad } from './intro'

describe('showIntroOnLoad', () => {
  it('greets a visit that has no place or search', () => {
    expect(
      showIntroOnLoad({ continent: 'Europe', country: null, city: null, query: '' }),
    ).toBe(true)
  })

  it('skips the greeting when a link already chose a view', () => {
    expect(showIntroOnLoad({ continent: 'Asia', country: null, city: null, query: '' })).toBe(false)
    expect(showIntroOnLoad({ continent: 'All', country: null, city: null, query: '' })).toBe(false)
    expect(showIntroOnLoad({ continent: 'Europe', country: 'IT', city: null, query: '' })).toBe(false)
    expect(showIntroOnLoad({ continent: 'Europe', country: 'IT', city: 'Milan', query: '' })).toBe(false)
    expect(showIntroOnLoad({ continent: 'Europe', country: null, city: null, query: 'oxford' })).toBe(false)
  })
})
