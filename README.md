# OpenUni

Explore about 20,000 universities worldwide on an interactive 3D globe. Filter by continent,
country and city, search by name, and open each university's official website.

Frontend only: React, TypeScript, Vite, react-globe.gl (Three.js), Zustand, CSS Modules, Vitest.
The original design spec is in [SPEC.md](SPEC.md).

> **Status:** the score filter (BS/MS, CGPA or percentage) from the spec is paused. The app is a
> country and city browser for now. The matching logic and its tests are still in
> `src/lib/filterUniversities.ts` and `src/lib/validateUniversities.ts`, ready to be wired back in
> once requirement data has been collected and verified.

## Run it

```bash
npm install
npm run dev        # http://localhost:5173
npm test           # unit tests
npm run lint
npm run build      # type-check and production build into dist/
npm run preview    # serve the production build
```

Filters are kept in the URL, so a view can be shared:
`/?continent=Europe&country=IT&city=Milan&q=poli`
(`country` is a two-letter ISO code.)

## Deploy

No backend, so any static host works.

**Vercel:** import the repository. Framework preset *Vite*, build command `npm run build`,
output directory `dist`.

**Netlify:** build command `npm run build`, publish directory `dist`.

## How the data works

`src/data/universities.json` is the only source of requirements. Country shapes
(`countries.geojson`) and country metadata (`countryMeta.json`) come from Natural Earth and are
rebuilt with `node scripts/build-countries.mjs <ne_50m_admin_0_countries.geojson>`.
Countries are matched by `ISO_A2_EH`, because `ISO_A2` is `-99` for France, Norway and others.

How browsing works (`src/lib/listings.ts`): the hand-checked records and the directory are merged
into one list. The map opens on Europe. Picking a country, a city or typing a name (two letters or
more) filters the list. Until a country is open the globe draws one dot per country, so the land
stays easy to tap. Opening a country draws all of its universities and keeps each dot inside that
country. Countries with results are raised and marigold.

### The all-universities directory

No public API lists every university *with* admission requirements, so OpenUni has two layers:

- **Curated** (`universities.json`): hand-checked records that drive the globe colours, pins and
  result cards.
- **Directory** (`directory.json`, about 19,800 universities): names, countries, cities, websites
  and coordinates only. It is lazy-loaded and never claims a requirement. Sources: [Wikidata](https://www.wikidata.org/) (CC0, coordinates and websites) and
  the [Hipo list](https://github.com/Hipo/university-domains-list) (MIT, fills gaps; these have no
  map position or city). A university's city is the nearest settlement Wikidata links it to, so
  about a third have none and a few may be off. Curated records replace directory entries for the same university.

Country shapes are rebuilt with `node scripts/build-countries.mjs <ne_50m_admin_0_countries.geojson>`
(simplified to keep the globe light). Region boundaries for each country (`public/regions/XX.json`,
loaded only when that country is selected) come from Natural Earth 1:10m admin-1 and are rebuilt
with `node scripts/build-regions.mjs <ne_10m_admin_1_states_provinces.geojson>`.

Rebuild the directory with:

```bash
node scripts/build-directory.mjs <wikidata-results.json> <hipo-world_universities_and_domains.json>
```

The header comment of that script has the Wikidata query. Run it on a SPARQL endpoint such as
QLever's Wikidata instance (the main Wikidata endpoint requires a contact address in the
User-Agent). To promote a university, add it to `universities.json` with its confirmed numbers
and re-run the script; the directory entry is dropped automatically.

### Data rules

- Never invent a requirement or an apply link.
- Fill a number only from an official university page you opened. Record the page in
  `sourceUrl`, the date in `lastChecked`, and which program the number came from in the
  program's `note`.
- If you cannot confirm a value, leave it `null`. Only set `verified` to `true` when every
  number on the record is confirmed.
- Fake records for tests live in `src/test/fixtures/` and are only imported by `*.test.ts`
  files, so they are never part of the production bundle.

### Add a university

1. Open the university's official admissions page for the degree you are adding.
2. Add an object to `src/data/universities.json`:

```json
{
  "id": "example-university",
  "name": "Example University",
  "countryCode": "DE",
  "city": "Berlin",
  "lat": 52.52,
  "lng": 13.405,
  "website": "https://example.edu/",
  "programs": [
    { "level": "MS", "minCgpa4": 2.5, "minPercent": null, "note": "MSc Computer Science, from the admissions page" }
  ],
  "applyUrl": "https://example.edu/apply",
  "sourceUrl": "https://example.edu/admissions",
  "lastChecked": "2026-12-26",
  "verified": true
}
```

3. `countryCode` is the two-letter ISO code. `minCgpa4` is out of 4; `minPercent` is 0 to 100.
   Use `null` for anything not published.
4. Run `npm test`. The data test fails on invalid ranges, duplicate ids, bad URLs, or a
   `verified` record with no `sourceUrl`.

## Accessibility and performance

- **Map behaviour:** hover a university marker for its name and city. Click it for an info card
  with links. Hovering or clicking a card in the list highlights or flies to its marker.
- **Labels:** country names always show. City names and region boundaries show only for the
  selected country. City names are printed directly on the map like a basemap: plain medium
  text with a thin white halo, no dot or card. Region names are italic and lighter. University
  names only appear in a separate heading-font card with a "University" badge, so the two
  never look alike. Labels are placed by priority so they never overlap, and they stay out of
  the glass panels.
- **Fast markers:** the continent view draws one dot per country, in a single WebGL draw
  call, and those dots do not take the click, so a country can be tapped through them.
  Opening a country draws that country's universities, still in one draw call, picked by
  screen distance. A dot that would fall in another country is left off the map, and
  crowded campuses are separated by a few kilometres that cannot cross the border. Region
  boundaries are also a single draw call.
- **Idle rendering:** the globe stops rendering when nothing moves. It wakes on interaction and
  always finishes camera flights first. Pixel ratio is capped at 1.5 on a desktop and at 1 on a
  phone, and it drops to 1 while the globe is moving. Country shapes are one mesh, with no
  extruded sides.
- **Lazy loading:** the globe code, the directory and the region files are loaded on demand.
  Typing in search is deferred, so the input never stutters.
- **Accessibility:** everything on the globe is also in the list. Filters, chips, cards and the
  bottom sheet work with the keyboard, and Escape closes the info card. With
  `prefers-reduced-motion`, camera moves are instant. If WebGL is unavailable, the list is shown
  with a notice.
# Open-uni
# Open-uni
