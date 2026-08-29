import { describe, it, expect, vi, beforeEach } from 'vitest'
import { renderHook, act } from '@testing-library/react'
import { useThemePreference } from './use-color-mode'

const setTheme = vi.fn()
let theme: string | undefined = 'system'

vi.mock('next-themes', () => ({
  useTheme: () => ({ theme, setTheme, resolvedTheme: 'light', forcedTheme: undefined }),
}))

describe('useThemePreference', () => {
  beforeEach(() => {
    setTheme.mockClear()
    theme = 'system'
  })

  it('reports the stored preference, not the resolved mode', () => {
    const { result } = renderHook(() => useThemePreference())
    expect(result.current.themePreference).toBe('system')
  })

  it('falls back to system when next-themes has not hydrated a value', () => {
    theme = undefined
    const { result } = renderHook(() => useThemePreference())
    expect(result.current.themePreference).toBe('system')
  })

  it('reports an explicit preference', () => {
    theme = 'dark'
    const { result } = renderHook(() => useThemePreference())
    expect(result.current.themePreference).toBe('dark')
  })

  it('writes the preference through to next-themes', () => {
    const { result } = renderHook(() => useThemePreference())
    act(() => result.current.setThemePreference('dark'))
    expect(setTheme).toHaveBeenCalledWith('dark')
  })
})
