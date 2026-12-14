import { useCallback } from 'react'
import { useUI } from '@/store/ui'
import { ta } from './ta'
import { taMore } from './ta-more'

const dictionary: Record<string, string> = { ...taMore, ...ta }

export type T = (key: string) => string
export const translate = (lang: string, key: string) => (lang === 'ta' ? (dictionary[key] ?? key) : key)
/** English phrases are the keys, so anything missing from the dictionary still reads correctly. */
export function useT(): T {
  const lang = useUI((s) => s.lang)
  return useCallback((key: string) => translate(lang, key), [lang])
}
export const tNow = (key: string) => translate(useUI.getState().lang, key)
