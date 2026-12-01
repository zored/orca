import { readMediaQuery, useMediaQuery } from '../use-media-query'

const REDUCED_TRANSPARENCY_QUERY = '(prefers-reduced-transparency: reduce)'

export function readPrefersReducedTransparency(): boolean {
  return readMediaQuery(REDUCED_TRANSPARENCY_QUERY)
}

export function useReduceVisualEffects(enabled: boolean | undefined): boolean {
  return useMediaQuery(REDUCED_TRANSPARENCY_QUERY) || enabled === true
}
