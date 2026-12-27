import { useState, type ReactNode } from 'react'
import { DESKTOP_QUERY, useMediaQuery } from '../../lib/useMediaQuery'
import { Header } from '../Header/Header'
import { BottomSheet } from './BottomSheet'
import styles from './AppShell.module.css'

type AppShellProps = {
  filters: ReactNode
  results: ReactNode
  resultsTitle: string
  globe: ReactNode
  stats?: ReactNode
  sheetOpen?: boolean
  onSheetOpenChange?: (open: boolean) => void
  /** Hides the panels during the opening greeting. */
  intro?: boolean
}

/**
 * The globe fills the whole window. Header, sidebar (desktop) or filter bar and
 * bottom sheet (mobile) float above it as glass panels.
 */
export function AppShell({
  filters,
  results,
  resultsTitle,
  globe,
  stats,
  sheetOpen,
  onSheetOpenChange,
  intro = false,
}: AppShellProps) {
  const isDesktop = useMediaQuery(DESKTOP_QUERY)
  const [localOpen, setLocalOpen] = useState(false)
  const open = sheetOpen ?? localOpen
  const setOpen = onSheetOpenChange ?? setLocalOpen

  return (
    <div className={styles.app}>
      <section className={styles.stage} aria-label="Globe">
        {globe}
      </section>

      <a className={styles.skipLink} href="#results">
        Skip to results
      </a>

      <div className={styles.overlay} data-hidden={intro ? 'true' : 'false'} inert={intro ? true : undefined}>
        <Header stats={stats} />

        {isDesktop ? (
          <main className={styles.desktop}>
            <aside className={styles.sidebar} aria-label="Search">
              <div className={styles.sidebarScroll}>
                <section className={styles.filters} aria-label="Filters">
                  {filters}
                </section>
                <section id="results" className={styles.results} aria-label={resultsTitle}>
                  {results}
                </section>
              </div>
            </aside>
          </main>
        ) : (
          <main className={styles.mobile}>
            <section className={styles.filtersBar} aria-label="Filters">
              {filters}
            </section>
            <BottomSheet
              id="results"
              title={resultsTitle}
              expanded={open}
              onExpandedChange={setOpen}
            >
              {results}
            </BottomSheet>
          </main>
        )}
      </div>
    </div>
  )
}
