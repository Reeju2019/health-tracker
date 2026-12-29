import { useState } from 'react'
import { amountError, newId, parseAmount, UNIT_LABEL } from '../lib/catalog.ts'
import { addDays, daysBetween, type Day, formatDay, isDay } from '../lib/dates.ts'
import { bestDay, forecast, latestWeight, replan } from '../lib/engine.ts'
import type { AppState, Goal } from '../lib/types.ts'
import { Choices, NumberField } from './Fields.tsx'

const TYPES: { value: Goal['type']; label: string; hint: string }[] = [
  { value: 'exercise', label: 'Get stronger', hint: 'Reach an amount in one day, such as 50 push-ups.' },
  { value: 'volume', label: 'Reach a total', hint: 'Add up to a total by a date, such as 60 km.' },
  { value: 'consistency', label: 'Build a habit', hint: 'Be active a set number of days each week. Targets stay small.' },
  { value: 'body', label: 'Body weight', hint: 'Work towards a weight, with steady exercise in support.' },
]

export function GoalForm(props: { state: AppState; today: Day; onSave: (goal: Goal) => void; saveLabel: string }) {
  const { state, today } = props
  // The owner's own exercises first: a PDF can bring many more.
  const exercises = state.exercises.filter((e) => !e.removed).sort((a, b) => Number(a.program ?? false) - Number(b.program ?? false))
  const own = exercises.filter((e) => !e.program)
  const activeCount = state.activeDays.filter(Boolean).length
  const [type, setType] = useState<Goal['type']>('exercise')
  const [exerciseId, setExerciseId] = useState(exercises[0]?.id ?? '')
  const [target, setTarget] = useState('')
  const [by, setBy] = useState(addDays(today, 56))
  const [perWeek, setPerWeek] = useState(Math.min(3, activeCount))
  const [picked, setPicked] = useState<string[]>(own.map((e) => e.id))
  const [startKg, setStartKg] = useState(String(latestWeight(state) ?? ''))
  const [targetKg, setTargetKg] = useState('')
  const [tried, setTried] = useState(false)
  const [id] = useState(newId)

  const ex = exercises.find((e) => e.id === exerciseId)
  const unit = ex?.unit ?? 'reps'
  const levelOf = (eid: string) =>
    Math.max(exercises.find((e) => e.id === eid)?.level ?? 1, bestDay(state, eid, addDays(today, -14)))
  const levels = Object.fromEntries(picked.map((p) => [p, levelOf(p)]))
  const dated = type !== 'consistency'

  function build(): Goal | string {
    if (dated && (!isDay(by) || by <= today)) return 'Choose a date after today.'
    if (dated && daysBetween(today, by) > 365 * 3) return 'Choose a date within three years.'
    if (type === 'exercise' || type === 'volume') {
      const amount = parseAmount(target, unit)
      if (!ex) return 'Choose an exercise.'
      if (!amount) return amountError(target, unit) ?? (unit === 'reps' ? 'Enter a whole number for the target.' : 'Enter a number for the target.')
      const from = levelOf(ex.id)
      if (type === 'exercise' && amount <= from) return `You can already do about ${from} ${UNIT_LABEL[unit]}. Aim a little higher.`
      return { id, type, start: today, exerciseId: ex.id, target: amount, from, by, push: false }
    }
    if (!picked.length && !state.program) return 'Choose at least one exercise.'
    if (type === 'consistency') return { id, type, start: today, daysPerWeek: perWeek, exercises: levels }
    const a = parseAmount(startKg)
    const b = parseAmount(targetKg)
    if (!a || !b) {
      const startError = amountError(startKg)
      if (startError) return `Weight now – ${startError}`
      const targetError = amountError(targetKg)
      if (targetError) return `Target weight – ${targetError}`
      return 'Enter your weight now and your target weight.'
    }
    if (a === b) return 'Choose a target that differs from your weight now.'
    return { id, type, start: today, startKg: a, targetKg: b, by, exercises: levels }
  }

  const goal = build()
  let preview: string | null = null
  if (typeof goal !== 'string') {
    const next = replan({ ...state, ready: true, goals: [...state.goals, goal] }, today)
    const parts: string[] = []
    if (goal.type === 'exercise' || goal.type === 'volume') {
      const first = next.plans[today].tracks[`${goal.id}:${goal.exerciseId}`]
      if (first !== undefined) {
        parts.push(`Your first target is about ${unit === 'km' ? first.toFixed(1) : Math.max(1, Math.round(first))} ${UNIT_LABEL[unit]}.`)
      }
      const end = forecast(next, goal, today)
      if (end && end > goal.by) parts.push(`At a gentle pace you would get there around ${formatDay(end)}. You can keep your date and decide later.`)
      else if (end) parts.push(`At a gentle pace you should get there by ${formatDay(goal.by)}.`)
      else parts.push('This is a very long climb at a gentle pace. A smaller target may feel better.')
    } else if (goal.type === 'body') {
      const weekly = Math.abs(goal.targetKg - goal.startKg) / (daysBetween(today, goal.by) / 7)
      if (weekly > 1) parts.push(`That is about ${weekly.toFixed(1)} kg a week, which is fast. A later date is gentler.`)
    }
    preview = parts.join(' ') || null
  }

  return (
    <form
      className="stack"
      onSubmit={(e) => {
        e.preventDefault()
        setTried(true)
        if (typeof goal !== 'string') props.onSave(goal)
      }}
    >
      <Choices legend="Kind of goal" name={`type-${id}`} value={type} options={TYPES} onChange={setType} />
      <p className="hint">{TYPES.find((t) => t.value === type)!.hint}</p>

      {(type === 'exercise' || type === 'volume') && (
        <>
          {exercises.length > 12 ? (
            <div className="field">
              <label htmlFor="goal-exercise">Exercise</label>
              <select id="goal-exercise" value={exerciseId} onChange={(e) => setExerciseId(e.target.value)}>
                {exercises.map((e) => <option key={e.id} value={e.id}>{e.name}</option>)}
              </select>
            </div>
          ) : (
            <Choices
              legend="Exercise"
              name={`exercise-${id}`}
              value={exerciseId}
              options={exercises.map((e) => ({ value: e.id, label: e.name }))}
              onChange={setExerciseId}
            />
          )}
          <NumberField
            id="goal-target"
            label={type === 'exercise' ? 'Amount to reach in one day' : 'Total to reach'}
            value={target}
            onChange={setTarget}
            suffix={UNIT_LABEL[unit]}
            whole={unit === 'reps'}
          />
        </>
      )}
      {type === 'body' && (
        <div className="pair">
          <NumberField id="goal-start-kg" label="Weight now" value={startKg} onChange={setStartKg} suffix="kg" />
          <NumberField id="goal-target-kg" label="Target weight" value={targetKg} onChange={setTargetKg} suffix="kg" />
        </div>
      )}
      {type === 'consistency' && (
        <Choices
          legend="Days a week"
          name={`week-${id}`}
          value={perWeek}
          options={Array.from({ length: activeCount }, (_, i) => ({ value: i + 1, label: i + 1 }))}
          onChange={setPerWeek}
        />
      )}
      {(type === 'consistency' || type === 'body') && state.program && (
        <p className="note">The exercises of {state.program.title} count for this goal. Without that plan, {own.length ? 'your other exercises do' : 'the ones the app starts with do'}.</p>
      )}
      {(type === 'consistency' || type === 'body') && !state.program && (
        <fieldset className="choices">
          <legend>Exercises that count</legend>
          <div>
            {own.map((e) => (
              <label key={e.id}>
                <input
                  type="checkbox"
                  checked={picked.includes(e.id)}
                  onChange={() => setPicked(picked.includes(e.id) ? picked.filter((p) => p !== e.id) : [...picked, e.id])}
                />
                <span>{e.name}</span>
              </label>
            ))}
          </div>
        </fieldset>
      )}
      {dated && (
        <div className="field">
          <label htmlFor="goal-by">Reach it by</label>
          <input id="goal-by" type="date" min={addDays(today, 1)} value={by} onChange={(e) => setBy(e.target.value)} />
        </div>
      )}
      {preview && <p className="note">{preview}</p>}
      {tried && typeof goal === 'string' && <p className="error" role="alert">{goal}</p>}
      <button className="primary" type="submit">{props.saveLabel}</button>
    </form>
  )
}
