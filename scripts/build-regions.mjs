// Builds public/regions/<ISO2>.json: simplified state/province boundaries for each country,
// from the Natural Earth 1:10m admin-1 file. The globe loads one file only when you zoom
// into (or select) that country.
// Usage: node scripts/build-regions.mjs <ne_10m_admin_1_states_provinces.geojson>
//
// Output per country: [{ "n": name, "c": [lng, lat] label point, "l": [[[lng, lat], ...], ...] rings }]
import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'

const input = process.argv[2]
if (!input) {
  console.error('Usage: node scripts/build-regions.mjs <ne_10m_admin_1_states_provinces.geojson>')
  process.exit(1)
}

const TOLERANCE = 0.012 // degrees, about 1 km
const round = (n) => Math.round(n * 1000) / 1000

function sqSegDist(p, a, b) {
  let [x, y] = a
  let dx = b[0] - x
  let dy = b[1] - y
  if (dx !== 0 || dy !== 0) {
    const t = ((p[0] - x) * dx + (p[1] - y) * dy) / (dx * dx + dy * dy)
    if (t > 1) [x, y] = b
    else if (t > 0) {
      x += dx * t
      y += dy * t
    }
  }
  dx = p[0] - x
  dy = p[1] - y
  return dx * dx + dy * dy
}

function simplify(ring) {
  if (ring.length <= 4) return ring
  const sq = TOLERANCE * TOLERANCE
  const keep = new Uint8Array(ring.length)
  keep[0] = keep[ring.length - 1] = 1
  const stack = [[0, ring.length - 1]]
  while (stack.length) {
    const [first, last] = stack.pop()
    let max = 0
    let index = 0
    for (let i = first + 1; i < last; i++) {
      const d = sqSegDist(ring[i], ring[first], ring[last])
      if (d > max) {
        max = d
        index = i
      }
    }
    if (max > sq) {
      keep[index] = 1
      stack.push([first, index], [index, last])
    }
  }
  return ring.filter((_, i) => keep[i])
}

function ringArea(ring) {
  let a = 0
  for (let i = 0; i < ring.length - 1; i++) a += ring[i][0] * ring[i + 1][1] - ring[i + 1][0] * ring[i][1]
  return Math.abs(a) / 2
}

const meta = JSON.parse(readFileSync('src/data/countryMeta.json', 'utf8'))
const known = new Set(meta.map((c) => c.code).filter(Boolean))
const source = JSON.parse(readFileSync(input, 'utf8'))
const byCountry = new Map()

for (const feature of source.features) {
  const p = feature.properties
  const code = p.iso_a2
  if (!known.has(code) || !feature.geometry) continue
  const polygons =
    feature.geometry.type === 'Polygon' ? [feature.geometry.coordinates] : feature.geometry.coordinates
  const rings = []
  for (const polygon of polygons) {
    const outer = polygon[0]
    // Skip specks (tiny islands) so files stay small.
    if (ringArea(outer) < 0.0004) continue
    const simplified = simplify(outer).map(([x, y]) => [round(x), round(y)])
    if (simplified.length >= 4) rings.push(simplified)
  }
  if (rings.length === 0) continue
  const name = (p.name_en || p.name || '').trim()
  const label =
    typeof p.longitude === 'number' && typeof p.latitude === 'number'
      ? [round(p.longitude), round(p.latitude)]
      : rings[0][0]
  const list = byCountry.get(code) ?? []
  list.push({ n: name, c: label, l: rings })
  byCountry.set(code, list)
}

rmSync('public/regions', { recursive: true, force: true })
mkdirSync('public/regions', { recursive: true })
let total = 0
for (const [code, regions] of byCountry) {
  // A single region is just the country outline, which the globe already draws.
  if (regions.length < 2) continue
  const json = JSON.stringify(regions)
  total += json.length
  writeFileSync(`public/regions/${code}.json`, json)
}
console.log({ countries: byCountry.size, totalKB: Math.round(total / 1024) })
