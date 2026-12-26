import { Vector3 } from 'three'
import { describe, expect, it } from 'vitest'
import { buildCountrySurface, type CountrySurfaceFeature } from './countrySurface'

const square: CountrySurfaceFeature = {
  properties: { id: 'ZZ' },
  geometry: {
    type: 'MultiPolygon',
    coordinates: [
      [
        [
          [10, 40],
          [12, 40],
          [12, 42],
          [10, 42],
          [10, 40],
        ],
      ],
    ],
  },
}

describe('buildCountrySurface', () => {
  it('builds one outward-facing land mesh and a border line', () => {
    const surface = buildCountrySurface([square], 4)
    const position = surface.land.geometry.getAttribute('position')
    const index = surface.land.geometry.getIndex()
    expect(position.count).toBeGreaterThan(2)
    expect(index).not.toBeNull()
    expect(index!.count % 3).toBe(0)

    const a = new Vector3()
    const b = new Vector3()
    const c = new Vector3()
    let outward = 0
    let inward = 0
    for (let i = 0; i + 2 < index!.count; i += 3) {
      a.fromBufferAttribute(position, index!.getX(i))
      b.fromBufferAttribute(position, index!.getX(i + 1))
      c.fromBufferAttribute(position, index!.getX(i + 2))
      const normal = b.clone().sub(a).cross(c.clone().sub(a))
      const mid = a.clone().add(b).add(c)
      if (normal.lengthSq() < 1e-8) continue
      if (normal.dot(mid) > 0) outward++
      else inward++
    }
    expect(outward).toBeGreaterThan(0)
    expect(inward).toBe(0)

    const stroke = surface.strokes.geometry.getAttribute('position')
    expect(stroke.count).toBeGreaterThan(0)
    expect(stroke.count % 2).toBe(0)
    surface.dispose()
  })

  it('paints every vertex of a country', () => {
    const surface = buildCountrySurface([square], 4)
    surface.paint((id) => (id === 'ZZ' ? '#ff0000' : '#00ff00'))
    const color = surface.land.geometry.getAttribute('color')
    expect(color.getX(0)).toBeCloseTo(1)
    expect(color.getY(0)).toBeCloseTo(0)
    expect(color.getZ(0)).toBeCloseTo(0)
    surface.dispose()
  })

  it('accepts an empty continent', () => {
    const surface = buildCountrySurface([], 4)
    expect(surface.land.geometry.getAttribute('position').count).toBe(0)
    expect(() => surface.paint(() => '#ffffff')).not.toThrow()
    surface.dispose()
  })
})
