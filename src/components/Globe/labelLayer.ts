import { Vector3, type Camera } from 'three'

export type LabelKind = 'country' | 'city' | 'region'

export type LabelCandidate = {
  key: string
  kind: LabelKind
  text: string
  /** Higher is placed first when labels collide. */
  priority: number
  world: Vector3
}

type Placed = { x: number; y: number; w: number; h: number }

const FONT: Record<LabelKind, string> = {
  country: "600 13px 'Source Sans 3', sans-serif",
  city: "600 13px 'Source Sans 3', sans-serif",
  region: "italic 400 13px 'Source Sans 3', sans-serif",
}
const HEIGHT: Record<LabelKind, number> = { country: 18, city: 20, region: 18 }
const PAD = 6

/**
 * Map-style labels: placed greedily by priority so they never overlap. Country and region
 * names are DOM labels positioned with transforms only. City names take part in the same
 * collision layout but are drawn as text on the land surface by LandLabelLayer; their keys
 * are exposed in `placedCityKeys` after each update.
 */
export class LabelLayer {
  private readonly container: HTMLElement
  private readonly elements = new Map<string, HTMLDivElement>()
  private readonly widths = new Map<string, number>()
  private readonly visible = new Set<string>()
  private readonly measure = document.createElement('canvas').getContext('2d')
  private readonly projected = new Vector3()
  private readonly camDir = new Vector3()
  /** Keys of the city labels placed in the last update, in screen space. */
  readonly placedCityKeys: string[] = []

  constructor(container: HTMLElement) {
    this.container = container
    // Widths measured before the web font loads are slightly off; measure again once it has.
    document.fonts?.ready.then(() => this.widths.clear())
  }

  private width(candidate: LabelCandidate): number {
    const id = `${candidate.kind}|${candidate.text}`
    let w = this.widths.get(id)
    if (w === undefined) {
      const text = candidate.kind === 'country' ? candidate.text.toUpperCase() : candidate.text
      if (this.measure) {
        this.measure.font = FONT[candidate.kind]
        w = this.measure.measureText(text).width
        if (candidate.kind === 'country') w += text.length * 1.3 // letter spacing
      } else {
        w = text.length * 7.5
      }
      this.widths.set(id, w)
    }
    return w
  }

  private element(candidate: LabelCandidate): HTMLDivElement {
    let el = this.elements.get(candidate.key)
    if (!el) {
      el = document.createElement('div')
      el.className = 'globe-label'
      el.dataset.kind = candidate.kind
      el.textContent = candidate.text
      el.setAttribute('aria-hidden', 'true')
      this.container.appendChild(el)
      this.elements.set(candidate.key, el)
    }
    return el
  }

  update(
    candidates: readonly LabelCandidate[],
    camera: Camera,
    width: number,
    height: number,
    globeRadius: number,
    /** Screen area covered by panels; labels are not placed there. */
    insets = { top: 0, left: 0, right: 0, bottom: 0 },
    max = 110,
  ) {
    const camDist = camera.position.length()
    this.camDir.copy(camera.position).normalize()
    const horizon = globeRadius / camDist
    const sorted = [...candidates].sort((a, b) => b.priority - a.priority)
    const placed: Placed[] = []
    const shown = new Set<string>()
    this.placedCityKeys.length = 0

    for (const candidate of sorted) {
      if (placed.length >= max) break
      const p = candidate.world
      const facing = (p.x * this.camDir.x + p.y * this.camDir.y + p.z * this.camDir.z) / p.length()
      // Labels close to the edge of the globe are skipped; they would be squashed.
      if (facing < horizon + 0.06) continue
      this.projected.copy(p).project(camera)
      const x = ((this.projected.x + 1) / 2) * width
      const y = ((1 - this.projected.y) / 2) * height
      if (x < insets.left || y < insets.top || x > width - insets.right || y > height - insets.bottom)
        continue
      const w = this.width(candidate)
      const h = HEIGHT[candidate.kind]
      const box = { x: x - w / 2 - PAD / 2, y: y - h / 2, w: w + PAD, h }
      let collides = false
      for (const other of placed) {
        if (box.x < other.x + other.w && box.x + box.w > other.x && box.y < other.y + other.h && box.y + box.h > other.y) {
          collides = true
          break
        }
      }
      if (collides) continue
      placed.push(box)
      if (candidate.kind === 'city') {
        // Drawn on the land surface, not as a DOM element.
        this.placedCityKeys.push(candidate.key)
        continue
      }
      shown.add(candidate.key)
      const el = this.element(candidate)
      el.style.transform = `translate3d(${x}px, ${y}px, 0) translate(-50%, -50%)`
      if (!this.visible.has(candidate.key)) {
        el.dataset.visible = 'true'
        this.visible.add(candidate.key)
      }
    }

    for (const key of this.visible) {
      if (shown.has(key)) continue
      const el = this.elements.get(key)
      if (el) el.dataset.visible = 'false'
      this.visible.delete(key)
    }

    // Drop hidden elements now and then so the DOM stays small.
    if (this.elements.size > 600) {
      for (const [key, el] of this.elements) {
        if (this.visible.has(key)) continue
        el.remove()
        this.elements.delete(key)
      }
    }
  }

  clear() {
    for (const el of this.elements.values()) el.remove()
    this.elements.clear()
    this.visible.clear()
    this.placedCityKeys.length = 0
  }
}
