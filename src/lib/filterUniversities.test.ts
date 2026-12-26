import { describe, expect, it } from 'vitest'
import { FAKE_UNIVERSITIES } from '../test/fixtures/FAKE_universities.fixture'
import {
  filterUniversities,
  parseScore,
  summarizeByCountry,
  validateScore,
} from './filterUniversities'

const ids = (matches: { university: { id: string } }[]) => matches.map((m) => m.university.id)

function run(query: Parameters<typeof filterUniversities>[1]) {
  const outcome = filterUniversities(FAKE_UNIVERSITIES, query)
  if (!outcome.ok) throw new Error(`unexpected failure: ${outcome.reason}`)
  return outcome
}

describe('filterUniversities', () => {
  it('matches when the score equals the minimum exactly', () => {
    const { meets } = run({ level: 'MS', scale: 'cgpa', score: 2.5 })
    expect(ids(meets)).toEqual(['fake-exact'])
  })

  it('does not match when the score is just below the minimum', () => {
    const { meets } = run({ level: 'MS', scale: 'cgpa', score: 2.49 })
    expect(meets).toEqual([])
  })

  it('matches every university whose minimum is at or below the score', () => {
    const { meets } = run({ level: 'MS', scale: 'percent', score: 90 })
    expect(ids(meets)).toEqual(['fake-exact', 'fake-high', 'fake-percent-only'])
  })

  it('puts universities with no minimum on this scale in "check"', () => {
    const { meets, check } = run({ level: 'MS', scale: 'cgpa', score: 4 })
    expect(ids(meets)).toEqual(['fake-exact', 'fake-high'])
    expect(ids(check)).toEqual(['fake-percent-only', 'fake-unknown'])
  })

  it('never converts between scales', () => {
    // 3.0 CGPA must not be read as a percentage, and 70% must not become a CGPA.
    const cgpa = run({ level: 'MS', scale: 'cgpa', score: 3 })
    expect(ids(cgpa.meets)).not.toContain('fake-percent-only')
    expect(ids(cgpa.check)).toContain('fake-percent-only')
    const percent = run({ level: 'MS', scale: 'percent', score: 70 })
    expect(ids(percent.meets)).toEqual(['fake-exact', 'fake-percent-only'])
  })

  it('ignores universities that do not offer the chosen level', () => {
    const ms = run({ level: 'MS', scale: 'percent', score: 100 })
    expect(ids([...ms.meets, ...ms.check])).not.toContain('fake-bs-only')
    const bs = run({ level: 'BS', scale: 'percent', score: 70 })
    expect(ids(bs.meets)).toEqual(['fake-bs-only'])
  })

  it('treats a score of 0 as valid', () => {
    const { meets, check } = run({ level: 'MS', scale: 'cgpa', score: 0 })
    expect(meets).toEqual([])
    expect(check.length).toBe(2)
  })

  it('can be restricted to a set of countries', () => {
    const { meets } = run({
      level: 'MS',
      scale: 'percent',
      score: 100,
      countryCodes: new Set(['DE']),
    })
    expect(ids(meets)).toEqual(['fake-exact', 'fake-high'])
  })

  it.each([
    [null, 'empty'],
    [Number.NaN, 'not-a-number'],
    [Number.POSITIVE_INFINITY, 'not-a-number'],
    [-0.1, 'out-of-range'],
    [4.01, 'out-of-range'],
  ] as const)('rejects invalid CGPA score %s', (score, reason) => {
    const outcome = filterUniversities(FAKE_UNIVERSITIES, { level: 'MS', scale: 'cgpa', score })
    expect(outcome).toEqual({ ok: false, reason })
  })

  it('accepts 4 as a CGPA but rejects 4.5, and accepts 100 as a percentage', () => {
    expect(validateScore(4, 'cgpa').ok).toBe(true)
    expect(validateScore(4.5, 'cgpa').ok).toBe(false)
    expect(validateScore(100, 'percent').ok).toBe(true)
    expect(validateScore(100.5, 'percent').ok).toBe(false)
  })
})

describe('parseScore', () => {
  it('parses plain numbers and decimal commas', () => {
    expect(parseScore('3.2', 'cgpa')).toEqual({ ok: true, value: 3.2 })
    expect(parseScore(' 3,2 ', 'cgpa')).toEqual({ ok: true, value: 3.2 })
    expect(parseScore('.5', 'cgpa')).toEqual({ ok: true, value: 0.5 })
  })

  it('rejects empty, text and out-of-range input', () => {
    expect(parseScore('', 'cgpa')).toEqual({ ok: false, reason: 'empty' })
    expect(parseScore('abc', 'cgpa')).toEqual({ ok: false, reason: 'not-a-number' })
    expect(parseScore('1e2', 'percent')).toEqual({ ok: false, reason: 'not-a-number' })
    expect(parseScore('-1', 'percent')).toEqual({ ok: false, reason: 'not-a-number' })
    expect(parseScore('101', 'percent')).toEqual({ ok: false, reason: 'out-of-range' })
  })
})

describe('summarizeByCountry', () => {
  it('counts matches and checks per country', () => {
    const summary = summarizeByCountry(run({ level: 'MS', scale: 'cgpa', score: 3 }))
    expect(summary.get('DE')).toEqual({ meets: 1, check: 0 })
    expect(summary.get('FR')).toEqual({ meets: 0, check: 2 })
    expect(summary.has('MT')).toBe(false)
  })

  it('is empty for an invalid score', () => {
    const outcome = filterUniversities(FAKE_UNIVERSITIES, {
      level: 'MS',
      scale: 'cgpa',
      score: null,
    })
    expect(summarizeByCountry(outcome).size).toBe(0)
  })
})
