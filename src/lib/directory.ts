import { useEffect, useState } from 'react'
import directoryUrl from '../data/directory.json?url'

/** A university from the public directory. No requirements are collected for these. */
export type DirectoryEntry = {
  id: string
  name: string
  countryCode: string
  lat: number | null
  lng: number | null
  website: string
  city: string
}

type Row = [id: string, name: string, cc: string, lat: number | null, lng: number | null, web: string, city?: string]

export function parseDirectory(rows: unknown): DirectoryEntry[] {
  if (!Array.isArray(rows)) return []
  const entries: DirectoryEntry[] = []
  for (const row of rows as Row[]) {
    if (!Array.isArray(row) || typeof row[0] !== 'string' || typeof row[1] !== 'string') continue
    entries.push({
      id: row[0],
      name: row[1],
      countryCode: row[2],
      lat: typeof row[3] === 'number' ? row[3] : null,
      lng: typeof row[4] === 'number' ? row[4] : null,
      website: typeof row[5] === 'string' ? row[5] : '',
      city: typeof row[6] === 'string' ? row[6] : '',
    })
  }
  return entries
}

export function indexByCountry(entries: readonly DirectoryEntry[]): Map<string, DirectoryEntry[]> {
  const map = new Map<string, DirectoryEntry[]>()
  for (const entry of entries) {
    const list = map.get(entry.countryCode)
    if (list) list.push(entry)
    else map.set(entry.countryCode, [entry])
  }
  return map
}

export function normalizeForSearch(text: string): string {
  return text
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
}

export function safeWebsite(url: string): string | null {
  try {
    const parsed = new URL(url)
    return parsed.protocol === 'https:' || parsed.protocol === 'http:' ? parsed.href : null
  } catch {
    return null
  }
}

export type DirectoryState = {
  status: 'loading' | 'ready' | 'error'
  entries: DirectoryEntry[]
}

const EMPTY: DirectoryState = { status: 'loading', entries: [] }

export function useDirectory(): DirectoryState {
  const [state, setState] = useState<DirectoryState>(EMPTY)

  useEffect(() => {
    const controller = new AbortController()
    fetch(directoryUrl, { signal: controller.signal })
      .then((response) => {
        if (!response.ok) throw new Error(String(response.status))
        return response.json()
      })
      .then((rows) => setState({ status: 'ready', entries: parseDirectory(rows) }))
      .catch((error) => {
        if (error.name !== 'AbortError') setState({ status: 'error', entries: [] })
      })
    return () => controller.abort()
  }, [])

  return state
}
