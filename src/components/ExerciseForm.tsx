import { useState } from 'react'
import { amountError, newId, parseAmount } from '../lib/catalog.ts'
import type { Exercise, Unit } from '../lib/types.ts'
import { Choices, NumberField } from './Fields.tsx'

/** Add an exercise that is not in the starting list. */
export function ExerciseForm({ taken, onSave }: { taken: string[]; onSave: (exercise: Exercise) => void }) {
  const [name, setName] = useState('')
  const [unit, setUnit] = useState<Unit>('reps')
  const [level, setLevel] = useState('')
  const [error, setError] = useState('')
  return (
    <form
      className="stack"
      onSubmit={(e) => {
        e.preventDefault()
        const clean = name.trim()
        const amount = parseAmount(level, unit)
        if (!clean) setError('Give the exercise a name.')
        else if (taken.some((t) => t.toLowerCase() === clean.toLowerCase())) setError('You already have an exercise with that name.')
        else if (!amount) setError(amountError(level, unit) ?? 'Enter how much you can do now.')
        else onSave({ id: newId(), name: clean, unit, level: amount, removed: false })
      }}
    >
      <div className="field">
        <label htmlFor="exercise-name">Name</label>
        <input id="exercise-name" type="text" maxLength={30} autoComplete="off" value={name} onChange={(e) => setName(e.target.value)} />
      </div>
      <Choices
        legend="Counted in"
        name="exercise-unit"
        value={unit}
        options={[
          { value: 'reps', label: 'Reps' },
          { value: 'km', label: 'Kilometres' },
          { value: 'min', label: 'Minutes' },
        ]}
        onChange={setUnit}
      />
      <NumberField id="exercise-level" label="What you can comfortably do in a day now" value={level} onChange={setLevel} suffix={unit} whole={unit === 'reps'} />
      {error && <p className="error" role="alert">{error}</p>}
      <button className="primary" type="submit">Add exercise</button>
    </form>
  )
}
