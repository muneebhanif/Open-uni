// Builds src/data/countries.geojson and src/data/countryMeta.json from the Natural Earth
// 1:50m admin-0 countries file. Shapes are simplified (Douglas-Peucker) so the globe stays fast
// while coastlines still look smooth when zoomed in. Small countries keep their shape.
// Usage: node scripts/build-countries.mjs <ne_50m_admin_0_countries.geojson>
import { readFileSync, writeFileSync } from 'node:fs'

const input = process.argv[2]
if (!input) {
  console.error('Usage: node scripts/build-countries.mjs <ne_50m_admin_0_countries.geojson>')
  process.exit(1)
}

const CONTINENTS = new Set(['Africa', 'Asia', 'Europe', 'North America', 'South America', 'Oceania'])
const PRECISION = 100 // two decimals, about 1 km

const round = (n) => Math.round(n * PRECISION) / PRECISION

function roundRing(ring) {
  const out = []
  for (const [x, y] of ring) {
    const point = [round(x), round(y)]
    const last = out[out.length - 1]
    if (!last || last[0] !== point[0] || last[1] !== point[1]) out.push(point)
  }
  return out.length >= 4 ? out : null
}

function roundGeometry(geometry) {
  const polygons = geometry.type === 'Polygon' ? [geometry.coordinates] : geometry.coordinates
  const rounded = polygons
    .map((polygon) => polygon.map(roundRing).filter(Boolean))
    .filter((polygon) => polygon.length > 0)
  return { type: 'MultiPolygon', coordinates: rounded }
}

const source = JSON.parse(readFileSync(input, 'utf8'))
const TOLERANCE = 0.06 // degrees, about 6 km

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

function simplifyRing(ring, tolerance) {
  if (ring.length <= 8) return ring
  const sq = tolerance * tolerance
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
  const out = ring.filter((_, i) => keep[i])
  return out.length >= 4 ? out : ring
}

function simplifyGeometry(geometry) {
  const polygons = geometry.type === 'Polygon' ? [geometry.coordinates] : geometry.coordinates
  return {
    type: 'MultiPolygon',
    coordinates: polygons.map((polygon) => polygon.map((ring) => simplifyRing(ring, TOLERANCE))),
  }
}
const features = []
const meta = []

for (const feature of source.features) {
  const p = feature.properties
  if (!CONTINENTS.has(p.CONTINENT)) continue
  // ISO_A2 is "-99" for some countries (France, Norway); ISO_A2_EH fills those gaps.
  const code = p.ISO_A2_EH !== '-99' ? p.ISO_A2_EH : null
  const id = code ?? `X-${p.ADM0_A3}`
  const geometry = roundGeometry(simplifyGeometry(feature.geometry))
  if (geometry.coordinates.length === 0) continue
  features.push({
    type: 'Feature',
    properties: { id, ISO_A2_EH: p.ISO_A2_EH, NAME: p.NAME, CONTINENT: p.CONTINENT },
    geometry,
  })
  meta.push({
    id,
    code,
    name: p.NAME,
    continent: p.CONTINENT,
    labelLat: round(p.LABEL_Y),
    labelLng: round(p.LABEL_X),
    areaKm2Approx: null,
  })
}

// Approximate area (spherical excess on a unit sphere is overkill here); a planar
// lat/lng area is enough to decide which countries are too small to click.
function planarArea(feature) {
  let area = 0
  for (const polygon of feature.geometry.coordinates) {
    const ring = polygon[0]
    let a = 0
    for (let i = 0; i < ring.length - 1; i++) {
      a += ring[i][0] * ring[i + 1][1] - ring[i + 1][0] * ring[i][1]
    }
    const lat = ring[0][1]
    area += (Math.abs(a) / 2) * Math.cos((lat * Math.PI) / 180) * 111 * 111
  }
  return Math.round(area)
}

features.forEach((feature, i) => {
  meta[i].areaKm2Approx = planarArea(feature)
})

meta.sort((a, b) => a.name.localeCompare(b.name))
writeFileSync('src/data/countries.geojson', JSON.stringify({ type: 'FeatureCollection', features }))
writeFileSync('src/data/countryMeta.json', JSON.stringify(meta, null, 1) + '\n')
console.log(`${features.length} countries written`)
