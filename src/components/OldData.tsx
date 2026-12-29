import { useState } from 'react'
import { saveOldData } from '../lib/backup.ts'
import { oldCopies, type OldCopy } from '../lib/recovery.ts'
import { Dialog } from './Dialog.tsx'

function readCopies() {
  try {
    return oldCopies(localStorage)
  } catch {
    return []
  }
}

export function OldData({ onRemove }: { onRemove?: () => void }) {
  const [copies, setCopies] = useState(readCopies)
  const [removing, setRemoving] = useState<OldCopy | null>(null)
  const [message, setMessage] = useState('')
  if (!copies.length) return null

  const remove = (copy: OldCopy) => {
    try {
      // Setup in another tab may already have replaced the original.
      if (localStorage.getItem(copy.key) === copy.text) {
        localStorage.removeItem(copy.key)
        onRemove?.()
      }
      setCopies(readCopies())
      setMessage('')
    } catch {
      setMessage('The copy could not be removed.')
    }
    setRemoving(null)
  }

  return (
    <section className="note">
      <h2>The app could not read some old data.</h2>
      <p>You can save the old text here or load a backup below. Keep these files private.</p>
      {copies.map((copy, i) => (
        <div className="actions" key={copy.key}>
          <button
            type="button"
            className="secondary"
            onClick={() => saveOldData(copy.text).then(setMessage, () => setMessage('No file was saved. Try again.'))}
          >
            {copies.length === 1 ? 'Save the old data as a file' : `Save copy ${i + 1}`}
          </button>
          <button type="button" className="link" onClick={() => setRemoving(copy)}>
            {copies.length === 1 ? 'Remove old data' : `Remove copy ${i + 1}`}
          </button>
        </div>
      ))}
      {message && <p role="status">{message}</p>}
      {removing && (
        <Dialog title="Remove this copy?" onClose={() => setRemoving(null)}>
          <p>This removes the old text from the app. Only a file you saved will remain.</p>
          <button type="button" className="secondary" onClick={() => setRemoving(null)}>Keep it</button>
          <button type="button" className="danger" onClick={() => remove(removing)}>Remove this copy</button>
        </Dialog>
      )}
    </section>
  )
}
