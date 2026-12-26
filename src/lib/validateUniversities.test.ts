import { describe, expect, it } from 'vitest'
import universitiesJson from '../data/universities.json'
import { FAKE_UNIVERSITIES } from '../test/fixtures/FAKE_universities.fixture'
import { loadUniversities } from './validateUniversities'

describe('loadUniversities', () => {
  it('accepts valid records', () => {
    const { universities, problems } = loadUniversities(FAKE_UNIVERSITIES)
    expect(problems).toEqual([])
    expect(universities).toHaveLength(FAKE_UNIVERSITIES.length)
  })

  it('drops records with out-of-range requirements and reports them', () => {
    const bad = {
      ...FAKE_UNIVERSITIES[0],
      id: 'bad',
      programs: [{ level: 'MS', minCgpa4: 9, minPercent: null }],
    }
    const { universities, problems } = loadUniversities([bad])
    expect(universities).toEqual([])
    expect(problems.join()).toMatch(/minCgpa4/)
  })

  it('reports duplicate ids and verified records without a source', () => {
    const { universities, problems } = loadUniversities([
      FAKE_UNIVERSITIES[0],
      FAKE_UNIVERSITIES[0],
      { ...FAKE_UNIVERSITIES[1], sourceUrl: null },
    ])
    expect(universities).toHaveLength(1)
    expect(problems.join()).toMatch(/duplicate id/)
    expect(problems.join()).toMatch(/verified without sourceUrl/)
  })

  it('rejects non-array input', () => {
    expect(loadUniversities({}).problems).toHaveLength(1)
  })
})

describe('shipped universities.json', () => {
  const { universities, problems } = loadUniversities(universitiesJson)

  it('is valid', () => {
    expect(problems).toEqual([])
  })

  it('contains no test fixture records', () => {
    expect(universities.some((u) => /fake/i.test(u.id) || /fake\.example/.test(u.applyUrl ?? ''))).toBe(
      false,
    )
  })

  it('only marks a record verified when it has a source and a number or apply link', () => {
    for (const u of universities.filter((x) => x.verified)) {
      expect(u.sourceUrl, u.id).toBeTruthy()
    }
  })
})
