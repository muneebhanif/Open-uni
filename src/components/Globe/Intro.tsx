import styles from './Intro.module.css'

type IntroProps = {
  total: number
  totalReady: boolean
  onEnter: () => void
}

/**
 * Greeting drawn over the spinning globe. A round mask cuts the type out of the
 * disc, so the words read as sitting behind the sphere.
 */
export function Intro({ total, totalReady, onEnter }: IntroProps) {
  const count = total.toLocaleString('en')
  const label = totalReady
    ? `Explore ${count} universities around the world`
    : 'Explore universities around the world'

  return (
    <section className={styles.intro} aria-label={label}>
      <div className={styles.behind}>
        <p className={styles.explore} aria-hidden="true">
          Explore
        </p>
      </div>
      <div className={styles.lower}>
        <p className={styles.sentence} aria-hidden="true">
          {totalReady ? <span className={styles.count}>{count}</span> : 'Universities'}{' '}
          {totalReady ? 'universities around the world' : 'around the world'}
        </p>
        <button className={styles.enter} type="button" onClick={onEnter} autoFocus>
          Click the globe to begin
        </button>
      </div>
    </section>
  )
}
