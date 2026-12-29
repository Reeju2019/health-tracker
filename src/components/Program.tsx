import { useState } from 'react'
import type { Day } from '../lib/dates.ts'
import { trainingIndex } from '../lib/engine.ts'
import { changeProgram, dayName, exerciseKey, programPart, stopProgram } from '../lib/program.ts'
import type { AppState } from '../lib/types.ts'
import type { Update } from '../lib/useStore.ts'
import { ProgramSheet } from './ProgramSheet.tsx'

/** The training plan in use, with everything that can be changed about it. */
export function Program({ state, today, update }: { state: AppState; today: Day; update: Update }) {
  const [open, setOpen] = useState(false)
  const { program } = state
  if (!program) return null
  const index = trainingIndex(state, today)
  const part = programPart(state)
  const push = (on: boolean) => update((s, now) => changeProgram(s, { push: on }, now))
  return (
    <section className="goal">
      <h2>Training plan</h2>
      <p>
        <strong>{program.title}</strong>
        <br />
        {index === null
          ? 'Every exercise of this plan is left out.'
          : `${state.plans[today]?.rest ? 'Next' : 'Today'}: ${dayName(program.days[index])}, training day ${index + 1} of ${program.days.length}.`}
      </p>
      {program.push ? (
        <p>
          Pushing harder: targets may rise above what the PDF asks for.{' '}
          <button type="button" className="link" onClick={() => push(false)}>Stay within the PDF</button>
        </p>
      ) : (
        <p className="hint">Targets move within what the PDF asks for, as you meet or miss them.</p>
      )}
      <div className="actions">
        <button type="button" className="secondary" onClick={() => setOpen(true)}>Open the plan</button>
        {!program.push && <button type="button" className="secondary" onClick={() => push(true)}>Push harder</button>}
      </div>
      {open && (
        <ProgramSheet
          title={program.title}
          parts={[part]}
          off={program.days.flatMap((d, i) => d.items.flatMap((item, n) => (program.off.includes(item.exerciseId) ? exerciseKey(part.days[i].items[n]) : [])))}
          first={index ?? 0}
          saveLabel="Save"
          onSave={({ off, first }) => {
            const ids = new Set(program.days.flatMap((d, i) => d.items.flatMap((item, n) => (off.includes(exerciseKey(part.days[i].items[n])) ? item.exerciseId : []))))
            update((s, now) => changeProgram(s, { off: [...ids], first }, now))
            setOpen(false)
          }}
          onStop={() => {
            update((s, now) => stopProgram(s, now))
            setOpen(false)
          }}
          onClose={() => setOpen(false)}
        />
      )}
    </section>
  )
}
