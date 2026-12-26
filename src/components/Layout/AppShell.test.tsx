import { cleanup, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { AppShell } from './AppShell'

function mockViewport(isDesktop: boolean) {
  vi.stubGlobal('matchMedia', (query: string) => ({
    matches: query.includes('min-width: 1024px') ? isDesktop : false,
    media: query,
    addEventListener: () => {},
    removeEventListener: () => {},
  }))
}

function renderShell() {
  return render(
    <AppShell
      filters={<p>filters</p>}
      results={<p>results</p>}
      resultsTitle="Results"
      globe={<p>globe</p>}
    />,
  )
}

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

describe('AppShell', () => {
  it('puts results in a sidebar on desktop', () => {
    mockViewport(true)
    renderShell()
    expect(screen.getByRole('complementary', { name: 'Search' })).toBeTruthy()
    expect(screen.getByText('results')).toBeTruthy()
    expect(screen.queryByRole('button', { name: /results/i })).toBeNull()
  })

  it('puts results in a bottom sheet on mobile', () => {
    mockViewport(false)
    renderShell()
    expect(screen.queryByRole('complementary')).toBeNull()
    const toggle = screen.getByRole('button', { name: /expand results/i })
    expect(toggle.getAttribute('aria-expanded')).toBe('false')
  })
})
