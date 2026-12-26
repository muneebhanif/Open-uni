import styles from './Tooltip.module.css'

type TooltipProps = {
  name: string
  detail: string
  x: number
  y: number
  boundsWidth: number
}

export function Tooltip({ name, detail, x, y, boundsWidth }: TooltipProps) {
  const flip = x > boundsWidth - 200
  return (
    <div
      className={styles.tooltip}
      role="tooltip"
      style={{ left: x, top: y, transform: `translate(${flip ? 'calc(-100% - 12px)' : '12px'}, 12px)` }}
    >
      <p className={styles.name}>{name}</p>
      <p className={styles.count}>{detail}</p>
    </div>
  )
}
