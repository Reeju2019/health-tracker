import { useRef, useState } from 'react'
import type { Book } from '../lib/books.ts'
import { newId } from '../lib/catalog.ts'
import { planSize, startProgram, stopProgram } from '../lib/program.ts'
import type { AppState } from '../lib/types.ts'
import { type Library, nothingFound, type Search } from '../lib/useBooks.ts'
import type { Update } from '../lib/useStore.ts'
import { Dialog } from './Dialog.tsx'
import { Line } from './Icon.tsx'
import { ProgramSheet } from './ProgramSheet.tsx'

const sizeText = (bytes: number) => (bytes < 1e6 ? `${Math.max(1, Math.round(bytes / 1e3))} KB` : `${(bytes / 1e6).toFixed(bytes < 1e7 ? 1 : 0)} MB`)

export function SearchBar({ library }: { library: Library }) {
  const { adding, searching } = library
  const now = adding ?? searching
  if (!now) return null
  return (
    <div className="note" role="status">
      <p>{adding ? 'Adding' : 'Looking for exercises in'} {now.title}</p>
      <div className="bar"><i style={{ width: `${Math.round(now.part * 100)}%` }} /></div>
    </div>
  )
}

export function Books(props: { library: Library; state: AppState; update: Update; onOpen: (book: Book) => void; onToday: () => void }) {
  const { library, state, update, onOpen } = props
  const input = useRef<HTMLInputElement>(null)
  const [removing, setRemoving] = useState<Book | null>(null)
  const [looking, setLooking] = useState<Search | null>(null)
  const { books, adding, problems } = library
  const inUse = state.program?.bookId
  return (
    <main className="page">
      <h1>PDFs</h1>
      {!books.length && !adding && <p>Add your training and nutrition PDFs. They are copied into the app and open without internet. If a PDF has a training plan, its exercises can become your daily targets.</p>}
      <input
        ref={input}
        type="file"
        accept="application/pdf"
        multiple
        hidden
        onChange={(e) => {
          const files = [...(e.target.files ?? [])]
          e.target.value = ''
          void library.add(files).then((added) => added.forEach((b) => void library.search(b)))
        }}
      />
      <button type="button" className="primary" disabled={!!adding} onClick={() => input.current?.click()}>
        Add PDFs
      </button>
      <SearchBar library={library} />
      {problems.map((p) => <p key={p} className="error" role="alert">{p}</p>)}
      {library.searches.map((s) => (
        <div key={s.book.id} className="note" role="status">
          {s.found.parts.length ? (
            <p><strong>{s.book.title}</strong> has a training plan: {s.found.parts.length > 1 ? `${s.found.parts.length} versions to choose from` : planSize(s.found.parts[0])}.</p>
          ) : (
            <p>{nothingFound(s)}</p>
          )}
          <div className="actions">
            <button type="button" className="secondary" onClick={() => library.forget(s.book.id)}>{s.found.parts.length ? 'Not now' : 'OK'}</button>
            {s.found.parts.length > 0 && <button type="button" className="primary" onClick={() => setLooking(s)}>See the plan</button>}
          </div>
        </div>
      ))}
      <ul className="rows">
        {books.map((b) => (
          <li key={b.id} className="book">
            <button type="button" className="pick" onClick={() => onOpen(b)}>
              {b.cover ? <img src={b.cover} alt="" /> : <Line name="books" />}
              <span>
                <strong>{b.title}</strong>
                <small>{b.lastPage > 1 ? `Page ${b.lastPage} of ${b.pages}` : `${b.pages} ${b.pages === 1 ? 'page' : 'pages'}`}, {sizeText(b.size)}</small>
              </span>
            </button>
            {inUse === b.id ? (
              <small className="used">In use</small>
            ) : (
              <button type="button" className="plain" disabled={!!library.searching} aria-label={`Find exercises in ${b.title}`} onClick={() => void library.search(b).then((s) => s?.found.parts.length && setLooking(s))}>
                Exercises
              </button>
            )}
            <button type="button" className="icon-button" aria-label={`Remove ${b.title}`} onClick={() => setRemoving(b)}>
              <Line name="close" size={20} />
            </button>
          </li>
        ))}
      </ul>
      {looking && (
        <ProgramSheet
          title={looking.book.title}
          parts={looking.found.parts}
          unread={looking.found.unread}
          saveLabel={state.program ? 'Use this plan instead' : 'Use this plan'}
          onSave={(choice) => {
            const id = newId()
            update((s, now) => startProgram(s, looking.book, choice, id, now))
            library.forget(looking.book.id)
            setLooking(null)
            props.onToday()
          }}
          onClose={() => setLooking(null)}
        />
      )}
      {removing && (
        <Dialog title="Remove this PDF?" onClose={() => setRemoving(null)}>
          <p>{removing.title} will be removed from the app. Your original file stays where it is.{inUse === removing.id && ' Your training plan comes from it, so your goals go back to your other exercises. What you logged stays.'}</p>
          <div className="actions">
            <button type="button" className="secondary" onClick={() => setRemoving(null)}>Keep it</button>
            <button
              type="button"
              className="danger"
              onClick={() => {
                if (inUse === removing.id) update((s, now) => stopProgram(s, now))
                library.remove(removing.id)
                setRemoving(null)
              }}
            >
              Remove
            </button>
          </div>
        </Dialog>
      )}
    </main>
  )
}
