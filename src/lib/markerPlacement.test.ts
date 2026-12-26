import { describe, expect, it } from 'vitest'
import { placeMarkerDots } from './markerPlacement'

describe('placeMarkerDots', () => {
  it('hides a dot that sits in another country and does not let it claim a slot', () => {
    const placed = placeMarkerDots(
      [
        { lat: 0, lng: 0, countryCode: 'ZZ' },
        { lat: 0, lng: 0, countryCode: 'AA' },
      ],
      (code) => code === 'AA',
      { spread: true },
    )
    expect(placed[0].visible).toBe(false)
    expect(placed[1]).toEqual({ lat: 0, lng: 0, visible: true })
  })

  it('eases a stacked campus apart', () => {
    const placed = placeMarkerDots(
      [
        { lat: 10, lng: 10, countryCode: 'AA' },
        { lat: 10, lng: 10, countryCode: 'AA' },
      ],
      () => true,
      { spread: true },
    )
    expect(placed.every((dot) => dot.visible)).toBe(true)
    expect(placed[0]).toEqual({ lat: 10, lng: 10, visible: true })
    expect(Math.hypot(placed[1].lat - 10, placed[1].lng - 10)).toBeGreaterThan(0.02)
  })

  it('refuses a shift that would cross the border', () => {
    const placed = placeMarkerDots(
      [
        { lat: 50, lng: 9.99, countryCode: 'AA' },
        { lat: 50, lng: 9.99, countryCode: 'AA' },
      ],
      (_code, _lat, lng) => lng < 10,
      { spread: true },
    )
    expect(placed.every((dot) => dot.visible && dot.lng < 10)).toBe(true)
  })

  it('leaves overview dots on their real coordinates', () => {
    const placed = placeMarkerDots(
      [
        { lat: 10, lng: 10, countryCode: 'AA' },
        { lat: 10, lng: 10, countryCode: 'AA' },
      ],
      () => true,
    )
    expect(placed).toEqual([
      { lat: 10, lng: 10, visible: true },
      { lat: 10, lng: 10, visible: true },
    ])
  })
})
