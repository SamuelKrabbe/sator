import { beforeEach, describe, expect, it } from 'vitest'
import { act, renderHook } from '@testing-library/react'
import { LanguageProvider, LANGUAGE_STORAGE_KEY, useLanguage } from '@/i18n'
import { CHANGELOG } from '../changelog'
import { useWhatsNew } from './useWhatsNew'

const wrapper = ({ children }: { children: React.ReactNode }) => <LanguageProvider>{children}</LanguageProvider>

beforeEach(() => {
  localStorage.clear()
  localStorage.setItem(LANGUAGE_STORAGE_KEY, 'pt')
})

describe('useWhatsNew', () => {
  it('is unseen until markSeen, and every user of the hook hears about it', () => {
    const first = renderHook(() => useWhatsNew(), { wrapper })
    const second = renderHook(() => useWhatsNew(), { wrapper })

    expect(first.result.current.hasUnseen).toBe(true)
    act(() => first.result.current.markSeen())

    expect(first.result.current.hasUnseen).toBe(false)
    expect(second.result.current.hasUnseen).toBe(false)
    expect(localStorage.getItem('whatsNewSeen')).toBe(CHANGELOG[0].id)
  })

  it('hands back the entries in the current language and follows a switch at once', () => {
    const { result } = renderHook(() => ({ news: useWhatsNew(), lang: useLanguage().setLanguage }), { wrapper })

    expect(result.current.news.entries[0].items).toEqual(CHANGELOG[0].items.pt)
    act(() => result.current.lang('en'))

    expect(result.current.news.entries[0].items).toEqual(CHANGELOG[0].items.en)
    expect(result.current.news.entries[0].id).toBe(CHANGELOG[0].id)
  })
})
