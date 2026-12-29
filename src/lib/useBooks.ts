import { useCallback, useEffect, useRef, useState } from 'react'
import { type Book, BOOKS_KEY, deleteFile, looksLikePdf, parseBooks, removeStrays, storeFile, titleOf } from './books.ts'
import { newId } from './catalog.ts'
import type { Found } from './findProgram.ts'

export interface Adding {
  title: string
  part: number
}

/** A PDF whose text was searched for a training plan. */
export interface Search {
  book: Book
  found: Found
}

/** Why a PDF gives no training plan. */
export const nothingFound = ({ book, found }: Search) =>
  found.hasText
    ? `No training plan was found in ${book.title}. The app looks for exercises with sets and reps, such as 3 x 10. You can still read the PDF.`
    : `${book.title} has no text that the app can read, so it is probably a scan. You can still read the PDF.`

const load = () => {
  try {
    return parseBooks(localStorage.getItem(BOOKS_KEY))
  } catch {
    return []
  }
}

export function useBooks() {
  const [books, setBooks] = useState(load)
  const [adding, setAdding] = useState<Adding | null>(null)
  const [problems, setProblems] = useState<string[]>([])
  const current = useRef(books)
  const busy = useRef(false)
  const [searching, setSearching] = useState<(Adding & { id: string }) | null>(null)
  const [searches, setSearches] = useState<Search[]>([])
  const queue = useRef<Promise<unknown>>(Promise.resolve())

  const change = useCallback((next: Book[]) => {
    localStorage.setItem(BOOKS_KEY, JSON.stringify(next))
    current.current = next
    setBooks(next)
  }, [])

  useEffect(() => {
    if (!busy.current) void removeStrays(current.current)
  }, [])

  /** Search one PDF after the other for a training plan. */
  const search = useCallback((book: Book): Promise<Search | null> => {
    const run = async () => {
      if (!current.current.some((b) => b.id === book.id)) return null
      setSearching({ id: book.id, title: book.title, part: 0 })
      try {
        const { searchPdf } = await import('./pdf.ts')
        const found = await searchPdf(book.id, book.size, (part) => setSearching({ id: book.id, title: book.title, part }))
        if (!current.current.some((b) => b.id === book.id)) return null
        const result = { book, found }
        setSearches((list) => [...list.filter((s) => s.book.id !== book.id), result])
        return result
      } catch {
        setProblems((list) => [...list, `${book.title} could not be searched for exercises. Try it again from the list.`])
        return null
      } finally {
        setSearching(null)
      }
    }
    const next = queue.current.then(run)
    queue.current = next
    return next
  }, [])

  const forget = (id: string) => setSearches((list) => list.filter((s) => s.book.id !== id))

  const add = async (files: File[]): Promise<Book[]> => {
    if (busy.current || !files.length) return []
    busy.current = true
    const added: Book[] = []
    const found: string[] = []
    setProblems([])
    for (const file of files) {
      const title = titleOf(file.name)
      const id = newId()
      setAdding({ title, part: 0 })
      try {
        if (!(await looksLikePdf(file))) {
          found.push(`${title} is not a PDF, so it was not added.`)
          continue
        }
        if (current.current.some((b) => b.title === title && b.size === file.size)) {
          found.push(`${title} is already here.`)
          continue
        }
        await storeFile(id, file, (part) => setAdding({ title, part }))
        const { drawCover, openPdf } = await import('./pdf.ts')
        const { doc, close } = await openPdf(id, file.size)
        try {
          const cover = await drawCover(doc).catch(() => '')
          const book = { id, title, size: file.size, pages: doc.numPages, lastPage: 1, cover }
          change([book, ...current.current])
          added.push(book)
        } finally {
          close()
        }
      } catch (e) {
        await deleteFile(id)
        const name = e instanceof Error ? e.name : ''
        found.push(
          name === 'PasswordException'
            ? `${title} is locked with a password. Add a copy without one.`
            : name === 'InvalidPDFException'
              ? `${title} is damaged and could not be opened.`
              : `${title} could not be added. Check that the phone has free space and try again.`,
        )
      }
    }
    setProblems(found)
    setAdding(null)
    busy.current = false
    return added
  }

  const remove = (id: string) => {
    change(current.current.filter((b) => b.id !== id))
    forget(id)
    void deleteFile(id)
  }

  const setPage = useCallback(
    (id: string, lastPage: number) => change(current.current.map((b) => (b.id === id ? { ...b, lastPage } : b))),
    [change],
  )

  return { books, adding, problems, add, remove, setPage, search, searching, searches, forget }
}

export type Library = ReturnType<typeof useBooks>
