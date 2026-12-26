/**
 * FAKE DATA FOR TESTS ONLY. None of these records describe real universities
 * or real requirements. This file is imported only by *.test.ts files and is
 * never part of the production bundle.
 */
import type { University } from '../../lib/types'

const base = {
  lat: 0,
  lng: 0,
  applyUrl: 'https://fake.example/apply',
  sourceUrl: 'https://fake.example/admissions',
  lastChecked: '2026-01-01',
  verified: true,
}

export const FAKE_UNIVERSITIES: University[] = [
  {
    ...base,
    id: 'fake-exact',
    name: 'FAKE Exact Minimum University',
    countryCode: 'DE',
    city: 'Faketown',
    programs: [{ level: 'MS', minCgpa4: 2.5, minPercent: 60 }],
  },
  {
    ...base,
    id: 'fake-high',
    name: 'FAKE High Bar University',
    countryCode: 'DE',
    city: 'Faketown',
    programs: [{ level: 'MS', minCgpa4: 3.7, minPercent: 85 }],
  },
  {
    ...base,
    id: 'fake-percent-only',
    name: 'FAKE Percent Only University',
    countryCode: 'FR',
    city: 'Fakeville',
    programs: [{ level: 'MS', minCgpa4: null, minPercent: 65 }],
  },
  {
    ...base,
    id: 'fake-unknown',
    name: 'FAKE Unknown Minimum University',
    countryCode: 'FR',
    city: 'Fakeville',
    verified: false,
    programs: [{ level: 'MS', minCgpa4: null, minPercent: null }],
  },
  {
    ...base,
    id: 'fake-bs-only',
    name: 'FAKE Bachelor Only University',
    countryCode: 'MT',
    city: 'Fakeletta',
    programs: [{ level: 'BS', minCgpa4: null, minPercent: 70 }],
  },
]
