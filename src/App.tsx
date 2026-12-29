import { lazy, Suspense, useState } from 'react'
import { Books } from './components/Books.tsx'
import { Goals } from './components/Goals.tsx'
import { Line } from './components/Icon.tsx'
import { Settings } from './components/Settings.tsx'
import { Setup } from './components/Setup.tsx'
import { Today } from './components/Today.tsx'
import { useBack } from './lib/back.ts'
import type { Book } from './lib/books.ts'
import { useBooks } from './lib/useBooks.ts'
import { useStore } from './lib/useStore.ts'

const Reader = lazy(() => import('./components/Reader.tsx'))

const TABS = [
  { id: 'today', label: 'Today' },
  { id: 'goals', label: 'Goals' },
  { id: 'books', label: 'PDFs' },
  { id: 'setup', label: 'Setup' },
] as const

export default function App() {
  const { state, today, update, problem } = useStore()
  const [tab, setTab] = useState<(typeof TABS)[number]['id']>('today')
  const [adding, setAdding] = useState(false)
  const library = useBooks()
  const [reading, setReading] = useState<Book | null>(null)
  useBack(() => setTab('today'), state.ready && tab !== 'today')

  const warning = problem && (
    <p className="banner" role="alert">
      The phone is not letting the app save. New activity will be lost when you close it.
    </p>
  )

  if (!state.ready) {
    return (
      <div className="app">
        {warning}
        <Setup
          today={today}
          library={library}
          onDone={(next) => {
            update(() => next)
            setTab('today')
          }}
        />
      </div>
    )
  }

  if (reading) {
    return (
      <Suspense fallback={<div className="reader" />}>
        <Reader book={reading} onPage={library.setPage} onClose={() => setReading(null)} />
      </Suspense>
    )
  }

  return (
    <div className="app">
      {warning}
      {tab === 'today' && (
        <Today
          state={state}
          today={today}
          update={update}
          onAddGoal={() => {
            setTab('goals')
            setAdding(true)
          }}
        />
      )}
      {tab === 'goals' && <Goals state={state} today={today} update={update} adding={adding} setAdding={setAdding} />}
      {tab === 'books' && <Books library={library} state={state} update={update} onOpen={setReading} onToday={() => setTab('today')} />}
      {tab === 'setup' && <Settings state={state} today={today} update={update} />}
      <nav aria-label="Main">
        {TABS.map((t) => (
          <button key={t.id} type="button" aria-current={tab === t.id ? 'page' : undefined} onClick={() => setTab(t.id)}>
            <Line name={t.id} />
            {t.label}
          </button>
        ))}
      </nav>
    </div>
  )
}
