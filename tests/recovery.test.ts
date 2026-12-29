import assert from 'node:assert/strict'
import test from 'node:test'
import { eraseData, oldCopies, readSaved } from '../src/lib/recovery.ts'
import { emptyState, STORAGE_KEY } from '../src/lib/storage.ts'

const first = `${STORAGE_KEY}:unreadable`
const text = '  {"unfinished": "café 🌱"\r\n'
const ready = { ...emptyState(), ready: true }

function storage(items: Record<string, string>): Storage {
  const data = new Map(Object.entries(items))
  return {
    get length() { return data.size },
    key: (i) => [...data.keys()][i] ?? null,
    getItem: (key) => data.get(key) ?? null,
    setItem: (key, value) => data.set(key, value),
    removeItem: (key) => data.delete(key),
    clear: () => data.clear(),
  }
}

test('setup and a restart leave the original text untouched', () => {
  const store = storage({ [STORAGE_KEY]: text })
  assert.equal(readSaved(store), null)
  assert.equal(readSaved(store), null)
  store.setItem(STORAGE_KEY, JSON.stringify(ready))
  assert.deepEqual(readSaved(store), ready)
  assert.deepEqual(oldCopies(store), [{ key: first, text }])
})

test('keeps the old single copy without duplicating it or replacing it on the next failure', () => {
  const store = storage({ [first]: text, [STORAGE_KEY]: text })
  readSaved(store)
  store.setItem(STORAGE_KEY, '{}')
  readSaved(store)
  store.setItem(STORAGE_KEY, '')
  readSaved(store)
  assert.deepEqual(oldCopies(store).map((copy) => copy.text), [text, '{}', ''])
})

test('a new copy comes after the remaining ones when an older copy is removed', () => {
  const store = storage({ [first + ':1']: text, [STORAGE_KEY]: 'later' })
  readSaved(store)
  assert.deepEqual(oldCopies(store).map((copy) => copy.text), [text, 'later'])
})

test('if storage is full, the original stays available and setting it aside can be retried', () => {
  const store = storage({ [first]: 'earlier', [STORAGE_KEY]: text })
  const write = store.setItem
  store.setItem = () => { throw new Error('Full') }
  assert.throws(() => readSaved(store), /Full/)
  assert.equal(store.getItem(STORAGE_KEY), text)
  assert.deepEqual(oldCopies(store).map((copy) => copy.text), ['earlier', text])
  store.setItem = write
  readSaved(store)
  assert.equal(store.getItem(STORAGE_KEY), null)
  assert.deepEqual(oldCopies(store).map((copy) => copy.text), ['earlier', text])
})

test('erasing data removes every old copy but leaves other keys alone', () => {
  const store = storage({ [first]: text, [first + ':3']: '}', [STORAGE_KEY]: '{}', 'health-tracker:books:v1': '[]' })
  eraseData(store)
  assert.equal(store.length, 1)
  assert.equal(store.getItem('health-tracker:books:v1'), '[]')
})
