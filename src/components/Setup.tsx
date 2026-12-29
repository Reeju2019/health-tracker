import { useRef, useState } from 'react'
import { amountError, DEFAULTS, newId, parseAmount, PRESETS, UNIT_LABEL } from '../lib/catalog.ts'
import { useBack } from '../lib/back.ts'
import type { Book } from '../lib/books.ts'
import type { Day } from '../lib/dates.ts'
import { type Choice, planSize, startProgram } from '../lib/program.ts'
import { emptyState } from '../lib/storage.ts'
import type { AppState, Goal, Unit } from '../lib/types.ts'
import { type Library, nothingFound, type Search } from '../lib/useBooks.ts'
import { SearchBar } from './Books.tsx'
import { DayPicker } from './Fields.tsx'
import { GoalForm } from './GoalForm.tsx'
import { Figure } from './Icon.tsx'
import { OldData } from './OldData.tsx'
import { ProgramSheet } from './ProgramSheet.tsx'
import { RestoreButton } from './Restore.tsx'

interface Row {
  on: boolean
  unit: Unit
  level: string
}

/** A training plan that was chosen before the setup is finished. */
type Chosen = Choice & { book: Book; id: string }

export function Setup({ today, library, onDone }: { today: Day; library: Library; onDone: (state: AppState) => void }) {
  const [step, setStep] = useState(0)
  const [rows, setRows] = useState<Record<string, Row>>(() =>
    Object.fromEntries(
      PRESETS.map((p) => [p.id, { on: DEFAULTS.includes(p.id), unit: p.unit, level: String(p.level) }]),
    ),
  )
  const [days, setDays] = useState(emptyState().activeDays)
  const [error, setError] = useState('')
  const [plan, setPlan] = useState<Chosen | null>(null)
  const change = (id: string, part: Partial<Row>) => setRows((r) => ({ ...r, [id]: { ...r[id], ...part } }))

  const chosen = PRESETS.filter((p) => rows[p.id].on)
  const base: AppState = {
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
  const draft = plan ? startProgram(base, plan.book, plan, plan.id, today) : base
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
          <PlanChoice
            library={library}
            plan={plan}
            onChange={(next) => {
              // The plan replaces the usual exercises, and they come back without it.
              const on = (id: string) => (next ? !!plan && rows[id].on : DEFAULTS.includes(id))
              setRows((r) => Object.fromEntries(Object.entries(r).map(([id, row]) => [id, { ...row, on: on(id) }])))
              setPlan(next)
              setError('')
            }}
          />
          <p>{plan ? 'Pick more exercises if you like' : 'Pick your exercises'} and enter what you can comfortably do in a day now. You can change them later.</p>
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
              if (!chosen.length && !plan) setError('Pick at least one exercise.')
              else if (bad) {
                const message = amountError(rows[bad.id].level, rows[bad.id].unit)
                setError(message ? `${bad.name}: ${message}` : `Enter a number for ${bad.name}.`)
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
          <h1>{plan ? 'Add a goal of your own' : 'Set your first goal'}</h1>
          <p>{plan ? `${plan.book.title} already gives you daily targets, so this is up to you.` : 'You can add more goals at any time.'}</p>
          {plan && <button type="button" className="primary" onClick={() => finish([])}>Start the climb</button>}
          <GoalForm state={draft} today={today} onSave={(g) => finish([g])} saveLabel={plan ? 'Start with this goal too' : 'Start the climb'} />
          <div className="actions">
            <button type="button" className="secondary" onClick={() => go(1)}>Back</button>
            {!plan && <button type="button" className="secondary" onClick={() => finish([])}>Skip for now</button>}
          </div>
        </>
      )}
    </main>
  )
}

/** Offers to take the exercises from a PDF instead of picking them. */
function PlanChoice({ library, plan, onChange }: { library: Library; plan: Chosen | null; onChange: (plan: Chosen | null) => void }) {
  const input = useRef<HTMLInputElement>(null)
  const [looking, setLooking] = useState<Search | null>(null)
  const [none, setNone] = useState('')
  const busy = !!library.adding || !!library.searching
  const look = async (book: Book) => {
    setNone('')
    const result = await library.search(book)
    if (!result) return
    library.forget(book.id)
    if (result.found.parts.length) setLooking(result)
    else setNone(nothingFound(result))
  }
  if (plan) {
    return (
      <div className="note">
        <p><strong>{plan.book.title}</strong>: {planSize(plan.part)}.</p>
        <div className="actions">
          <button type="button" className="secondary" onClick={() => onChange(null)}>Do not use this plan</button>
        </div>
      </div>
    )
  }
  return (
    <section className="note">
      <h2>Do you train with a PDF?</h2>
      <p>The app can take the exercises, sets and reps from it. Without a PDF, pick your exercises below.</p>
      <input
        ref={input}
        type="file"
        accept="application/pdf"
        hidden
        onChange={(e) => {
          const files = [...(e.target.files ?? [])]
          e.target.value = ''
          void library.add(files).then(([book]) => book && look(book))
        }}
      />
      <div className="actions">
        {library.books.slice(0, 6).map((b) => (
          <button key={b.id} type="button" className="secondary" disabled={busy} onClick={() => void look(b)}>Use {b.title}</button>
        ))}
        <button type="button" className="secondary" disabled={busy} onClick={() => input.current?.click()}>Choose a PDF</button>
      </div>
      <SearchBar library={library} />
      {none && <p role="status">{none}</p>}
      {library.problems.map((p) => <p key={p} className="error" role="alert">{p}</p>)}
      {looking && (
        <ProgramSheet
          title={looking.book.title}
          parts={looking.found.parts}
          unread={looking.found.unread}
          saveLabel="Use this plan"
          onSave={(choice) => {
            onChange({ ...choice, book: looking.book, id: newId() })
            setLooking(null)
          }}
          onClose={() => setLooking(null)}
        />
      )}
    </section>
  )
}
