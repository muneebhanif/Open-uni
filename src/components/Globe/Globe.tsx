import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import {
  BufferAttribute,
  BufferGeometry,
  LineBasicMaterial,
  LineSegments,
  MeshPhongMaterial,
  PerspectiveCamera,
  Vector3,
} from 'three'
import GlobeGl, { type GlobeMethods } from 'react-globe.gl'
import { createCountryLookup } from '../../lib/countryLookup'
import { safeWebsite } from '../../lib/directory'
import { COUNTRIES, CONTINENT_VIEW, countryByCode, countryById, countryView, type View } from '../../lib/geo'
import type { Listing } from '../../lib/listings'
import type { ContinentFilter } from '../../lib/types'
import { getHardwareProfile } from '../../lib/hardware'
import { REDUCED_MOTION_QUERY, useMediaQuery } from '../../lib/useMediaQuery'
import { useFilters } from '../../store/useFilters'
import { LabelLayer, type LabelCandidate } from './labelLayer'
import { LandLabelLayer, type LandCity } from './landLabelLayer'
import { MarkerLayer } from './markerLayer'
import countriesUrl from '../../data/countries.geojson?url'
import styles from './Globe.module.css'

type CountryFeature = {
  properties: { id: string; NAME: string; CONTINENT: string }
  geometry: { type: 'MultiPolygon'; coordinates: number[][][][] }
}

type GlobeProps = {
  continent: ContinentFilter
  /** Every university with a map position. Positions are built once per list. */
  markers: readonly Listing[]
  /** Ids matching the current filters, or null when no filter is set. */
  resultIds: ReadonlySet<string> | null
  /** Country codes that have results. */
  resultCodes: ReadonlySet<string>
  /** Country codes in the chosen continent, or undefined for all. */
  scopeCodes: ReadonlySet<string> | undefined
  /** Total universities per country code, for the country tooltip. */
  listedByCode: ReadonlyMap<string, number>
  selectedCountry: string | null
  /** Chosen city name, highlighted on the land label. */
  selectedCity: string | null
  /** Camera target for a chosen city. */
  focus: View | null
  /** Shifts the globe so it sits centred in the area not covered by panels. */
  viewOffset: { x: number; y: number }
  /** Screen area covered by floating panels, kept free of labels. */
  insets: { top: number; left: number; right: number; bottom: number }
  onSelectCountry: (id: string | null) => void
}

const GLOBE_RADIUS = 100
const MARKER_ALTITUDE = 0.0095
/** Below this camera altitude, markers that would overlap on screen are spread apart. */
const DECLUTTER_ALTITUDE = 0.38
const COLORS = {
  ocean: '#1F4E79',
  land: '#C5D3C4',
  landSelected: '#B3C6B2',
  result: '#F2D48A',
  ink: '#14233B',
  match: '#E5A100',
}

type Region = { n: string; c: [number, number]; l: [number, number][][] }

const regionMaterial = new LineBasicMaterial({
  color: '#14233B',
  transparent: true,
  opacity: 0.35,
  depthWrite: false,
})

const regionCache = new Map<string, Promise<Region[]>>()
function loadRegions(code: string): Promise<Region[]> {
  let promise = regionCache.get(code)
  if (!promise) {
    promise = fetch(`${import.meta.env.BASE_URL}regions/${code}.json`)
      .then((r) => (r.ok ? r.json() : []))
      .catch(() => [])
    regionCache.set(code, promise)
  }
  return promise
}

type CountryLabel = { candidate: LabelCandidate; area: number; continent: string; code: string | null }
type CityLabel = LandCity & { candidate: LabelCandidate; count: number; code: string }

const hardware = getHardwareProfile()
const MAX_PIXEL_RATIO = hardware.softwareRenderer ? 1 : hardware.lowPower ? 1.25 : 2
const POLYGON_SIDES = hardware.lowPower ? 'rgba(0, 0, 0, 0)' : 'rgba(20, 35, 59, 0.15)'

/** Marker size in CSS pixels for a camera altitude (in globe radii). */
function markerSize(altitude: number): number {
  return Math.min(9, Math.max(2.5, 2.5 + (1.6 - altitude) * 4))
}

export default function Globe({
  continent,
  markers,
  resultIds,
  resultCodes,
  scopeCodes,
  listedByCode,
  selectedCountry,
  selectedCity,
  focus,
  viewOffset,
  insets,
  onSelectCountry,
}: GlobeProps) {
  const globeRef = useRef<GlobeMethods | undefined>(undefined)
  const frameRef = useRef<HTMLDivElement>(null)
  const tooltipRef = useRef<HTMLDivElement>(null)
  const tooltipTitleRef = useRef<HTMLParagraphElement>(null)
  const tooltipDetailRef = useRef<HTMLParagraphElement>(null)
  const labelsRef = useRef<HTMLDivElement>(null)
  const [regions, setRegions] = useState<{ code: string; list: Region[] } | null>(null)
  const popupRef = useRef<HTMLDivElement>(null)
  const [size, setSize] = useState({ width: 0, height: 0 })
  const [features, setFeatures] = useState<CountryFeature[] | null>(null)
  const [ready, setReady] = useState(false)
  const [failed, setFailed] = useState(false)
  const reducedMotion = useMediaQuery(REDUCED_MOTION_QUERY)
  const selectedUniversity = useFilters((s) => s.selectedUniversity)
  const { hoverUniversity, selectUniversity, setCity } = useFilters.getState()

  // Mutable state the render loop reads without causing React renders.
  const live = useRef({
    layer: null as MarkerLayer | null,
    regionLines: null as LineSegments | null,
    labels: null as LabelLayer | null,
    landLabels: null as LandLabelLayer | null,
    countryLabels: [] as CountryLabel[],
    cityLabels: [] as CityLabel[],
    cityByKey: new Map<string, CityLabel>(),
    regionLabels: [] as LabelCandidate[],
    continent: 'All' as ContinentFilter,
    selectedCode: null as string | null,
    selectedCity: null as string | null,
    focusLayer: null as MarkerLayer | null,
    hoverIndex: -1,
    hoverCity: null as string | null,
    hoverCountry: null as string | null,
    selectedIndex: -1,
    awake: false,
    /** Render until this time (performance.now()), then pause. */
    sleepAt: 0,
    /** A camera flight is running until this time; never pause before it ends. */
    flyUntil: 0,
    frame: 0,
    dragging: false,
    lastSize: 0,
    pointer: null as { x: number; y: number } | null,
    pickQueued: false,
    down: null as { x: number; y: number; t: number } | null,
  })

  const globeMaterial = useMemo(() => new MeshPhongMaterial({ color: COLORS.ocean, shininess: 6 }), [])
  const indexById = useMemo(() => new Map(markers.map((m, i) => [m.id, i])), [markers])
  const countryAt = useMemo(() => (features ? createCountryLookup(features) : null), [features])

  useEffect(() => {
    const controller = new AbortController()
    fetch(countriesUrl, { signal: controller.signal })
      .then((response) => {
        if (!response.ok) throw new Error(String(response.status))
        return response.json()
      })
      .then((json) => setFeatures(json.features))
      .catch((error) => {
        if (error.name !== 'AbortError') setFailed(true)
      })
    return () => controller.abort()
  }, [])

  useEffect(() => {
    const frame = frameRef.current
    if (!frame) return
    const observer = new ResizeObserver(([entry]) => {
      const { width, height } = entry.contentRect
      setSize({ width: Math.round(width), height: Math.round(height) })
    })
    observer.observe(frame)
    return () => observer.disconnect()
  }, [])

  /* ---------- Overlay sync: runs every frame while the globe is awake ---------- */

  const sync = useCallback(() => {
    const globe = globeRef.current
    const state = live.current
    if (!globe || !state.layer) return
    const camera = globe.camera() as PerspectiveCamera
    const width = size.width
    const height = size.height

    // Keep the globe centred in the free area.
    const view = camera.view
    const wantOffset = viewOffset.x !== 0 || viewOffset.y !== 0
    if (wantOffset) {
      if (
        !view?.enabled ||
        view.fullWidth !== width ||
        view.fullHeight !== height ||
        view.offsetX !== -viewOffset.x ||
        view.offsetY !== -viewOffset.y
      )
        camera.setViewOffset(width, height, -viewOffset.x, -viewOffset.y, width, height)
    } else if (view?.enabled) {
      camera.clearViewOffset()
    }

    const altitude = camera.position.length() / GLOBE_RADIUS - 1
    const pixels = markerSize(altitude)
    if (pixels !== state.lastSize) {
      state.layer.setSize(pixels)
      state.focusLayer?.setSize(pixels)
      state.lastSize = pixels
    }

    if (state.labels) {
      const candidates: LabelCandidate[] = []
      const close = altitude < 0.5
      const minArea =
        altitude >= 1.8 ? 600_000 : altitude >= 1.2 ? 150_000 : altitude >= 0.7 ? 30_000 : altitude >= 0.4 ? 4_000 : 0
      for (const c of state.countryLabels) {
        if (state.continent !== 'All' && c.continent !== state.continent) continue
        const selected = c.code !== null && c.code === state.selectedCode
        if (c.area < minArea && !selected) continue
        c.candidate.priority = (close ? 2e6 : 3e6) + c.area / 1000 + (selected ? 5e5 : 0)
        candidates.push(c.candidate)
      }
      // City names only for the selected country; otherwise the map shows country names only.
      if (state.selectedCode) {
        const minCount = altitude >= 1.0 ? 8 : altitude >= 0.6 ? 3 : altitude >= 0.3 ? 2 : 1
        for (const c of state.cityLabels) {
          if (c.code !== state.selectedCode || c.count < minCount) continue
          c.candidate.priority = (close ? 3e6 : 2e6) + c.count
          candidates.push(c.candidate)
        }
      }
      if (state.selectedCode && altitude < 0.9 && altitude > 0.1) {
        for (const r of state.regionLabels) {
          r.priority = 1e6
          candidates.push(r)
        }
      }
      state.labels.update(candidates, camera, width, height, GLOBE_RADIUS, insets)
      const selectedCityKey =
        state.selectedCode && state.selectedCity
          ? `city-${state.selectedCode}|${state.selectedCity}`
          : null
      state.landLabels?.update(
        camera,
        width,
        height,
        globe,
        state.labels.placedCityKeys,
        state.cityByKey,
        state.hoverCity,
        selectedCityKey,
      )
    }

    // Close-up, fan out university dots that would fall on top of each other, like pins
    // on a map app. The highlight layer follows the fanned-out dots.
    if (state.layer) {
      const pickRadius = Math.max(7, pixels * 0.55 + 4)
      const moved = state.layer.declutter(
        camera,
        width,
        height,
        GLOBE_RADIUS,
        altitude < DECLUTTER_ALTITUDE,
        pixels * 1.15 + 5,
        state.landLabels?.placedBoxes ?? [],
        pickRadius + 2,
      )
      if (moved && state.focusLayer) {
        const indexes: number[] = []
        if (state.selectedIndex >= 0) indexes.push(state.selectedIndex)
        if (state.hoverIndex >= 0 && state.hoverIndex !== state.selectedIndex)
          indexes.push(state.hoverIndex)
        if (indexes.length > 0) {
          state.focusLayer.setWorldPositions(indexes.map((i) => state.layer!.positionOf(i)))
        }
      }
    }

    // TEMP DEBUG
    if (import.meta.env.DEV) {
      ;(window as unknown as { __dbg?: unknown }).__dbg = {
        cities: (state.landLabels?.placedBoxes ?? []).map((b) => ({ ...b })),
        markers: state.layer.debugScreen(camera, width, height),
        cityNames: Object.fromEntries([...state.cityByKey].map(([key, c]) => [key, { name: c.name, count: c.count }])),
        clock: performance.now(),
      }
    }
    const popup = popupRef.current
    if (popup) {
      const point =
        state.selectedIndex >= 0
          ? state.layer.screenOf(state.selectedIndex, camera, width, height, GLOBE_RADIUS)
          : null
      if (point) {
        popup.style.transform = `translate3d(${point.x}px, ${point.y}px, 0)`
        popup.dataset.hidden = 'false'
      } else {
        popup.dataset.hidden = 'true'
      }
    }
  }, [size.width, size.height, viewOffset.x, viewOffset.y, insets])

  const syncRef = useRef(sync)
  useEffect(() => {
    syncRef.current = sync
  }, [sync])

  /**
   * Renders for at least `ms` milliseconds, then pauses the render loop to save power.
   * The pause is checked inside the frame loop, so a camera flight always finishes first.
   */
  const wake = useCallback((ms = 600) => {
    const globe = globeRef.current
    const state = live.current
    if (!globe) return
    state.sleepAt = Math.max(state.sleepAt, performance.now() + ms)
    if (state.awake) return
    state.awake = true
    globe.resumeAnimation()
    const loop = () => {
      const s = live.current
      if (!s.awake) return
      syncRef.current()
      const now = performance.now()
      if (!s.dragging && now > s.sleepAt && now > s.flyUntil + 150) {
        s.awake = false
        const g = globeRef.current
        if (g) {
          // globe.gl draws first and only then advances the camera tween; it also re-aims
          // the camera inside that draw tick. So on the last frame apply the settled camera
          // pose, sync overlays to it, draw once, then stop the loop for good.
          g.pauseAnimation()
          const camera = g.camera() as PerspectiveCamera
          camera.lookAt(g.controls().target)
          camera.updateMatrixWorld()
          syncRef.current()
          g.renderer().render(g.scene(), camera)
        }
        return
      }
      s.frame = requestAnimationFrame(loop)
    }
    state.frame = requestAnimationFrame(loop)
  }, [])

  useEffect(() => {
    const state = live.current
    return () => {
      state.awake = false
      cancelAnimationFrame(state.frame)
      state.layer?.dispose()
      state.focusLayer?.dispose()
      state.labels?.clear()
      state.landLabels?.dispose()
      state.regionLines?.geometry.dispose()
    }
  }, [])

  // City names are drawn into canvas textures; redraw them once the web font is ready.
  useEffect(() => {
    let alive = true
    document.fonts?.ready.then(() => {
      if (!alive) return
      live.current.landLabels?.resetFont()
      wake(300)
    })
    return () => {
      alive = false
    }
  }, [wake])

  const handleReady = useCallback(() => {
    const globe = globeRef.current
    if (!globe) return
    const renderer = globe.renderer()
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, MAX_PIXEL_RATIO))
    const controls = globe.controls()
    controls.enableDamping = true
    controls.dampingFactor = 0.12
    controls.rotateSpeed = 0.6
    controls.zoomSpeed = 0.8
    controls.minDistance = GLOBE_RADIUS * 1.08
    controls.maxDistance = GLOBE_RADIUS * 4.5
    controls.autoRotate = false
    controls.addEventListener('start', () => {
      live.current.dragging = true
      wake()
    })
    controls.addEventListener('end', () => {
      live.current.dragging = false
      wake(900)
    })
    controls.addEventListener('change', () => wake(500))

    const layer = new MarkerLayer('#ffffff')
    const focusLayer = new MarkerLayer('#ffffff')
    focusLayer.object.renderOrder = 11
    layer.setPixelRatio(renderer.getPixelRatio())
    focusLayer.setPixelRatio(renderer.getPixelRatio())
    globe.scene().add(layer.object, focusLayer.object)
    live.current.layer = layer
    live.current.focusLayer = focusLayer
    const landLabels = new LandLabelLayer()
    globe.scene().add(landLabels.object)
    live.current.landLabels = landLabels
    if (labelsRef.current) live.current.labels = new LabelLayer(labelsRef.current)
    setReady(true)
    wake(1500)
  }, [wake])

  /* ---------- Labels ---------- */

  useEffect(() => {
    live.current.continent = continent
    live.current.selectedCode = selectedCountry ? (countryById(selectedCountry)?.code ?? null) : null
    live.current.selectedCity = selectedCity
    if (ready) wake(300)
  }, [continent, selectedCountry, selectedCity, ready, wake])

  useEffect(() => {
    const globe = globeRef.current
    if (!ready || !globe) return
    live.current.countryLabels = COUNTRIES.map((c) => {
      const p = globe.getCoords(c.labelLat, c.labelLng, 0.01)
      return {
        candidate: {
          key: `country-${c.id}`,
          kind: 'country',
          text: c.name,
          priority: 0,
          world: new Vector3(p.x, p.y, p.z),
        },
        area: c.areaKm2Approx,
        continent: c.continent,
        code: c.code,
      }
    })
    wake(300)
  }, [ready, wake])

  useEffect(() => {
    const globe = globeRef.current
    if (!ready || !globe) return
    const groups = new Map<string, { name: string; lat: number; x: number; y: number; n: number }>()
    for (const m of markers) {
      if (!m.city) continue
      const key = `${m.countryCode}|${m.city}`
      let g = groups.get(key)
      if (!g) {
        g = { name: m.city, lat: 0, x: 0, y: 0, n: 0 }
        groups.set(key, g)
      }
      g.lat += m.lat as number
      g.x += Math.cos(((m.lng as number) * Math.PI) / 180)
      g.y += Math.sin(((m.lng as number) * Math.PI) / 180)
      g.n++
    }
    const list: CityLabel[] = []
    for (const [key, g] of groups) {
      const lat = g.lat / g.n
      const lng = (Math.atan2(g.y, g.x) * 180) / Math.PI
      const p = globe.getCoords(lat, lng, 0.01)
      const labelKey = `city-${key}`
      list.push({
        key: labelKey,
        name: g.name,
        lat,
        lng,
        candidate: { key: labelKey, kind: 'city', text: g.name, priority: 0, world: new Vector3(p.x, p.y, p.z) },
        count: g.n,
        code: key.slice(0, 2),
      })
    }
    live.current.cityLabels = list
    live.current.cityByKey = new Map(list.map((c) => [c.key, c]))
    wake(300)
  }, [ready, markers, wake])

  // Region boundaries are shown for the selected country only.
  const regionCode = selectedCountry ? (countryById(selectedCountry)?.code ?? null) : null
  useEffect(() => {
    if (!regionCode) return
    let cancelled = false
    loadRegions(regionCode).then((list) => {
      if (!cancelled) setRegions({ code: regionCode, list })
    })
    return () => {
      cancelled = true
    }
  }, [regionCode])

  const activeRegions = regionCode && regions?.code === regionCode ? regions.list : null

  useEffect(() => {
    const globe = globeRef.current
    if (!ready || !globe) return
    live.current.regionLabels = (activeRegions ?? []).map((r) => {
      const p = globe.getCoords(r.c[1], r.c[0], 0.01)
      return {
        key: `region-${regionCode}-${r.n}`,
        kind: 'region' as const,
        text: r.n,
        priority: 0,
        world: new Vector3(p.x, p.y, p.z),
      }
    })
    wake(300)
  }, [ready, activeRegions, regionCode, wake])

  // Region boundaries: one batch of line segments, a single draw call.
  useEffect(() => {
    const globe = globeRef.current
    const state = live.current
    if (!ready || !globe) return
    if (state.regionLines) {
      globe.scene().remove(state.regionLines)
      state.regionLines.geometry.dispose()
      state.regionLines = null
    }
    if (activeRegions && activeRegions.length > 0) {
      const values: number[] = []
      for (const region of activeRegions) {
        for (const ring of region.l) {
          let prev: { x: number; y: number; z: number } | null = null
          for (const [lng, lat] of ring) {
            const p = globe.getCoords(lat, lng, 0.0089)
            if (prev) values.push(prev.x, prev.y, prev.z, p.x, p.y, p.z)
            prev = p
          }
        }
      }
      const geometry = new BufferGeometry()
      geometry.setAttribute('position', new BufferAttribute(new Float32Array(values), 3))
      const lines = new LineSegments(geometry, regionMaterial)
      lines.renderOrder = 5
      globe.scene().add(lines)
      state.regionLines = lines
    }
    wake(300)
  }, [ready, activeRegions, wake])

  /* ---------- Marker data ---------- */

  useEffect(() => {
    const globe = globeRef.current
    const layer = live.current.layer
    if (!ready || !globe || !layer) return
    const positions = markers.map((m) => {
      const c = globe.getCoords(m.lat as number, m.lng as number, MARKER_ALTITUDE)
      return new Vector3(c.x, c.y, c.z)
    })
    layer.setPositions(positions)
    live.current.hoverIndex = -1
  }, [ready, markers])

  useEffect(() => {
    const layer = live.current.layer
    if (!ready || !layer || markers.length === 0) return
    const hidden = { color: COLORS.ink, alpha: 0, scale: 0 }
    if (resultIds === null) {
      layer.setStyles((i) =>
        scopeCodes && !scopeCodes.has(markers[i].countryCode)
          ? hidden
          : {
              color: markers[i].curated ? COLORS.match : COLORS.ink,
              alpha: 0.8,
              scale: markers[i].curated ? 1.15 : 1,
            },
      )
    } else {
      layer.setStyles((i) =>
        resultIds.has(markers[i].id)
          ? { color: COLORS.ink, alpha: 1, scale: 1.15 }
          : hidden,
      )
    }
    wake(300)
  }, [ready, markers, resultIds, scopeCodes, wake])

  /** Draws the hovered and selected markers on top, larger and in marigold. */
  const updateFocusLayer = useCallback(() => {
    const state = live.current
    const globe = globeRef.current
    const layer = state.layer
    if (!globe || !state.focusLayer || !layer) return
    const indexes: number[] = []
    if (state.selectedIndex >= 0) indexes.push(state.selectedIndex)
    if (state.hoverIndex >= 0 && state.hoverIndex !== state.selectedIndex)
      indexes.push(state.hoverIndex)
    // Use the rendered position so the highlight stays on top of a fanned-out dot.
    state.focusLayer.setPositions(indexes.map((i) => layer.positionOf(i).clone()))
    state.focusLayer.setStyles((n) => ({
      color: COLORS.match,
      alpha: 1,
      scale: indexes[n] === state.selectedIndex ? 2.1 : 1.8,
    }))
    wake(200)
  }, [wake])

  /* ---------- Hover and click, picked in screen space ---------- */

  const showTooltip = useCallback(
    (x: number, y: number) => {
      const tooltip = tooltipRef.current
      const state = live.current
      if (!tooltip) return
      let title = ''
      let detail = ''
      if (state.hoverIndex >= 0 && state.hoverIndex === state.selectedIndex) {
        title = ''
      } else if (state.hoverIndex >= 0) {
        const m = markers[state.hoverIndex]
        title = m.name
        detail = [m.city, countryByCode(m.countryCode)?.name].filter(Boolean).join(', ')
      } else if (state.hoverCity) {
        const city = state.cityByKey.get(state.hoverCity)
        if (city) {
          title = city.name
          detail = `${city.count.toLocaleString('en')} ${city.count === 1 ? 'university' : 'universities'}`
        }
      } else if (state.hoverCountry) {
        const country = countryById(state.hoverCountry)
        const count = country?.code ? (listedByCode.get(country.code) ?? 0) : 0
        title = country?.name ?? ''
        detail = `${count.toLocaleString('en')} ${count === 1 ? 'university' : 'universities'}`
      }
      if (!title) {
        tooltip.dataset.visible = 'false'
        return
      }
      const titleEl = tooltipTitleRef.current
      const detailEl = tooltipDetailRef.current
      if (titleEl && titleEl.textContent !== title) titleEl.textContent = title
      if (detailEl && detailEl.textContent !== detail) detailEl.textContent = detail
      tooltip.dataset.kind =
        state.hoverIndex >= 0 ? 'university' : state.hoverCity ? 'city' : 'country'
      const flip = x > size.width - 260
      tooltip.style.transform = `translate3d(${x}px, ${y}px, 0) translate(${flip ? 'calc(-100% - 14px)' : '14px'}, -50%)`
      tooltip.dataset.visible = 'true'
    },
    [markers, listedByCode, size.width],
  )

  const pickAt = useCallback(
    (x: number, y: number) => {
      const globe = globeRef.current
      const state = live.current
      if (!globe || !state.layer) return
      const camera = globe.camera() as PerspectiveCamera
      const radius = Math.max(7, state.lastSize * 0.55 + 4)
      const index = state.layer.pick(camera, x, y, size.width, size.height, radius, GLOBE_RADIUS)
      let city: string | null = null
      let country: string | null = null
      if (index < 0) {
        // City names are printed on the land, so they are hit-tested after university dots
        // and before the country underneath.
        city = state.landLabels?.pick(x, y) ?? null
        if (!city && countryAt) {
          const coords = globe.toGlobeCoords(x, y)
          if (coords) country = countryAt(coords.lat, coords.lng)
        }
      }
      ;(window as unknown as { __pick?: unknown }).__pick = {
        x: Math.round(x),
        y: Math.round(y),
        index,
        city,
        country,
        at: Math.round(performance.now()),
      }
      const changed = index !== state.hoverIndex
      const cityChanged = city !== state.hoverCity
      state.hoverIndex = index
      state.hoverCity = city
      state.hoverCountry = country
      if (changed) {
        hoverUniversity(index >= 0 ? markers[index].id : null)
        updateFocusLayer()
      }
      if (cityChanged) wake(250)
      if (frameRef.current) {
        frameRef.current.dataset.cursor = index >= 0 || city || country ? 'pointer' : 'grab'
      }
    },
    [size.width, size.height, countryAt, markers, hoverUniversity, updateFocusLayer, wake],
  )

  const onPointerMove = (event: React.PointerEvent<HTMLDivElement>) => {
    const rect = event.currentTarget.getBoundingClientRect()
    const state = live.current
    state.pointer = { x: event.clientX - rect.left, y: event.clientY - rect.top }
    if (state.dragging || event.buttons !== 0) {
      if (tooltipRef.current) tooltipRef.current.dataset.visible = 'false'
      return
    }
    if (state.pickQueued) return
    state.pickQueued = true
    requestAnimationFrame(() => {
      const s = live.current
      s.pickQueued = false
      if (!s.pointer || s.dragging) return
      pickAt(s.pointer.x, s.pointer.y)
      showTooltip(s.pointer.x, s.pointer.y)
    })
  }

  const onPointerLeave = () => {
    const state = live.current
    state.pointer = null
    state.hoverCountry = null
    const cityChanged = state.hoverCity !== null
    state.hoverCity = null
    if (tooltipRef.current) tooltipRef.current.dataset.visible = 'false'
    if (frameRef.current) frameRef.current.dataset.cursor = 'grab'
    if (state.hoverIndex >= 0) {
      state.hoverIndex = -1
      hoverUniversity(null)
      updateFocusLayer()
    }
    if (cityChanged) wake(250)
  }

  const onPointerDown = (event: React.PointerEvent<HTMLDivElement>) => {
    const rect = event.currentTarget.getBoundingClientRect()
    const x = event.clientX - rect.left
    const y = event.clientY - rect.top
    live.current.down = { x, y, t: performance.now() }
    // Touch has no hover, so pick right away.
    if (event.pointerType !== 'mouse') pickAt(x, y)
  }

  const onPointerUp = (event: React.PointerEvent<HTMLDivElement>) => {
    const state = live.current
    const down = state.down
    state.down = null
    if (!down) return
    const rect = event.currentTarget.getBoundingClientRect()
    const x = event.clientX - rect.left
    const y = event.clientY - rect.top
    if (Math.hypot(x - down.x, y - down.y) > 6 || performance.now() - down.t > 600) return
    pickAt(x, y)
    if (tooltipRef.current) tooltipRef.current.dataset.visible = 'false'
    if (state.hoverIndex >= 0) {
      selectUniversity(markers[state.hoverIndex].id)
    } else if (state.hoverCity) {
      const city = state.cityByKey.get(state.hoverCity)
      if (city) setCity(city.name)
    } else if (state.hoverCountry) {
      const country = countryById(state.hoverCountry)
      if (country?.code && listedByCode.has(country.code)) onSelectCountry(state.hoverCountry)
    } else if (state.selectedIndex >= 0) {
      selectUniversity(null)
    }
  }

  /* ---------- List hover and selection, without React renders ---------- */

  useEffect(() => {
    return useFilters.subscribe((state, previous) => {
      if (state.hoveredUniversity === previous.hoveredUniversity) return
      const s = live.current
      const index = state.hoveredUniversity ? (indexById.get(state.hoveredUniversity) ?? -1) : -1
      if (index === s.hoverIndex) return
      s.hoverIndex = index
      updateFocusLayer()
    })
  }, [indexById, updateFocusLayer])

  const selected = selectedUniversity ? markers[indexById.get(selectedUniversity) ?? -1] : undefined

  useEffect(() => {
    const globe = globeRef.current
    const state = live.current
    state.selectedIndex = selectedUniversity ? (indexById.get(selectedUniversity) ?? -1) : -1
    if (!ready || !globe) return
    updateFocusLayer()
    if (state.selectedIndex < 0) return
    const m = markers[state.selectedIndex]
    const current = globe.pointOfView()
    const duration = reducedMotion ? 0 : 700
    state.flyUntil = performance.now() + duration
    globe.pointOfView(
      { lat: m.lat as number, lng: m.lng as number, altitude: Math.min(current.altitude, 0.9) },
      duration,
    )
    wake(duration + 400)
  }, [selectedUniversity, indexById, markers, ready, reducedMotion, updateFocusLayer, wake])

  useEffect(() => {
    if (!selectedUniversity) return
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') selectUniversity(null)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [selectedUniversity, selectUniversity])

  /* ---------- Camera ---------- */

  const fly = useCallback(
    (view: View, ms: number) => {
      const globe = globeRef.current
      if (!globe) return
      const duration = reducedMotion ? 0 : ms
      live.current.flyUntil = performance.now() + duration
      globe.pointOfView(view, duration)
      wake(duration + 400)
    },
    [reducedMotion, wake],
  )

  useEffect(() => {
    if (!ready || selectedCountry) return
    fly(CONTINENT_VIEW[continent], 1000)
  }, [continent, selectedCountry, ready, fly])

  // When a city is chosen its own flight wins; globe.gl runs camera tweens in parallel.
  const hasFocus = focus !== null
  useEffect(() => {
    const country = selectedCountry ? countryById(selectedCountry) : undefined
    if (!ready || !country || hasFocus) return
    fly(countryView(country), 900)
  }, [selectedCountry, ready, fly, hasFocus])

  useEffect(() => {
    if (!ready || !focus) return
    fly(focus, 800)
  }, [focus, ready, fly])

  useEffect(() => {
    if (ready) wake(400)
  }, [ready, size.width, size.height, viewOffset.x, viewOffset.y, wake])

  const zoom = (factor: number) => {
    const globe = globeRef.current
    if (!globe) return
    const pov = globe.pointOfView()
    const min = 0.08
    const max = 3.5
    fly({ ...pov, altitude: Math.min(max, Math.max(min, pov.altitude * factor)) }, 450)
  }

  const resetView = () => {
    selectUniversity(null)
    const country = selectedCountry ? countryById(selectedCountry) : undefined
    fly(country ? countryView(country) : CONTINENT_VIEW[continent], 800)
  }

  /* ---------- Countries ---------- */

  const visible = useMemo(
    () => (features ?? []).filter((f) => continent === 'All' || f.properties.CONTINENT === continent),
    [features, continent],
  )

  const resultKey = [...resultCodes].sort().join(',')
  const capColor = useMemo(() => {
    const codes = new Set(resultKey ? resultKey.split(',') : [])
    return (feature: object) => {
      const id = (feature as CountryFeature).properties.id
      const code = countryById(id)?.code
      if (code && codes.has(code)) return COLORS.result
      return id === selectedCountry ? COLORS.landSelected : COLORS.land
    }
  }, [resultKey, selectedCountry])

  const altitude = useCallback(
    (feature: object) => ((feature as CountryFeature).properties.id === selectedCountry ? 0.008 : 0.004),
    [selectedCountry],
  )
  const strokeColor = useCallback(
    (feature: object) =>
      (feature as CountryFeature).properties.id === selectedCountry ? COLORS.ink : 'rgba(255,255,255,0.75)',
    [selectedCountry],
  )

  useEffect(() => {
    if (ready) wake(500)
  }, [ready, visible, capColor, altitude, wake])

  if (failed) {
    return (
      <div className={styles.message} role="alert">
        The map could not be loaded. The list still works.
      </div>
    )
  }

  const website = selected?.website ? safeWebsite(selected.website) : null
  const applyUrl = selected?.applyUrl ? safeWebsite(selected.applyUrl) : null

  return (
    <div
      ref={frameRef}
      className={styles.frame}
      data-cursor="grab"
      onPointerMove={onPointerMove}
      onPointerLeave={onPointerLeave}
      onPointerDown={onPointerDown}
      onPointerUp={onPointerUp}
      onWheel={() => wake(600)}
    >
      {features === null && <div className={styles.loading}>Loading map…</div>}
      {size.width > 0 && features !== null && (
        <GlobeGl
          ref={globeRef}
          width={size.width}
          height={size.height}
          backgroundColor="rgba(0,0,0,0)"
          rendererConfig={{ antialias: !hardware.softwareRenderer, alpha: true, powerPreference: 'high-performance' }}
          enablePointerInteraction={false}
          animateIn={false}
          globeMaterial={globeMaterial}
          showAtmosphere
          atmosphereColor="#6f9bc4"
          atmosphereAltitude={0.14}
          onGlobeReady={handleReady}
          polygonsData={visible}
          polygonCapColor={capColor}
          polygonSideColor={() => POLYGON_SIDES}
          polygonStrokeColor={strokeColor}
          polygonAltitude={altitude}
          polygonCapCurvatureResolution={4}
          polygonsTransitionDuration={0}
        />
      )}

      <div ref={labelsRef} className={styles.labels} />

      <div ref={tooltipRef} className={styles.tooltip} data-visible="false" data-kind="university" role="tooltip">
        <p className={styles.tooltipKind}>
          <span className={styles.kindIcon} aria-hidden="true">
            <svg className={styles.iconUniversity} width="11" height="11" viewBox="0 0 16 16">
              <path
                d="M8 2.5 1.2 5.9 8 9.3l6.8-3.4L8 2.5ZM4.1 8.3v3.1c1.1.9 2.4 1.4 3.9 1.4s2.8-.5 3.9-1.4V8.3L8 10.2 4.1 8.3Z"
                fill="currentColor"
              />
            </svg>
            <svg className={styles.iconCity} width="11" height="11" viewBox="0 0 16 16">
              <path
                d="M8 1.9c-2.2 0-4 1.8-4 4 0 2.9 4 8.2 4 8.2s4-5.3 4-8.2c0-2.2-1.8-4-4-4Zm0 5.5a1.6 1.6 0 1 1 0-3.2 1.6 1.6 0 0 1 0 3.2Z"
                fill="currentColor"
              />
            </svg>
          </span>
          <span className={styles.labelUniversity}>University</span>
          <span className={styles.labelCity}>City</span>
        </p>
        <p ref={tooltipTitleRef} className={styles.tooltipTitle} />
        <p ref={tooltipDetailRef} className={styles.tooltipDetail} />
      </div>

      <div ref={popupRef} className={styles.popupAnchor} data-hidden={selected ? 'false' : 'true'}>
        {selected && (
          <div className={styles.popup} role="dialog" aria-label={selected.name}>
            <button
              type="button"
              className={styles.popupClose}
              aria-label="Close"
              onClick={() => selectUniversity(null)}
            >
              <svg width="14" height="14" viewBox="0 0 14 14" aria-hidden="true">
                <path d="M3 3l8 8M11 3l-8 8" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
              </svg>
            </button>
            <p className={styles.popupKind}>
              <span className={styles.kindIcon} aria-hidden="true">
                <svg width="11" height="11" viewBox="0 0 16 16">
                  <path
                    d="M8 2.5 1.2 5.9 8 9.3l6.8-3.4L8 2.5ZM4.1 8.3v3.1c1.1.9 2.4 1.4 3.9 1.4s2.8-.5 3.9-1.4V8.3L8 10.2 4.1 8.3Z"
                    fill="currentColor"
                  />
                </svg>
              </span>
              University
            </p>
            <p className={styles.popupTitle}>{selected.name}</p>
            <p className={styles.popupPlace}>
              {[selected.city, countryByCode(selected.countryCode)?.name].filter(Boolean).join(', ')}
            </p>
            <div className={styles.popupActions}>
              {applyUrl && (
                <a className={styles.popupPrimary} href={applyUrl} target="_blank" rel="noopener noreferrer">
                  Apply page
                </a>
              )}
              {website && (
                <a
                  className={applyUrl ? styles.popupSecondary : styles.popupPrimary}
                  href={website}
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  Website
                </a>
              )}
            </div>
          </div>
        )}
      </div>

      <div className={styles.controls} role="group" aria-label="Map controls">
        <button type="button" className={styles.control} aria-label="Zoom in" onClick={() => zoom(0.6)}>
          <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true">
            <path d="M8 3v10M3 8h10" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" />
          </svg>
        </button>
        <button type="button" className={styles.control} aria-label="Zoom out" onClick={() => zoom(1.6)}>
          <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true">
            <path d="M3 8h10" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" />
          </svg>
        </button>
        <span className={styles.controlDivider} aria-hidden="true" />
        <button type="button" className={styles.control} aria-label="Reset view" onClick={resetView}>
          <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true">
            <circle cx="8" cy="8" r="5.5" fill="none" stroke="currentColor" strokeWidth="1.5" />
            <circle cx="8" cy="8" r="1.6" fill="currentColor" />
          </svg>
        </button>
      </div>

      <ul className={styles.legend} aria-label="Map key">
        <li>
          <span className={styles.dot} aria-hidden="true" />
          University
        </li>
        <li>
          <span className={styles.dotMatch} aria-hidden="true" />
          {resultIds ? 'Selected' : 'Hand-checked'}
        </li>
        {resultIds && (
          <li>
            <span className={styles.swatch} aria-hidden="true" />
            Has results
          </li>
        )}
      </ul>
    </div>
  )
}
