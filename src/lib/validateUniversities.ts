import type { Program, University } from './types'

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/

function isNumberOrNull(value: unknown): value is number | null {
  return value === null || (typeof value === 'number' && Number.isFinite(value))
}

function isHttpUrlOrNull(value: unknown): value is string | null {
  if (value === null) return true
  if (typeof value !== 'string') return false
  try {
    const { protocol } = new URL(value)
    return protocol === 'https:' || protocol === 'http:'
  } catch {
    return false
  }
}

function programProblems(program: unknown, where: string): string[] {
  const p = program as Partial<Program> | null
  if (!p || typeof p !== 'object') return [`${where}: not an object`]
  const problems: string[] = []
  if (p.level !== 'BS' && p.level !== 'MS') problems.push(`${where}: level must be BS or MS`)
  if (!isNumberOrNull(p.minCgpa4) || (p.minCgpa4 !== null && (p.minCgpa4 < 0 || p.minCgpa4 > 4)))
    problems.push(`${where}: minCgpa4 must be null or between 0 and 4`)
  if (
    !isNumberOrNull(p.minPercent) ||
    (p.minPercent !== null && (p.minPercent < 0 || p.minPercent > 100))
  )
    problems.push(`${where}: minPercent must be null or between 0 and 100`)
  return problems
}

export function universityProblems(raw: unknown, index: number): string[] {
  const u = raw as Partial<University> | null
  if (!u || typeof u !== 'object') return [`#${index}: not an object`]
  const where = `${u.id ?? `#${index}`}`
  const problems: string[] = []

  if (typeof u.id !== 'string' || !u.id) problems.push(`#${index}: missing id`)
  if (typeof u.name !== 'string' || !u.name) problems.push(`${where}: missing name`)
  if (typeof u.countryCode !== 'string' || !/^[A-Z]{2}$/.test(u.countryCode))
    problems.push(`${where}: countryCode must be two capital letters`)
  if (u.city !== undefined && typeof u.city !== 'string') problems.push(`${where}: bad city`)
  if (typeof u.lat !== 'number' || u.lat < -90 || u.lat > 90) problems.push(`${where}: bad lat`)
  if (typeof u.lng !== 'number' || u.lng < -180 || u.lng > 180) problems.push(`${where}: bad lng`)
  if (!Array.isArray(u.programs) || u.programs.length === 0)
    problems.push(`${where}: needs at least one program`)
  else u.programs.forEach((p, i) => problems.push(...programProblems(p, `${where}.programs[${i}]`)))
  if (!isHttpUrlOrNull(u.applyUrl)) problems.push(`${where}: applyUrl must be a URL or null`)
  if (!isHttpUrlOrNull(u.sourceUrl)) problems.push(`${where}: sourceUrl must be a URL or null`)
  if (typeof u.lastChecked !== 'string' || !ISO_DATE.test(u.lastChecked))
    problems.push(`${where}: lastChecked must be YYYY-MM-DD`)
  if (typeof u.verified !== 'boolean') problems.push(`${where}: verified must be true or false`)

  // A verified record must be backed by a source we can point to.
  if (u.verified === true && !u.sourceUrl) problems.push(`${where}: verified without sourceUrl`)
  return problems
}

export type LoadResult = { universities: University[]; problems: string[] }

/** Keeps valid records, reports problems for the rest, and flags duplicate ids. */
export function loadUniversities(raw: unknown): LoadResult {
  if (!Array.isArray(raw)) return { universities: [], problems: ['universities.json must be an array'] }
  const universities: University[] = []
  const problems: string[] = []
  const seen = new Set<string>()
  raw.forEach((item, index) => {
    const found = universityProblems(item, index)
    if (found.length > 0) {
      problems.push(...found)
      return
    }
    const university = item as University
    if (seen.has(university.id)) {
      problems.push(`${university.id}: duplicate id`)
      return
    }
    seen.add(university.id)
    universities.push(university)
  })
  return { universities, problems }
}
