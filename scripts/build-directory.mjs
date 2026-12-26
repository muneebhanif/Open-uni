// Builds src/data/directory.json: a compact list of universities worldwide.
//
//   node scripts/build-directory.mjs <wikidata-results.json> <hipo-world_universities_and_domains.json>
//
// Wikidata (CC0) supplies coordinates and websites. The Hipo list (MIT) fills in universities
// Wikidata does not have coordinates for; those get null coordinates and show in the list only.
// Directory entries never carry requirements. Curated records in universities.json win over
// directory entries for the same university.
//
// The Wikidata file comes from this SPARQL query run on a QLever Wikidata endpoint:
//   ?item wdt:P31/wdt:P279* wd:Q3918 ; wdt:P17/wdt:P297 ?cc ; wdt:P625 ?coord ; rdfs:label ?label (en)
//   OPTIONAL { ?item wdt:P856 ?web }
//   OPTIONAL { { ?item wdt:P131 ?a } UNION { ?item wdt:P159 ?a }
//              ?a wdt:P31/wdt:P279* wd:Q486972 ; wdt:P625 ?ccoord ; rdfs:label ?city (en) }
// A university can have several candidate places, so the one nearest to it is used as its city.
import { readFileSync, writeFileSync } from 'node:fs'

const [wdPath, hipoPath] = process.argv.slice(2)
if (!wdPath || !hipoPath) {
  console.error('Usage: node scripts/build-directory.mjs <wikidata.json> <hipo.json>')
  process.exit(1)
}

const meta = JSON.parse(readFileSync('src/data/countryMeta.json', 'utf8'))
const knownCodes = new Set(meta.map((c) => c.code).filter(Boolean))
const curated = JSON.parse(readFileSync('src/data/universities.json', 'utf8'))

const host = (url) => {
  try {
    return new URL(url.startsWith('http') ? url : `https://${url}`).hostname.replace(/^www\./, '').toLowerCase()
  } catch {
    return ''
  }
}
const norm = (name) =>
  name
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/\bthe\b/g, '')
    .replace(/[^a-z0-9]+/g, '')
const round = (n) => Math.round(n * 1e4) / 1e4

const seenHosts = new Set(curated.map((u) => `${u.countryCode}|${host(u.website ?? '')}`).filter((k) => !k.endsWith('|')))
const seenNames = new Set(curated.map((u) => `${u.countryCode}|${norm(u.name)}`))

const entries = []
const add = (id, name, cc, lat, lng, web, city = '') => {
  const h = host(web ?? '')
  const hostKey = `${cc}|${h}`
  const nameKey = `${cc}|${norm(name)}`
  if ((h && seenHosts.has(hostKey)) || seenNames.has(nameKey)) return false
  if (h) seenHosts.add(hostKey)
  seenNames.add(nameKey)
  entries.push([id, name, cc, lat, lng, web ?? '', city])
  return true
}

// Wikidata: one row per (item, website, candidate city). Group by item, then pick the nearest city.
const distance = (lat1, lng1, lat2, lng2) => (lat1 - lat2) ** 2 + ((lng1 - lng2) * Math.cos((lat1 * Math.PI) / 180)) ** 2
const parsePoint = (value) => {
  const m = /POINT\((-?[\d.]+) (-?[\d.]+)\)/.exec(value)
  return m ? { lng: Number(m[1]), lat: Number(m[2]) } : null
}
const items = new Map()
for (const row of JSON.parse(readFileSync(wdPath, 'utf8')).results.bindings) {
  const qid = row.item.value.split('/').pop()
  let item = items.get(qid)
  if (!item) {
    const point = parsePoint(row.coord.value)
    const cc = row.cc.value
    const name = row.label.value.trim()
    if (!point || !knownCodes.has(cc) || /^Q\d+$/.test(name)) continue
    item = { qid, name, cc, ...point, web: row.web?.value, cities: [] }
    items.set(qid, item)
  }
  if (row.city && row.ccoord) {
    const point = parsePoint(row.ccoord.value)
    if (point) item.cities.push({ name: row.city.value.trim(), ...point })
  }
}
let fromWikidata = 0
let withCity = 0
for (const it of items.values()) {
  let city = ''
  let best = Infinity
  for (const c of it.cities) {
    const d = distance(it.lat, it.lng, c.lat, c.lng)
    if (d < best) {
      best = d
      city = c.name
    }
  }
  if (add(`wd-${it.qid}`, it.name, it.cc, round(it.lat), round(it.lng), it.web, city)) {
    fromWikidata++
    if (city) withCity++
  }
}

let fromHipo = 0
JSON.parse(readFileSync(hipoPath, 'utf8')).forEach((u, i) => {
  const cc = u.alpha_two_code
  if (!knownCodes.has(cc)) return
  const web = u.web_pages?.[0] ?? (u.domains?.[0] ? `https://${u.domains[0]}` : '')
  if (add(`hipo-${i}`, u.name.trim(), cc, null, null, web)) fromHipo++
})

entries.sort((a, b) => a[2].localeCompare(b[2]) || a[1].localeCompare(b[1]))
writeFileSync('src/data/directory.json', JSON.stringify(entries))
console.log({ fromWikidata, withCity, fromHipo, total: entries.length, withoutCoordinates: fromHipo })
