import { useState } from 'react'

const KEY = 'medease-letter'

export type Draft = { name: string; words: string; picks: Record<string, boolean>; answers: string[] }
const EMPTY: Draft = { name: '', words: '', picks: {}, answers: [] }

/** Her letter is kept for this browser tab, so opening a paper does not lose it. Signing out clears it. */
export function useDraft() {
  const [draft, setDraft] = useState<Draft>(() => {
    try {
      return { ...EMPTY, ...JSON.parse(sessionStorage.getItem(KEY) ?? '{}') }
    } catch {
      return EMPTY
    }
  })
  function change(part: Partial<Draft>) {
    const next = { ...draft, ...part }
    setDraft(next)
    try {
      sessionStorage.setItem(KEY, JSON.stringify(next))
    } catch {
      // Blocked by the browser: the letter still works, but is lost when she leaves the page.
    }
  }
  return [draft, change] as const
}

export function clearDraft() {
  try {
    sessionStorage.removeItem(KEY)
  } catch {
    // Nothing was saved.
  }
}
