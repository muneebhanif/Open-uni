import type { Level, Program, Scale, University } from './types'

export const SCALE_MAX: Record<Scale, number> = { cgpa: 4, percent: 100 }

export type ScoreParse =
  | { ok: true; value: number }
  | { ok: false; reason: 'empty' | 'not-a-number' | 'out-of-range' }

export function validateScore(score: number | null | undefined, scale: Scale): ScoreParse {
  if (score === null || score === undefined) return { ok: false, reason: 'empty' }
  if (!Number.isFinite(score)) return { ok: false, reason: 'not-a-number' }
  if (score < 0 || score > SCALE_MAX[scale]) return { ok: false, reason: 'out-of-range' }
  return { ok: true, value: score }
}

export function parseScore(text: string, scale: Scale): ScoreParse {
  const trimmed = text.trim().replace(',', '.')
  if (trimmed === '') return { ok: false, reason: 'empty' }
  if (!/^\d*\.?\d+$|^\d+\.$/.test(trimmed)) return { ok: false, reason: 'not-a-number' }
  return validateScore(Number(trimmed), scale)
}

export type Match = {
  university: University
  program: Program
  /** The minimum on the chosen scale, or null when none is recorded. */
  minimum: number | null
}

export type FilterQuery = {
  level: Level
  scale: Scale
  score: number | null
  /** Restrict to these country codes (for example, one continent). */
  countryCodes?: ReadonlySet<string>
}

export type FilterOutcome =
  | { ok: true; meets: Match[]; check: Match[] }
  | { ok: false; reason: 'empty' | 'not-a-number' | 'out-of-range' }

function minimumFor(program: Program, scale: Scale): number | null {
  return scale === 'cgpa' ? program.minCgpa4 : program.minPercent
}

/**
 * A university matches when it offers the level and the score is at or above
 * its minimum on the same scale. Scales are never converted. A university with
 * no minimum on the chosen scale goes in `check`.
 */
export function filterUniversities(
  universities: readonly University[],
  query: FilterQuery,
): FilterOutcome {
  const score = validateScore(query.score, query.scale)
  if (!score.ok) return score

  const meets: Match[] = []
  const check: Match[] = []

  for (const university of universities) {
    if (query.countryCodes && !query.countryCodes.has(university.countryCode)) continue
    const program = university.programs.find((p) => p.level === query.level)
    if (!program) continue
    const minimum = minimumFor(program, query.scale)
    if (minimum === null) check.push({ university, program, minimum })
    else if (score.value >= minimum) meets.push({ university, program, minimum })
  }

  const byName = (a: Match, b: Match) => a.university.name.localeCompare(b.university.name)
  return { ok: true, meets: meets.sort(byName), check: check.sort(byName) }
}

export type CountrySummary = { meets: number; check: number }

export function summarizeByCountry(outcome: FilterOutcome): Map<string, CountrySummary> {
  const summary = new Map<string, CountrySummary>()
  if (!outcome.ok) return summary
  const bump = (code: string, key: keyof CountrySummary) => {
    const entry = summary.get(code) ?? { meets: 0, check: 0 }
    entry[key] += 1
    summary.set(code, entry)
  }
  for (const m of outcome.meets) bump(m.university.countryCode, 'meets')
  for (const m of outcome.check) bump(m.university.countryCode, 'check')
  return summary
}
