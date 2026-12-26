import { useRef, useState, type PointerEvent, type ReactNode } from 'react'
import styles from './BottomSheet.module.css'

type BottomSheetProps = {
  id: string
  title: string
  expanded: boolean
  onExpandedChange: (expanded: boolean) => void
  children: ReactNode
}

const DRAG_THRESHOLD_PX = 40

export function BottomSheet({
  id,
  title,
  expanded,
  onExpandedChange: setExpanded,
  children,
}: BottomSheetProps) {
  const [dragOffset, setDragOffset] = useState<number | null>(null)
  const dragStart = useRef<number | null>(null)
  const moved = useRef(false)
  const contentId = `${id}-content`

  function onPointerDown(event: PointerEvent<HTMLButtonElement>) {
    dragStart.current = event.clientY
    moved.current = false
    event.currentTarget.setPointerCapture(event.pointerId)
  }

  function onPointerMove(event: PointerEvent<HTMLButtonElement>) {
    if (dragStart.current === null) return
    const delta = event.clientY - dragStart.current
    if (Math.abs(delta) > 4) moved.current = true
    // Only allow dragging in the direction that changes state.
    setDragOffset(expanded ? Math.max(0, delta) : Math.min(0, delta))
  }

  function onPointerUp(event: PointerEvent<HTMLButtonElement>) {
    if (dragStart.current === null) return
    const delta = event.clientY - dragStart.current
    dragStart.current = null
    setDragOffset(null)
    if (!moved.current) return
    if (expanded && delta > DRAG_THRESHOLD_PX) setExpanded(false)
    if (!expanded && delta < -DRAG_THRESHOLD_PX) setExpanded(true)
  }

  function onClick() {
    // Pointer drags are handled above; a click without movement toggles.
    if (moved.current) {
      moved.current = false
      return
    }
    setExpanded(!expanded)
  }

  return (
    <section
      id={id}
      className={styles.sheet}
      data-expanded={expanded}
      data-dragging={dragOffset !== null}
      style={dragOffset !== null ? { translate: `0 ${dragOffset}px` } : undefined}
      aria-label={title}
    >
      <button
        type="button"
        className={styles.handleArea}
        aria-expanded={expanded}
        aria-controls={contentId}
        onClick={onClick}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={onPointerUp}
      >
        <span className={styles.grip} aria-hidden="true" />
        <span className={styles.title}>{title}</span>
        <span className="visually-hidden">
          {expanded ? 'Collapse results' : 'Expand results'}
        </span>
      </button>
      <div id={contentId} className={styles.content} inert={!expanded}>
        {children}
      </div>
    </section>
  )
}
