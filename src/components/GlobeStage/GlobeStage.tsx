import { Component, lazy, Suspense, type ComponentProps, type ReactNode } from 'react'
import { isWebGLAvailable } from '../Globe/webgl'
import styles from './GlobeStage.module.css'

const Globe = lazy(() => import('../Globe/Globe'))

type GlobeStageProps = ComponentProps<typeof Globe>

function Fallback({ children }: { children: ReactNode }) {
  return (
    <div className={styles.fallback} role="status">
      <p className={styles.fallbackTitle}>{children}</p>
      <p>You can still browse every result in the list.</p>
    </div>
  )
}

class GlobeBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false }
  static getDerivedStateFromError() {
    return { failed: true }
  }
  render() {
    if (this.state.failed) return <Fallback>The globe could not be started.</Fallback>
    return this.props.children
  }
}

const webgl = typeof document === 'undefined' ? true : isWebGLAvailable()

export function GlobeStage(props: GlobeStageProps) {
  if (!webgl) return <Fallback>3D graphics are not available in this browser.</Fallback>
  return (
    <GlobeBoundary>
      <Suspense
        fallback={
          <div className={styles.skeleton}>
            <div className={styles.orb} />
            <p className="visually-hidden">Loading globe</p>
          </div>
        }
      >
        <Globe {...props} />
      </Suspense>
    </GlobeBoundary>
  )
}
