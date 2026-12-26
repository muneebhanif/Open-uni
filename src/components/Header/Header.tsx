import type { ReactNode } from 'react'
import { Logo } from './Logo'
import styles from './Header.module.css'

type HeaderProps = {
  stats?: ReactNode
}

export function Header({ stats }: HeaderProps) {
  return (
    <header className={styles.header}>
      <a className={styles.brand} href="/" aria-label="OpenUni home">
        <Logo />
        <span className={styles.wordmark}>OpenUni</span>
      </a>
      <p className={styles.tagline}>Explore universities by country and city</p>
      <div className={styles.right}>
        {stats && <p className={styles.stats}>{stats}</p>}
        <a className={styles.navLink} href="#about-data">
          About the data
        </a>
      </div>
    </header>
  )
}
