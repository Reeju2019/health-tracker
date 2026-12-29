import { parseState, STORAGE_KEY } from './storage.ts'

const first = `${STORAGE_KEY}:unreadable`
export type OldCopy = { key: string; text: string }

function copyKeys(store: Storage): string[] {
  const keys: string[] = []
  for (let i = 0; i < store.length; i++) {
    const key = store.key(i)
    if (key === first || (key?.startsWith(`${first}:`) && /^\d+$/.test(key.slice(first.length + 1)))) keys.push(key)
  }
  return keys.sort((a, b) => a.localeCompare(b, 'en', { numeric: true }))
}

export function readSaved(store: Storage) {
  const text = store.getItem(STORAGE_KEY)
  if (text === null) return null
  const state = parseState(text)
  if (state) return state

  // Older versions left the same text in both places until setup finished.
  const keys = copyKeys(store)
  if (!keys.some((key) => store.getItem(key) === text)) {
    // Keep new copies after the older ones even when one has been removed.
    const last = keys.at(-1)
    const number = last && last !== first ? Number(last.slice(first.length + 1)) : 0
    const key = last ? `${first}:${number + 1}` : first
    if (store.getItem(key) !== null) throw new Error('This copy already exists.')
    store.setItem(key, text)
  }
  // If the copy did not fit, the original must still be there for export.
  store.removeItem(STORAGE_KEY)
  return null
}

export function oldCopies(store: Storage): OldCopy[] {
  const copies = copyKeys(store).map((key) => ({ key, text: store.getItem(key)! }))
  const text = store.getItem(STORAGE_KEY)
  if (text !== null && !parseState(text)) copies.push({ key: STORAGE_KEY, text })
  return copies
}

export function eraseData(store: Storage) {
  for (const key of copyKeys(store)) store.removeItem(key)
  store.removeItem(STORAGE_KEY)
}
