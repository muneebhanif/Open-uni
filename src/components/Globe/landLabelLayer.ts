import {
  BufferAttribute,
  BufferGeometry,
  CanvasTexture,
  DoubleSide,
  DynamicDrawUsage,
  Group,
  LinearFilter,
  LinearMipmapLinearFilter,
  Mesh,
  MeshBasicMaterial,
  SRGBColorSpace,
  Vector3,
  type PerspectiveCamera,
} from 'three'

/**
 * City names painted flat onto the land. Each name is a small textured quad lying on the
 * globe surface at the city's location: it tilts and turns with the sphere like text printed
 * on a map, never as a floating card. Names are packed lazily into shared atlas pages, so
 * drawing costs one call per page (usually one) and no DOM elements at all.
 *
 * The layer also remembers where each placed name landed on screen, so a click on a city
 * name can select that city.
 */

/** Just above the selected country's land cap, under the university marker dots. */
const LABEL_ALTITUDE = 0.0092
const FONT_PX = 40
const ROW_H = 60
const PAD_X = 8
/** City name font size on screen, in CSS pixels. */
const CSS_FONT_PX = 13
const PAGE_W = 1024
const PAGE_H = 1024
/** Atlas pages are recycled after this many; each is 4 MB of GPU memory. */
const MAX_PAGES = 6
const QUADS_PER_PAGE = 80
/** Extra pixels around a drawn name that still count as clicking the city. */
const HIT_PAD = 3

const FONT = `600 ${FONT_PX}px 'Source Sans 3', ui-sans-serif, system-ui, sans-serif`

/** Text colours for a city name resting on the map, under the pointer, or selected. */
type LabelStyle = 'normal' | 'hover' | 'selected'
const STYLE: Record<LabelStyle, { fill: string; halo: string; haloWidth: number }> = {
  normal: { fill: 'rgba(20, 35, 59, 0.9)', halo: 'rgba(255, 255, 255, 0.9)', haloWidth: 5 },
  hover: { fill: 'rgba(20, 35, 59, 1)', halo: 'rgba(242, 212, 138, 0.98)', haloWidth: 9 },
  selected: { fill: 'rgba(150, 88, 0, 1)', halo: 'rgba(255, 255, 255, 0.97)', haloWidth: 6 },
}

type Coords = { x: number; y: number; z: number }

export type GlobeCoords = {
  getCoords(lat: number, lng: number, altitude: number): Coords
}

export type LandCity = {
  key: string
  name: string
  lat: number
  lng: number
}

type Basis = { center: Vector3; east: Vector3; north: Vector3 }

type AtlasEntry = {
  page: number
  u0: number
  u1: number
  vTop: number
  vBottom: number
  /** Cell width divided by cell height. */
  aspect: number
}

type Page = {
  ctx: CanvasRenderingContext2D
  texture: CanvasTexture
  geometry: BufferGeometry
  positions: Float32Array
  uvs: Float32Array
  mesh: Mesh
  x: number
  y: number
  count: number
}

/** Screen-space box of a placed city name, in CSS pixels relative to the globe frame. */
type PlacedBox = { key: string; x: number; y: number; w: number; h: number }

export class LandLabelLayer {
  readonly object = new Group()
  private readonly pages: Page[] = []
  private readonly entries = new Map<string, AtlasEntry>()
  private readonly bases = new Map<string, Basis>()
  private readonly placed: PlacedBox[] = []
  private readonly corner = new Vector3()

  private addPage(): Page {
    const canvas = document.createElement('canvas')
    canvas.width = PAGE_W
    canvas.height = PAGE_H
    const ctx = canvas.getContext('2d')!
    ctx.font = FONT
    ctx.textBaseline = 'middle'
    ctx.textAlign = 'left'
    ctx.lineJoin = 'round'
    ctx.miterLimit = 2

    const texture = new CanvasTexture(canvas)
    texture.colorSpace = SRGBColorSpace
    texture.minFilter = LinearMipmapLinearFilter
    texture.magFilter = LinearFilter
    texture.anisotropy = 4

    const n = QUADS_PER_PAGE * 4
    const positions = new Float32Array(n * 3)
    const uvs = new Float32Array(n * 2)
    const index = new Uint16Array(QUADS_PER_PAGE * 6)
    for (let q = 0; q < QUADS_PER_PAGE; q++) {
      const v = q * 4
      const i = q * 6
      index[i] = v
      index[i + 1] = v + 1
      index[i + 2] = v + 2
      index[i + 3] = v
      index[i + 4] = v + 2
      index[i + 5] = v + 3
    }
    const positionAttr = new BufferAttribute(positions, 3)
    positionAttr.setUsage(DynamicDrawUsage)
    const uvAttr = new BufferAttribute(uvs, 2)
    uvAttr.setUsage(DynamicDrawUsage)
    const geometry = new BufferGeometry()
    geometry.setAttribute('position', positionAttr)
    geometry.setAttribute('uv', uvAttr)
    geometry.setIndex(new BufferAttribute(index, 1))
    geometry.setDrawRange(0, 0)

    const material = new MeshBasicMaterial({
      map: texture,
      transparent: true,
      depthWrite: false,
      side: DoubleSide,
      toneMapped: false,
    })
    const mesh = new Mesh(geometry, material)
    mesh.renderOrder = 6
    mesh.frustumCulled = false
    mesh.visible = false
    this.object.add(mesh)

    const page: Page = { ctx, texture, geometry, positions, uvs, mesh, x: 0, y: 0, count: 0 }
    this.pages.push(page)
    return page
  }

  /** Draws a city name (in one of its highlight styles) into an atlas page on demand. */
  private lookup(name: string, style: LabelStyle): AtlasEntry | null {
    const id = `${style}|${name}`
    const hit = this.entries.get(id)
    if (hit) return hit
    if (this.pages.length === 0) this.addPage()
    let page = this.pages[this.pages.length - 1]
    page.ctx.font = FONT
    let cellW = Math.min(PAGE_W, Math.ceil(page.ctx.measureText(name).width) + PAD_X * 2)

    if (page.x + cellW > PAGE_W) {
      page.x = 0
      page.y += ROW_H
    }
    if (page.y + ROW_H > PAGE_H) {
      if (this.pages.length >= MAX_PAGES) this.reset()
      page = this.addPage()
      page.ctx.font = FONT
      cellW = Math.min(PAGE_W, Math.ceil(page.ctx.measureText(name).width) + PAD_X * 2)
    }

    const x = page.x
    const y = page.y
    page.x += cellW

    const { ctx } = page
    const paint = STYLE[style]
    ctx.font = FONT
    ctx.strokeStyle = paint.halo
    ctx.lineWidth = paint.haloWidth
    ctx.strokeText(name, x + PAD_X, y + ROW_H / 2)
    ctx.fillStyle = paint.fill
    ctx.fillText(name, x + PAD_X, y + ROW_H / 2)
    page.texture.needsUpdate = true

    const entry: AtlasEntry = {
      page: this.pages.length - 1,
      u0: x / PAGE_W,
      u1: (x + cellW) / PAGE_W,
      vTop: 1 - y / PAGE_H,
      vBottom: 1 - (y + ROW_H) / PAGE_H,
      aspect: cellW / ROW_H,
    }
    this.entries.set(id, entry)
    return entry
  }

  private basis(city: LandCity, globe: GlobeCoords): Basis {
    let b = this.bases.get(city.key)
    if (b) return b
    const c = globe.getCoords(city.lat, city.lng, LABEL_ALTITUDE)
    const center = new Vector3(c.x, c.y, c.z)
    // Local east and north on the sphere, found by nudging the position half a degree.
    const e = globe.getCoords(city.lat, city.lng + 0.25, LABEL_ALTITUDE)
    const east = new Vector3(e.x - c.x, e.y - c.y, e.z - c.z)
    if (east.lengthSq() < 1e-12) east.set(1, 0, 0)
    else east.normalize()
    const n = globe.getCoords(Math.min(89, city.lat + 0.25), city.lng, LABEL_ALTITUDE)
    const north = new Vector3(n.x - c.x, n.y - c.y, n.z - c.z)
    if (north.lengthSq() < 1e-12) north.set(0, 1, 0)
    else north.normalize()
    b = { center, east, north }
    this.bases.set(city.key, b)
    return b
  }

  private projectPoint(x: number, y: number, z: number, camera: PerspectiveCamera) {
    this.corner.set(x, y, z).project(camera)
    return {
      x: (this.corner.x + 1) * 0.5 * this.width,
      y: (1 - this.corner.y) * 0.5 * this.height,
    }
  }

  private width = 0
  private height = 0

  /**
   * Rebuilds the visible labels as quads on the globe. `placedKeys` is the screen-space
   * collision result from LabelLayer, so city names never overlap other map labels.
   */
  update(
    camera: PerspectiveCamera,
    width: number,
    height: number,
    globe: GlobeCoords,
    placedKeys: readonly string[],
    cities: ReadonlyMap<string, LandCity>,
    hoverKey: string | null = null,
    selectedKey: string | null = null,
  ) {
    for (const page of this.pages) page.count = 0
    this.placed.length = 0
    this.width = width
    this.height = height

    if (placedKeys.length > 0 && height > 0 && width > 0) {
      const tanHalfFov = Math.tan(((camera.fov || 50) * Math.PI) / 360)
      const cam = camera.position
      const camLen = cam.length() || 1
      const fx = -cam.x / camLen
      const fy = -cam.y / camLen
      const fz = -cam.z / camLen
      const perPx = (2 * tanHalfFov) / height

      for (const key of placedKeys) {
        const city = cities.get(key)
        if (!city) continue
        const style: LabelStyle = key === selectedKey ? 'selected' : key === hoverKey ? 'hover' : 'normal'
        const entry = this.lookup(city.name, style)
        if (!entry) continue
        const page = this.pages[entry.page]
        if (!page || page.count >= QUADS_PER_PAGE) continue

        const b = this.basis(city, globe)
        const depth =
          (b.center.x - cam.x) * fx + (b.center.y - cam.y) * fy + (b.center.z - cam.z) * fz
        if (depth <= 0) continue

        // Constant size on screen: convert CSS pixels to world units at this depth.
        const cellH = CSS_FONT_PX * (ROW_H / FONT_PX) * perPx * depth
        const halfW = (cellH * entry.aspect) / 2
        const halfH = cellH / 2
        const cx = b.center.x
        const cy = b.center.y
        const cz = b.center.z
        const ex = b.east.x * halfW
        const ey = b.east.y * halfW
        const ez = b.east.z * halfW
        const nx = b.north.x * halfH
        const ny = b.north.y * halfH
        const nz = b.north.z * halfH

        const ax = cx - ex + nx
        const ay = cy - ey + ny
        const az = cz - ez + nz
        const bx = cx - ex - nx
        const by = cy - ey - ny
        const bz = cz - ez - nz
        const qx = cx + ex - nx
        const qy = cy + ey - ny
        const qz = cz + ez - nz
        const dx = cx + ex + nx
        const dy = cy + ey + ny
        const dz = cz + ez + nz

        const p = page.positions
        const o = page.count * 12
        // Top-left, bottom-left, bottom-right, top-right (counter-clockwise from outside).
        p[o] = ax
        p[o + 1] = ay
        p[o + 2] = az
        p[o + 3] = bx
        p[o + 4] = by
        p[o + 5] = bz
        p[o + 6] = qx
        p[o + 7] = qy
        p[o + 8] = qz
        p[o + 9] = dx
        p[o + 10] = dy
        p[o + 11] = dz

        const uv = page.uvs
        const u = page.count * 8
        uv[u] = entry.u0
        uv[u + 1] = entry.vTop
        uv[u + 2] = entry.u0
        uv[u + 3] = entry.vBottom
        uv[u + 4] = entry.u1
        uv[u + 5] = entry.vBottom
        uv[u + 6] = entry.u1
        uv[u + 7] = entry.vTop
        page.count++

        // Where the name landed on screen, for clicking and hovering.
        const s0 = this.projectPoint(ax, ay, az, camera)
        const s1 = this.projectPoint(bx, by, bz, camera)
        const s2 = this.projectPoint(qx, qy, qz, camera)
        const s3 = this.projectPoint(dx, dy, dz, camera)
        const minX = Math.min(s0.x, s1.x, s2.x, s3.x)
        const maxX = Math.max(s0.x, s1.x, s2.x, s3.x)
        const minY = Math.min(s0.y, s1.y, s2.y, s3.y)
        const maxY = Math.max(s0.y, s1.y, s2.y, s3.y)
        this.placed.push({ key, x: minX, y: minY, w: maxX - minX, h: maxY - minY })
      }
    }

    for (const page of this.pages) {
      page.mesh.visible = page.count > 0
      if (page.count === 0) continue
      page.geometry.setDrawRange(0, page.count * 6)
      page.geometry.getAttribute('position').needsUpdate = true
      page.geometry.getAttribute('uv').needsUpdate = true
    }
  }

  /** Screen boxes of the city names currently drawn on the land. */
  get placedBoxes(): readonly PlacedBox[] {
    return this.placed
  }

  /** Key of the city name drawn under a screen point, if any. */
  pick(x: number, y: number): string | null {
    let best: PlacedBox | null = null
    let bestArea = Infinity
    for (const box of this.placed) {
      if (x < box.x - HIT_PAD || x > box.x + box.w + HIT_PAD) continue
      if (y < box.y - HIT_PAD || y > box.y + box.h + HIT_PAD) continue
      const area = box.w * box.h
      if (area < bestArea) {
        bestArea = area
        best = box
      }
    }
    return best ? best.key : null
  }

  /** Frees atlas pages; labels are redrawn on the next update. */
  private reset() {
    for (const page of this.pages) {
      this.object.remove(page.mesh)
      page.geometry.dispose()
      page.texture.dispose()
      ;(page.mesh.material as MeshBasicMaterial).dispose()
    }
    this.pages.length = 0
    this.entries.clear()
  }

  /** Redraws names after the web font has loaded so they use the right typeface. */
  resetFont() {
    this.reset()
  }

  dispose() {
    this.reset()
    this.bases.clear()
    this.placed.length = 0
  }
}
