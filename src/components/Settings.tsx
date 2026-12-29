import { useState } from 'react'
import { amountError, parseAmount, PRESETS, UNIT_LABEL } from '../lib/catalog.ts'
import { saveBackup } from '../lib/backup.ts'
import type { Day } from '../lib/dates.ts'
import { goalExercises, replan } from '../lib/engine.ts'
import { eraseData } from '../lib/recovery.ts'
import { emptyState } from '../lib/storage.ts'
import type { AppState, Exercise } from '../lib/types.ts'
import type { Update } from '../lib/useStore.ts'
import { Dialog } from './Dialog.tsx'
import { ExerciseForm } from './ExerciseForm.tsx'
import { DayPicker, NumberField } from './Fields.tsx'
import { TooFewDays } from './Goals.tsx'
import { Figure } from './Icon.tsx'
import { OldData } from './OldData.tsx'
import { Program } from './Program.tsx'
import { RestoreButton } from './Restore.tsx'

export function Settings({ state, today, update }: { state: AppState; today: Day; update: Update }) {
  const [editing, setEditing] = useState<Exercise | null>(null)
  const [adding, setAdding] = useState(false)
  const [erasing, setErasing] = useState(false)
  const [saved, setSaved] = useState('')
  const current = state.exercises.filter((e) => !e.removed && !e.program)
  const removed = state.exercises.filter((e) => e.removed)
  const unused = PRESETS.filter((p) => !state.exercises.some((e) => e.id === p.id))
  const setExercises = (f: (list: Exercise[]) => Exercise[]) => update((s, now) => replan({ ...s, exercises: f(s.exercises) }, now))
  const add = (e: Exercise) => setExercises((list) => [...list, e])

  return (
    <main className="page">
      <h1>Setup</h1>
      <Program state={state} today={today} update={update} />
      <section>
        <h2>{state.program ? 'Your other exercises' : 'Exercises'}</h2>
        <ul className="rows">
          {current.map((e) => (
            <li key={e.id} className="on">
              <button type="button" className="pick" onClick={() => setEditing(e)}>
                <Figure id={e.id} />
                <span>{e.name}</span>
                <small>{e.level} {UNIT_LABEL[e.unit]}</small>
              </button>
            </li>
          ))}
        </ul>
        {(removed.length > 0 || unused.length > 0) && (
          <>
            <h3>Add back or try</h3>
            <div className="chips">
              {removed.map((e) => (
                <button key={e.id} type="button" onClick={() => setExercises((list) => list.map((x) => (x.id === e.id ? { ...x, removed: false } : x)))}>
                  + {e.name}
                </button>
              ))}
              {unused.map((p) => (
                <button key={p.id} type="button" onClick={() => add({ id: p.id, name: p.name, unit: p.unit, level: p.level, removed: false })}>
                  + {p.name}
                </button>
              ))}
            </div>
          </>
        )}
        <button type="button" className="secondary" onClick={() => setAdding(true)}>Add your own exercise</button>
        <p className="hint">A new exercise gets targets once a goal uses it.{!state.program && ' To take exercises from a training PDF, add it under PDFs.'}</p>
      </section>
      <section>
        <DayPicker days={state.activeDays} onChange={(activeDays) => update((s, now) => replan({ ...s, activeDays }, now))} />
        <p className="hint">Other days are rest days.</p>
        {state.goals.map((g) => (
          <TooFewDays key={g.id} state={state} goal={g} update={update} />
        ))}
      </section>
      {/* Removing a copy can free enough room to save the new setup. */}
      <OldData onRemove={() => update((s) => ({ ...s }))} />
      <section>
        <h2>Backup</h2>
        <p>Your data is only on this phone. Removing the app erases it, so save a backup now and then. Backups do not include your PDFs.</p>
        <button type="button" className="secondary" onClick={() => saveBackup(state, today).then(setSaved, () => setSaved('No backup was saved.'))}>Save a backup file</button>
        {saved && <p role="status">{saved}</p>}
        <RestoreButton onRestore={(next) => update(() => next)} />
        {erasing ? (
          <div className="note">
            <p>Erase all goals, activity, weights and old copies from this phone? Only saved files will remain. Your PDFs stay.</p>
            <div className="actions">
              <button type="button" className="secondary" onClick={() => setErasing(false)}>Keep my data</button>
              <button
                type="button"
                className="danger"
                onClick={() => {
                  eraseData(localStorage)
                  update(() => emptyState())
                }}
              >
                Erase everything
              </button>
            </div>
          </div>
        ) : (
          <button type="button" className="link" onClick={() => setErasing(true)}>Erase all data</button>
        )}
      </section>
      {adding && (
        <Dialog title="New exercise" onClose={() => setAdding(false)}>
          <ExerciseForm
            taken={state.exercises.map((e) => e.name)}
            onSave={(e) => {
              add(e)
              setAdding(false)
            }}
          />
        </Dialog>
      )}
      {editing && <EditExercise exercise={editing} state={state} setExercises={setExercises} onClose={() => setEditing(null)} />}
    </main>
  )
}

function EditExercise(props: { exercise: Exercise; state: AppState; setExercises: (f: (list: Exercise[]) => Exercise[]) => void; onClose: () => void }) {
  const { exercise: e } = props
  const [level, setLevel] = useState(String(e.level))
  const [error, setError] = useState('')
  const used = props.state.goals.filter((g) => e.id in goalExercises(g)).length
  const change = (part: Partial<Exercise>) => {
    props.setExercises((list) => list.map((x) => (x.id === e.id ? { ...x, ...part } : x)))
    props.onClose()
  }
  return (
    <Dialog title={e.name} onClose={props.onClose}>
      <form
        className="stack"
        onSubmit={(ev) => {
          ev.preventDefault()
          const amount = parseAmount(level, e.unit)
          if (!amount) return setError(amountError(level, e.unit) ?? 'Enter how much you can do now.')
          change({ level: amount })
        }}
      >
        <NumberField id="edit-level" label="What you can comfortably do in a day now" value={level} onChange={setLevel} suffix={UNIT_LABEL[e.unit]} whole={e.unit === 'reps'} />
        <p className="hint">New goals start from this. Goals you already have keep adapting on their own.</p>
        {error && <p className="error" role="alert">{error}</p>}
        <button className="primary" type="submit">Save</button>
      </form>
      <p>
        Removing {e.name} keeps its history, and you can add it back.
        {used > 0 && ` ${used === 1 ? 'One goal uses' : `${used} goals use`} it and will stop asking for it.`}
      </p>
      <button type="button" className="danger" onClick={() => change({ removed: true })}>Remove exercise</button>
    </Dialog>
  )
}
