import { useCallback, useEffect, useState } from 'react'
import { dayOf, type Day } from './dates.ts'
import { ensurePlans } from './engine.ts'
import { readSaved } from './recovery.ts'
import { emptyState, parseState, STORAGE_KEY } from './storage.ts'
import type { AppState } from './types.ts'

type Problem = 'save' | null

function load(): { state: AppState; problem: Problem } {
  try {
    return { state: readSaved(localStorage) ?? emptyState(), problem: null }
  } catch {
    return { state: emptyState(), problem: 'save' }
  }
}

function save(state: AppState, problem: Problem): boolean {
  try {
    // Retry setting aside the original before letting setup replace it.
    if (problem) readSaved(localStorage)
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state))
    return true
  } catch {
    return false
  }
}

export type Update = (change: (state: AppState, today: Day) => AppState) => void

export function useStore() {
  const [today, setToday] = useState(() => dayOf(new Date()))
  const [{ state, problem }, set] = useState(() => {
    const first = load()
    return { ...first, state: ensurePlans(first.state, today) }
  })

  const update: Update = useCallback((change) => {
    const now = dayOf(new Date())
    setToday(now)
    set((old) => {
      const next = ensurePlans(change(ensurePlans(old.state, now), now), now)
      return { state: next, problem: old.problem }
    })
  }, [])

  // Save after each change.
  useEffect(() => {
    if (!state.ready) return
    const ok = save(state, problem)
    // Whether the browser accepted the save is only known here.
    // oxlint-disable-next-line react/set-state-in-effect
    set((old) => (ok === (old.problem !== 'save') ? old : { ...old, problem: ok ? null : 'save' }))
  }, [state, problem])

  // A new day can start while the app is open or in the background.
  useEffect(() => {
    const check = () => {
      if (document.visibilityState === 'visible' && dayOf(new Date()) !== today) update((s) => s)
    }
    const timer = setInterval(check, 30_000)
    document.addEventListener('visibilitychange', check)
    return () => {
      clearInterval(timer)
      document.removeEventListener('visibilitychange', check)
    }
  }, [today, update])

  // The same app open in another tab.
  useEffect(() => {
    const onStorage = (e: StorageEvent) => {
      if (e.key !== STORAGE_KEY || !e.newValue) return
      const next = parseState(e.newValue)
      if (next) set((old) => ({ ...old, state: next }))
    }
    window.addEventListener('storage', onStorage)
    return () => window.removeEventListener('storage', onStorage)
  }, [])

  return { state, today, update, problem }
}
