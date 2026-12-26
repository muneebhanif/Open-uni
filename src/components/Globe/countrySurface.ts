import {
  BufferAttribute,
  BufferGeometry,
  Color,
  FrontSide,
  LineBasicMaterial,
  LineSegments,
  Mesh,
  MeshBasicMaterial,
} from 'three'
import ConicPolygonGeometry from 'three-conic-polygon-geometry'
import GeoJsonGeometry from 'three-geojson-geometry'

/**
 * One land mesh and one border line for the whole continent.
 *
 * globe.gl otherwise builds a mesh per island, plus side walls that run from the
 * centre of the earth to the coast. Those walls cover the globe and are thrown
 * away in the fragment shader, which is what makes a drag stutter on phones and PCs.
 * Caps face outward, so a single front-sided mesh is enough. Borders stay on the
 * real coastline; only the fill is merged.
 */

const LAND_RADIUS = 100.4
const STROKE_RADIUS = 100.5

export type CountrySurfaceFeature = {
  properties: { id: string }
  geometry: { type: 'MultiPolygon'; coordinates: number[][][][] }
}

type Range = { id: string; start: number; count: number }

export type CountrySurface = {
  land: Mesh
  strokes: LineSegments
  paint: (colorOf: (id: string) => string) => void
  dispose: () => void
}

export function buildCountrySurface(
  features: readonly CountrySurfaceFeature[],
  /** Degrees between extra cap vertices. Higher is coarser. Coast vertices are always kept. */
  resolution: number,
): CountrySurface {
  const positions: number[] = []
  const indices: number[] = []
  const ranges: Range[] = []
  let base = 0

  for (const feature of features) {
    const start = base
    for (const coords of feature.geometry.coordinates) {
      const geometry = new ConicPolygonGeometry(coords, 0, LAND_RADIUS, false, true, false, resolution)
      const position = geometry.getAttribute('position')
      const index = geometry.getIndex()
      if (position && index && index.count >= 3 && position.count >= 3) {
        const xyz = position.array
        for (let i = 0; i < xyz.length; i++) positions.push(xyz[i])
        for (let i = 0; i < index.count; i++) indices.push(index.getX(i) + base)
        base += position.count
      }
      geometry.dispose()
    }
    if (base > start) ranges.push({ id: feature.properties.id, start, count: base - start })
  }

  const landGeometry = new BufferGeometry()
  landGeometry.setAttribute('position', new BufferAttribute(new Float32Array(positions), 3))
  landGeometry.setAttribute('color', new BufferAttribute(new Float32Array(Math.max(base, 1) * 3), 3))
  if (indices.length > 0) landGeometry.setIndex(indices)
  const land = new Mesh(
    landGeometry,
    new MeshBasicMaterial({ vertexColors: true, side: FrontSide }),
  )
  land.renderOrder = 1
  land.frustumCulled = false

  // Split only the long edges so a border chord cannot dip through the land.
  const strokeResolution = Math.max(resolution, 4)
  const strokePositions: number[] = []
  for (const feature of features) {
    const geometry = new GeoJsonGeometry(feature.geometry, STROKE_RADIUS, strokeResolution)
    const position = geometry.getAttribute('position')
    const index = geometry.getIndex()
    if (position && index) {
      for (let i = 0; i + 1 < index.count; i += 2) {
        const a = index.getX(i)
        const b = index.getX(i + 1)
        strokePositions.push(
          position.getX(a),
          position.getY(a),
          position.getZ(a),
          position.getX(b),
          position.getY(b),
          position.getZ(b),
        )
      }
    }
    geometry.dispose()
  }
  const strokeGeometry = new BufferGeometry()
  strokeGeometry.setAttribute('position', new BufferAttribute(new Float32Array(strokePositions), 3))
  const strokes = new LineSegments(
    strokeGeometry,
    new LineBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.75, depthWrite: false }),
  )
  strokes.renderOrder = 2
  strokes.frustumCulled = false

  const color = new Color()
  const paint = (colorOf: (id: string) => string) => {
    const attribute = landGeometry.getAttribute('color')
    const array = attribute.array as Float32Array
    for (const range of ranges) {
      color.set(colorOf(range.id))
      const end = range.start + range.count
      for (let vertex = range.start; vertex < end; vertex++) {
        const offset = vertex * 3
        array[offset] = color.r
        array[offset + 1] = color.g
        array[offset + 2] = color.b
      }
    }
    attribute.needsUpdate = true
  }

  const dispose = () => {
    landGeometry.dispose()
    strokeGeometry.dispose()
    land.material.dispose()
    strokes.material.dispose()
  }

  return { land, strokes, paint, dispose }
}
