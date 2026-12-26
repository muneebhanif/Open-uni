# OpenUni: design system, system design and build plan

Working spec, 26 December 2026. Converted from "UniGlobe design system, system design and Claude Code prompt.pdf". The product name is **OpenUni** (UniGlobe was a placeholder).

## Read this first: the data

The globe is the easy part. The hard part is data. The free [Hipo university list](https://github.com/Hipo/university-domains-list) gives names, countries and websites, but no GPA requirements, apply-page links or map coordinates. So the site uses its own curated JSON file for those. Start with about 40 European universities, check each one on its official page, then grow.

## 1. Design system

The idea is a modern atlas: a calm, light page where the globe is the one bold element and marigold always means "you can apply here".

### Colors

| Token       | Hex       | Use                               |
| ----------- | --------- | --------------------------------- |
| `--paper`   | `#EEF2F4` | Page background                   |
| `--surface` | `#FFFFFF` | Panels and sheets                 |
| `--ink`     | `#14233B` | Text, primary buttons             |
| `--muted`   | `#56657A` | Secondary text                    |
| `--ocean`   | `#1F4E79` | Globe water, links, focus ring    |
| `--land`    | `#C5D3C4` | Countries with no match           |
| `--match`   | `#E5A100` | Countries and pins you qualify for |

Never rely on color alone: matched countries are also raised higher, and cards say "You meet the minimum" in words.

### Type, spacing and shape

- Headings use Bricolage Grotesque (600). Body and controls use Source Sans 3 (400 and 600).
- Type sizes are 14, 16, 20, 25 and 31 px.
- Spacing steps are 4, 8, 12, 16, 24, 32 and 48 px.
- Corner radius is 6 px for controls and 14 px for panels. Only floating panels get a shadow.

### Components

| Component       | Behavior                                                              |
| --------------- | --------------------------------------------------------------------- |
| Degree toggle   | BS or MS segmented control                                            |
| Score input     | Choose CGPA (out of 4) or percentage; validates the range             |
| Continent chips | All, Africa, Asia, Europe, North America, South America, Oceania      |
| Hover tooltip   | Country name and matching university count                            |
| University card | Name, city, minimum score, "Open apply page" link, last checked date  |
| Results panel   | List of matches, also usable without the globe                        |
| Empty state     | "No matches at this score. Try another continent or degree."          |

### Layout

```
Desktop (1024px and up)          Mobile
+----------+---------------+     +-------------+
| Filters  |               |     | Filters bar |
|----------|     Globe     |     |    Globe    |
| Results  |               |     | Bottom sheet|
+----------+---------------+     +-------------+
```

## 2. System design

### Stack

- React with Vite and TypeScript
- [react-globe.gl](https://github.com/vasturiano/react-globe.gl), a React component built on Three.js
- Zustand for filter and selection state
- CSS Modules with the tokens above
- Vitest for the filtering logic
- Vercel or Netlify for hosting. No backend.

### Data flow

```
countries.geojson + universities.json
              |
        load and validate
              |
  filters (degree, score, continent) --> filterUniversities()
              |
     +--------+---------+
     |                  |
   Globe          Results panel
```

### Folder structure

```
src/
  components/  Globe/ Filters/ ResultsPanel/ UniversityCard/ Tooltip/
  data/        universities.json  countries.geojson
  lib/         filterUniversities.ts  geo.ts
  store/       useFilters.ts
  styles/      tokens.css
```

### Data model

```json
{
  "id": "example-university",
  "name": "Example University",
  "countryCode": "DE",
  "city": "Berlin",
  "lat": 52.52,
  "lng": 13.405,
  "programs": [
    { "level": "MS", "minCgpa4": 2.5, "minPercent": null }
  ],
  "applyUrl": "https://example.edu/apply",
  "sourceUrl": "https://example.edu/admissions",
  "lastChecked": "2026-12-26",
  "verified": false
}
```

### Filtering rules

- A university matches when it offers the chosen level and your score is at or above its minimum on the same scale.
- The site never converts percentage to CGPA, because conversions differ between institutions. BS applicants often have only a percentage.
- If a minimum is missing for your scale, the card goes in a separate "Check requirement" group.
- Meeting a minimum does not guarantee admission, and the site says so.

### Globe behavior

- Selecting a continent draws only that continent's countries and moves the camera there.
- Hover shows a small tooltip. Click or tap pins the country and opens its universities, so apply links are clickable and phones work too.
- Country shapes come from Natural Earth GeoJSON. Use `ISO_A2_EH` to match countries, since `ISO_A2` is missing for some, such as France.
- Lazy-load the globe, memoize filtered data and cap pixel ratio at 2.
- If WebGL is unavailable, show the list view.

## 3. Build plan

Work in phases. After each phase, run the build and tests, report, and wait for an OK.

1. Project setup, design tokens, fonts, responsive layout shell.
2. Globe with Natural Earth country polygons, hover tooltip, click to select, continent filter with camera movement. Check that small countries such as Malta and Singapore can still be selected.
3. Data loading, `filterUniversities()` with unit tests (exact minimum, missing minimum, wrong level, invalid score).
4. Filters, results panel, university cards, university pins, empty state, mobile bottom sheet.
5. Keyboard access, reduced motion, WebGL fallback, performance, README with deploy steps and how to add a university.

### Data rules (important)

- Never invent GPA requirements, percentages or apply links.
- Seed about 40 European universities. Fill a requirement only from an official university page actually opened, and record `sourceUrl` and `lastChecked`.
- If a value cannot be confirmed, set it to `null` and `verified` to `false`, and show "Not verified" in the UI.
- Requirements often differ by program. Note which program a number came from.
- For UI testing, put fake records in a separate, clearly named test fixture that is never shipped in the production build.
