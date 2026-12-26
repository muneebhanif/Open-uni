import {
  BufferAttribute,
  BufferGeometry,
  Color,
  NormalBlending,
  Points,
  ShaderMaterial,
  Vector3,
  type PerspectiveCamera,
} from 'three'

/**
 * All university markers in one draw call. Markers keep a constant size on screen,
 * like map pins, and are picked by screen distance instead of ray casting, so hover
 * stays smooth with tens of thousands of markers.
 *
 * When results are shown close up, markers that would sit on top of each other are
 * nudged apart on screen (spiral slots around their real position), the way map apps
 * fan out crowded pins. Every university stays visible and clickable, and the layout
 * is deterministic so dots never jump around between frames.
 */

const vertexShader = /* glsl */ `
  attribute vec3 aColor;
  attribute float aAlpha;
  attribute float aScale;
  uniform float uSize;
  uniform float uPixelRatio;
  varying vec3 vColor;
  varying float vAlpha;
  void main() {
    vColor = aColor;
    vAlpha = aAlpha;
    vec4 mv = modelViewMatrix * vec4(position, 1.0);
    gl_Position = projectionMatrix * mv;
    gl_PointSize = aAlpha > 0.0 ? uSize * aScale * uPixelRatio : 0.0;
  }
`

const fragmentShader = /* glsl */ `
  uniform vec3 uRing;
  varying vec3 vColor;
  varying float vAlpha;
  void main() {
    vec2 c = gl_PointCoord - 0.5;
    float d = length(c);
    if (d > 0.5) discard;
    float edge = 1.0 - smoothstep(0.42, 0.5, d);
    vec3 color = mix(vColor, uRing, smoothstep(0.26, 0.34, d));
    gl_FragColor = vec4(color, edge * vAlpha);
  }
`

export type MarkerStyle = {
  color: string
  alpha: number
  scale?: number
}

/** Rings of six-sided packing around a dot; 1 + 6 + 12 + 18 + 24 = 61 slots. */
const RINGS = 4

/** A box in screen pixels, relative to the globe frame. */
export type ScreenBox = { x: number; y: number; w: number; h: number }

export class MarkerLayer {
  readonly object: Points
  private readonly geometry = new BufferGeometry()
  private readonly material: ShaderMaterial
  /** Real positions from the data. */
  private base: Vector3[] = []
  /** Rendered positions (real positions, or spread apart when decluttering). */
  private world: Vector3[] = []
  private positionArray = new Float32Array(0)
  private alphas = new Float32Array(0)
  private decluttered = false

  // Scratch space for declutter(), sized once per marker list.
  private screenX = new Float32Array(0)
  private screenY = new Float32Array(0)
  private gridNext = new Int32Array(0)
  private gridHead = new Int32Array(0)
  private readonly projected = new Vector3()
  private readonly cameraDir = new Vector3()

  constructor(ringColor = '#ffffff') {
    this.material = new ShaderMaterial({
      vertexShader,
      fragmentShader,
      transparent: true,
      depthWrite: false,
      blending: NormalBlending,
      uniforms: {
        uSize: { value: 6 },
        uPixelRatio: { value: 1 },
        uRing: { value: new Color(ringColor) },
      },
    })
    this.object = new Points(this.geometry, this.material)
    this.object.frustumCulled = false
    this.object.renderOrder = 10
  }

  /** Replaces all marker positions. Positions are world coordinates. */
  setPositions(positions: Vector3[]) {
    const n = positions.length
    this.base = positions
    this.world = positions.map((p) => p.clone())
    this.positionArray = new Float32Array(n * 3)
    positions.forEach((p, i) => {
      this.positionArray[i * 3] = p.x
      this.positionArray[i * 3 + 1] = p.y
      this.positionArray[i * 3 + 2] = p.z
    })
    this.alphas = new Float32Array(n).fill(1)
    this.geometry.setAttribute('position', new BufferAttribute(this.positionArray, 3))
    this.geometry.setAttribute('aColor', new BufferAttribute(new Float32Array(n * 3), 3))
    this.geometry.setAttribute('aAlpha', new BufferAttribute(this.alphas, 1))
    this.geometry.setAttribute('aScale', new BufferAttribute(new Float32Array(n).fill(1), 1))
    this.screenX = new Float32Array(n)
    this.screenY = new Float32Array(n)
    this.gridNext = new Int32Array(n)
    this.decluttered = false
  }

  /** Recolors every marker. Cheap enough to call on every filter change. */
  setStyles(styleOf: (index: number) => MarkerStyle) {
    const colors = this.geometry.getAttribute('aColor') as BufferAttribute | undefined
    const alphas = this.geometry.getAttribute('aAlpha') as BufferAttribute | undefined
    const scales = this.geometry.getAttribute('aScale') as BufferAttribute | undefined
    if (!colors || !alphas || !scales) return
    const color = new Color()
    let last = ''
    for (let i = 0; i < this.world.length; i++) {
      const style = styleOf(i)
      if (style.color !== last) {
        color.set(style.color)
        last = style.color
      }
      colors.setXYZ(i, color.r, color.g, color.b)
      alphas.setX(i, style.alpha)
      scales.setX(i, style.scale ?? 1)
    }
    colors.needsUpdate = true
    alphas.needsUpdate = true
    scales.needsUpdate = true
  }

  setSize(pixels: number) {
    this.material.uniforms.uSize.value = pixels
  }

  setPixelRatio(ratio: number) {
    this.material.uniforms.uPixelRatio.value = ratio
  }

  /**
   * Spreads visible markers that would overlap on screen, keeping every marker at least
   * `minDist` CSS pixels from its neighbours. Markers are moved in the camera plane so
   * they stay at the same depth; with `enabled` false all markers return to real positions.
   * `blockers` are screen boxes (city names on the land) that keep a free `blockPad` margin
   * around them, so dots orbit a city name instead of covering it.
   * Returns true when any rendered position changed.
   */
  declutter(
    camera: PerspectiveCamera,
    width: number,
    height: number,
    globeRadius: number,
    enabled: boolean,
    minDist: number,
    blockers: readonly ScreenBox[] = [],
    blockPad = 0,
  ): boolean {
    const n = this.world.length
    if (n === 0 || width <= 0 || height <= 0) return false

    if (!enabled) {
      if (!this.decluttered) return false
      this.decluttered = false
      for (let i = 0; i < n; i++) {
        const b = this.base[i]
        this.world[i].copy(b)
        this.positionArray[i * 3] = b.x
        this.positionArray[i * 3 + 1] = b.y
        this.positionArray[i * 3 + 2] = b.z
      }
      this.geometry.getAttribute('position').needsUpdate = true
      return true
    }

    camera.updateMatrixWorld()
    const cam = camera.position
    const camLen = cam.length() || 1
    this.cameraDir.copy(cam).divideScalar(camLen)
    const horizon = globeRadius / camLen
    const dir = this.cameraDir

    // Grid cells are minDist wide, with one cell of padding on the top and left.
    const cols = Math.floor(width / minDist) + 3
    const rows = Math.floor(height / minDist) + 3
    const cells = cols * rows
    if (this.gridHead.length !== cells) this.gridHead = new Int32Array(cells)
    const head = this.gridHead
    head.fill(-1)
    const next = this.gridNext
    const sx = this.screenX
    const sy = this.screenY
    // Positions are snapped to the viewport, so anything starting outside is left at its
    // real place; an off-screen pin is never dragged into view.
    const keepOffscreen = (i: number, o: number) => {
      const b = this.base[i]
      const w = this.world[i]
      if (w.x !== b.x || w.y !== b.y || w.z !== b.z) {
        w.copy(b)
        this.positionArray[o] = b.x
        this.positionArray[o + 1] = b.y
        this.positionArray[o + 2] = b.z
        return true
      }
      return false
    }
    const minSq = (minDist * 0.96) ** 2

    const occupied = (x: number, y: number): boolean => {
      for (let b = 0; b < blockers.length; b++) {
        const r = blockers[b]
        if (x > r.x - blockPad && x < r.x + r.w + blockPad && y > r.y - blockPad && y < r.y + r.h + blockPad)
          return true
      }
      const gx = Math.min(cols - 1, Math.max(0, Math.floor(x / minDist) + 1))
      const gy = Math.min(rows - 1, Math.max(0, Math.floor(y / minDist) + 1))
      for (let yy = Math.max(0, gy - 1); yy <= Math.min(rows - 1, gy + 1); yy++) {
        const row = yy * cols
        for (let xx = Math.max(0, gx - 1); xx <= Math.min(cols - 1, gx + 1); xx++) {
          let j = head[row + xx]
          while (j >= 0) {
            const dx = sx[j] - x
            const dy = sy[j] - y
            if (dx * dx + dy * dy < minSq) return true
            j = next[j]
          }
        }
      }
      return false
    }

    let dirty = false
    let anyPlaced = false

    for (let i = 0; i < n; i++) {
      const b = this.base[i]
      const w = this.world[i]
      const o = i * 3

      if (this.alphas[i] < 0.5) {
        if (w.x !== b.x || w.y !== b.y || w.z !== b.z) {
          w.copy(b)
          this.positionArray[o] = b.x
          this.positionArray[o + 1] = b.y
          this.positionArray[o + 2] = b.z
          dirty = true
        } else if (this.positionArray[o] !== b.x || this.positionArray[o + 1] !== b.y) {
          this.positionArray[o] = b.x
          this.positionArray[o + 1] = b.y
          this.positionArray[o + 2] = b.z
          dirty = true
        }
        continue
      }

      const len = b.length() || 1
      const facing = b.x * dir.x + b.y * dir.y + b.z * dir.z
      if (facing / len < horizon) {
        if (w.x !== b.x || w.y !== b.y || w.z !== b.z) {
          w.copy(b)
          this.positionArray[o] = b.x
          this.positionArray[o + 1] = b.y
          this.positionArray[o + 2] = b.z
          dirty = true
        }
        continue
      }

      this.projected.copy(b).project(camera)
      const px = ((this.projected.x + 1) / 2) * width
      const py = ((1 - this.projected.y) / 2) * height
      if (px < 0 || px > width || py < 0 || py > height) {
        if (keepOffscreen(i, o)) dirty = true
        continue
      }
      const ndcZ = this.projected.z

      let fx = px
      let fy = py
      if (occupied(px, py)) {
        let found = false
        search: for (let r = 1; r <= RINGS; r++) {
          const radius = r * minDist
          const steps = r * 6
          for (let k = 0; k < steps; k++) {
            const angle = -Math.PI / 2 + (k * 2 * Math.PI) / steps
            const tx = px + Math.cos(angle) * radius
            const ty = py + Math.sin(angle) * radius
            if (tx < 1 || tx > width - 1 || ty < 1 || ty > height - 1) continue
            if (!occupied(tx, ty)) {
              fx = tx
              fy = ty
              found = true
              break search
            }
          }
        }
        if (!found) {
          fx = px
          fy = py
        }
      }

      if (fx !== px || fy !== py) {
        this.projected.set((fx / width) * 2 - 1, 1 - (fy / height) * 2, ndcZ).unproject(camera)
        w.copy(this.projected)
      } else {
        w.copy(b)
      }
      if (this.positionArray[o] !== w.x || this.positionArray[o + 1] !== w.y || this.positionArray[o + 2] !== w.z) {
        this.positionArray[o] = w.x
        this.positionArray[o + 1] = w.y
        this.positionArray[o + 2] = w.z
        dirty = true
      }

      // Register this marker in the occupancy grid.
      const gx = Math.min(cols - 1, Math.max(0, Math.floor(fx / minDist) + 1))
      const gy = Math.min(rows - 1, Math.max(0, Math.floor(fy / minDist) + 1))
      sx[i] = fx
      sy[i] = fy
      next[i] = head[gy * cols + gx]
      head[gy * cols + gx] = i
      anyPlaced = true
    }

    this.decluttered = anyPlaced
    if (dirty) this.geometry.getAttribute('position').needsUpdate = true
    return dirty
  }

  /** Current rendered position of a marker, including any map-pin spread. */
  positionOf(index: number): Vector3 {
    return this.world[index]
  }

  /**
   * Moves an existing set of overlay markers (the highlight layer) to new world positions
   * without reallocating buffers. Does nothing when the count differs.
   */
  setWorldPositions(positions: readonly Vector3[]) {
    if (positions.length !== this.world.length) return
    for (let i = 0; i < positions.length; i++) {
      const p = positions[i]
      this.base[i].copy(p)
      this.world[i].copy(p)
      this.positionArray[i * 3] = p.x
      this.positionArray[i * 3 + 1] = p.y
      this.positionArray[i * 3 + 2] = p.z
    }
    this.geometry.getAttribute('position').needsUpdate = true
  }

  /**
   * Finds the visible, pickable marker nearest to a screen point, within `radius` pixels.
   * `width` and `height` are the canvas size in CSS pixels.
   */
  pick(
    camera: PerspectiveCamera,
    x: number,
    y: number,
    width: number,
    height: number,
    radius: number,
    globeRadius: number,
  ): number {
    const camPos = camera.position
    const camDist = camPos.length()
    this.cameraDir.copy(camPos).normalize()
    // A point on the sphere faces the camera when its direction is within this cosine.
    const horizon = globeRadius / camDist
    let best = -1
    let bestDist = radius * radius
    for (let i = 0; i < this.world.length; i++) {
      if (this.alphas[i] < 0.5) continue
      const p = this.world[i]
      if ((p.x * this.cameraDir.x + p.y * this.cameraDir.y + p.z * this.cameraDir.z) / p.length() < horizon)
        continue
      this.projected.copy(p).project(camera)
      const sx = ((this.projected.x + 1) / 2) * width
      const sy = ((1 - this.projected.y) / 2) * height
      const dx = sx - x
      const dy = sy - y
      const d = dx * dx + dy * dy
      if (d < bestDist) {
        bestDist = d
        best = i
      }
    }
    return best
  }

  /** TEMP DEBUG: on-screen markers that are currently pickable. */
  debugScreen(camera: PerspectiveCamera, width: number, height: number) {
    const out: { i: number; x: number; y: number }[] = []
    for (let i = 0; i < this.world.length; i++) {
      if (this.alphas[i] < 0.5) continue
      const p = this.world[i]
      this.projected.copy(p).project(camera)
      const x = ((this.projected.x + 1) / 2) * width
      const y = ((1 - this.projected.y) / 2) * height
      if (this.projected.z > 1 || x < 0 || x > width || y < 0 || y > height) continue
      if (this.screenOf(i, camera, width, height, 100) === null) continue
      out.push({ i, x: Math.round(x * 10) / 10, y: Math.round(y * 10) / 10 })
    }
    return out
  }

  /** Screen position of a marker, or null when it is behind the globe. */
  screenOf(
    index: number,
    camera: PerspectiveCamera,
    width: number,
    height: number,
    globeRadius: number,
  ): { x: number; y: number } | null {
    const p = this.world[index]
    if (!p) return null
    this.cameraDir.copy(camera.position).normalize()
    const horizon = globeRadius / camera.position.length()
    if (p.clone().normalize().dot(this.cameraDir) < horizon) return null
    this.projected.copy(p).project(camera)
    return {
      x: ((this.projected.x + 1) / 2) * width,
      y: ((1 - this.projected.y) / 2) * height,
    }
  }

  dispose() {
    this.geometry.dispose()
    this.material.dispose()
  }
}
