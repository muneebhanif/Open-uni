import { cleanup, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { Intro } from './Intro'

afterEach(cleanup)

describe('Intro', () => {
  it('greets with the university count and a way in', () => {
    const onEnter = vi.fn()
    render(<Intro total={19842} totalReady onEnter={onEnter} />)
    expect(screen.getByRole('region', { name: 'Explore 19,842 universities around the world' })).toBeTruthy()
    screen.getByRole('button', { name: 'Click the globe to begin' }).click()
    expect(onEnter).toHaveBeenCalledOnce()
  })

  it('waits to show a count until the directory is ready', () => {
    render(<Intro total={12} totalReady={false} onEnter={() => {}} />)
    expect(screen.getByRole('region', { name: 'Explore universities around the world' })).toBeTruthy()
  })
})
