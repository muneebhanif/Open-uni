import styles from './About.module.css'

type AboutProps = {
  total: number
}

export function About({ total }: AboutProps) {
  return (
    <section id="about-data" className={styles.about} aria-labelledby="about-data-title">
      <h2 id="about-data-title" className={styles.title}>
        About the data
      </h2>
      <p>
        OpenUni lists {total.toLocaleString('en')} universities worldwide. Names, countries,
        websites and map positions come from{' '}
        <a href="https://www.wikidata.org/" target="_blank" rel="noopener noreferrer">
          Wikidata
        </a>{' '}
        (CC0) and the{' '}
        <a
          href="https://github.com/Hipo/university-domains-list"
          target="_blank"
          rel="noopener noreferrer"
        >
          Hipo university list
        </a>
        . Cities are matched automatically, so some are missing and a few may be off. Some entries
        have no map position.
      </p>
      <p>
        Entries with a marigold edge are hand-checked: their apply link was opened on the official
        site. Admission requirements are not included yet, so always confirm them on the
        university&rsquo;s own site.
      </p>
    </section>
  )
}
