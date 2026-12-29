import { useState } from 'react'
import { parseAmount, PRESETS, unclearAmount, UNIT_LABEL } from '../lib/catalog.ts'
import { useBack } from '../lib/back.ts'
import type { Day } from '../lib/dates.ts'
import { emptyState } from '../lib/storage.ts'
import type { AppState, Goal, Unit } from '../lib/types.ts'
import { DayPicker } from './Fields.tsx'
import { GoalForm } from './GoalForm.tsx'
import { Figure } from './Icon.tsx'
import { OldData } from './OldData.tsx'
import { RestoreButton } from './Restore.tsx'

interface Row {
  on: boolean
  unit: Unit
  level: string
}

export function Setup({ today, onDone }: { today: Day; onDone: (state: AppState) => void }) {
  const [step, setStep] = useState(0)
  const [rows, setRows] = useState<Record<string, Row>>(() =>
    Object.fromEntries(
      PRESETS.map((p) => [p.id, { on: ['pushups', 'squats', 'situps', 'walking'].includes(p.id), unit: p.unit, level: String(p.level) }]),
    ),
  )
  const [days, setDays] = useState(emptyState().activeDays)
  const [error, setError] = useState('')
  const change = (id: string, part: Partial<Row>) => setRows((r) => ({ ...r, [id]: { ...r[id], ...part } }))

  const chosen = PRESETS.filter((p) => rows[p.id].on)
  const draft: AppState = {
    ...emptyState(),
    activeDays: days,
    exercises: chosen.map((p) => ({
      id: p.id,
      name: p.name,
      unit: rows[p.id].unit,
      level: parseAmount(rows[p.id].level, rows[p.id].unit) ?? p.level,
      removed: false,
    })),
  }
  const finish = (goals: Goal[]) =>
    onDone({
      ...draft,
      ready: true,
      goals,
      weights: goals.flatMap((g) => (g.type === 'body' ? [{ day: today, kg: g.startKg }] : [])),
    })
  const go = (n: number) => {
    setError('')
    setStep(n)
    document.querySelector('main')?.scrollTo(0, 0)
  }
  useBack(() => go(step - 1), step > 0)

  return (
    <main className="page setup">
      <p className="hint">Step {step + 1} of 3</p>
      {step === 0 && (
        <>
          <OldData />
          <h1>What do you like to do?</h1>
          <p>Pick your exercises and enter what you can comfortably do in a day now. You can change them later.</p>
          <ul className="rows">
            {PRESETS.map((p) => {
              const row = rows[p.id]
              return (
                <li key={p.id} className={row.on ? 'on' : ''}>
                  <label className="pick">
                    <input type="checkbox" checked={row.on} onChange={() => change(p.id, { on: !row.on })} />
                    <Figure id={p.id} />
                    <span>{p.name}</span>
                  </label>
                  {row.on && (
                    <div className="level">
                      <input
                        aria-label={`${p.name}: ${UNIT_LABEL[row.unit]} you can do now`}
                        inputMode={row.unit === 'reps' ? 'numeric' : 'decimal'}
                        autoComplete="off"
                        value={row.level}
                        onChange={(e) => change(p.id, { level: e.target.value })}
                      />
                      {p.timed ? (
                        <select
                          aria-label={`${p.name}: counted in`}
                          value={row.unit}
                          onChange={(e) => {
                            const unit = e.target.value as Unit
                            change(p.id, { unit, level: unit === 'min' ? '15' : String(p.level) })
                          }}
                        >
                          <option value="km">km</option>
                          <option value="min">min</option>
                        </select>
                      ) : (
                        <span>{UNIT_LABEL[row.unit]}</span>
                      )}
                    </div>
                  )}
                </li>
              )
            })}
          </ul>
          {error && <p className="error" role="alert">{error}</p>}
          <button
            type="button"
            className="primary"
            onClick={() => {
              const bad = chosen.find((p) => !parseAmount(rows[p.id].level, rows[p.id].unit))
              if (!chosen.length) setError('Pick at least one exercise.')
              else if (bad) {
                const unclear = unclearAmount(rows[bad.id].level, rows[bad.id].unit)
                setError(unclear ? `${bad.name}: ${unclear}` : `Enter a number for ${bad.name}.`)
              } else go(1)
            }}
          >
            Next
          </button>
          <RestoreButton onRestore={onDone} />
        </>
      )}
      {step === 1 && (
        <>
          <h1>Which days are free?</h1>
          <p>You get targets on these days. The others are rest days, when your hiker camps and nothing is lost.</p>
          <DayPicker days={days} onChange={setDays} />
          <div className="actions">
            <button type="button" className="secondary" onClick={() => go(0)}>Back</button>
            <button type="button" className="primary" onClick={() => go(2)}>Next</button>
          </div>
        </>
      )}
      {step === 2 && (
        <>
          <h1>Set your first goal</h1>
          <p>You can add more goals at any time.</p>
          <GoalForm state={draft} today={today} onSave={(g) => finish([g])} saveLabel="Start the climb" />
          <div className="actions">
            <button type="button" className="secondary" onClick={() => go(1)}>Back</button>
            <button type="button" className="secondary" onClick={() => finish([])}>Skip for now</button>
          </div>
        </>
      )}
    </main>
  )
}
