import { useState } from 'react'
import { amountError, parseAmount, UNIT_LABEL } from '../lib/catalog.ts'
import { addDays, type Day, daysBetween, formatDay, weekStart } from '../lib/dates.ts'
import { bestDay, consistencyDays, dayProgress, followsProgram, forecast, goalExercises, goalReached, latestWeight, lowerToActiveDays, needsMoreDays, replan, stagesDone, totalBetween } from '../lib/engine.ts'
import type { AppState, BodyGoal, Goal } from '../lib/types.ts'
import type { Update } from '../lib/useStore.ts'
import { Dialog } from './Dialog.tsx'
import { NumberField } from './Fields.tsx'
import { GoalForm } from './GoalForm.tsx'
import { Program } from './Program.tsx'

export function Goals(props: { state: AppState; today: Day; update: Update; adding: boolean; setAdding: (on: boolean) => void }) {
  const { state, today, update } = props
  const canAdd = state.exercises.some((e) => !e.removed)
  return (
    <main className="page">
      <h1>Goals</h1>
      <Route state={state} today={today} />
      <Program state={state} today={today} update={update} />
      {!state.goals.length && <p>{state.program ? 'Your plan gives you targets. You can add a goal of your own to it.' : 'No goals yet. Add one and your daily targets start today.'}</p>}
      {state.goals.map((g) => (
        <GoalCard key={g.id} goal={g} state={state} today={today} update={update} />
      ))}
      {canAdd ? (
        <button type="button" className="primary" onClick={() => props.setAdding(true)}>Add a goal</button>
      ) : (
        <p className="note">Add an exercise in Setup first, then you can set a goal.</p>
      )}
      {props.adding && canAdd && (
        <Dialog title="New goal" onClose={() => props.setAdding(false)}>
          <GoalForm
            state={state}
            today={today}
            saveLabel="Add goal"
            onSave={(goal) => {
              update((s, now) =>
                replan(
                  {
                    ...s,
                    goals: [...s.goals, goal],
                    weights: goal.type === 'body' ? withWeight(s, now, goal.startKg) : s.weights,
                  },
                  now,
                ),
              )
              props.setAdding(false)
            }}
          />
        </Dialog>
      )}
    </main>
  )
}

/** Shown for a habit goal that asks for more days than are active, until one of the two changes. */
export function TooFewDays({ state, goal, update }: { state: AppState; goal: Goal; update: Update }) {
  if (!needsMoreDays(state, goal)) return null
  const count = state.activeDays.filter(Boolean).length
  const days = `${count} ${count === 1 ? 'day' : 'days'}`
  const names = state.program ? [state.program.title] : Object.keys(goal.exercises).map((id) => state.exercises.find((e) => e.id === id)?.name ?? 'Exercise')
  return (
    <div className="note" role="status">
      <p>
        Your goal of {goal.daysPerWeek} days a week ({names.join(', ')}) cannot be reached with {days} active. Pick more active days in Setup, or lower the goal.
      </p>
      <div className="actions">
        <button type="button" className="secondary" onClick={() => update((s, now) => lowerToActiveDays(s, goal.id, now))}>
          Lower goal to {days}
        </button>
      </div>
    </div>
  )
}

const withWeight = (s: AppState, day: Day, kg: number) => [...s.weights.filter((w) => w.day !== day), { day, kg }]

/** The last two weeks as one route: each finished day is a hut. */
function Route({ state, today }: { state: AppState; today: Day }) {
  const days = Array.from({ length: 14 }, (_, i) => addDays(today, i - 13)).filter((d) => state.plans[d])
  const stages = stagesDone(state)
  if (!days.length) return null
  const X = (i: number) => 20 + i * 26
  const Y = (i: number) => 58 - i * 2.2 + (i % 2 ? 8 : -4)
  return (
    <section className="route">
      <h2>{stages === 0 ? 'Your first hut is ahead' : `${stages} ${stages === 1 ? 'stage' : 'stages'} climbed`}</h2>
      <svg viewBox="0 0 378 84" role="img" aria-label={`Your last ${days.length} days on the trail. ${stages} finished in total.`}>
        <polyline points={days.map((_, i) => `${X(i)},${Y(i)}`).join(' ')} />
        {days.map((d, i) => {
          const p = dayProgress(state, d)
          return (
            <g key={d} transform={`translate(${X(i)} ${Y(i)})`}>
              {p === 1 ? (
                <>
                  <path fill="#7a3b2a" d="M-8-8H8V7H-8z" />
                  <path fill="#ff4a33" d="M-12-7L0-18 12-7z" />
                </>
              ) : p === null ? (
                <path fill="#ffb52e" d="M-10 7L0-9 10 7z" />
              ) : (
                <circle r="7" fill={p > 0 ? '#ffd84a' : '#fff'} stroke="#10261d" strokeWidth="2.5" />
              )}
              {d === today && <path fill="#10261d" d="M-5 13L0 9 5 13V17H-5z" />}
            </g>
          )
        })}
      </svg>
      <ul className="key">
        <li><i className="k-hut" />Finished</li>
        <li><i className="k-part" />Partly done</li>
        <li><i className="k-none" />Not logged</li>
        <li><i className="k-rest" />Rest</li>
      </ul>
    </section>
  )
}

function GoalCard({ goal, state, today, update }: { goal: Goal; state: AppState; today: Day; update: Update }) {
  const [asking, setAsking] = useState(false)
  const tomorrow = addDays(today, 1)
  const name = (id: string) => state.exercises.find((e) => e.id === id)?.name ?? 'Exercise'
  const included = Object.keys(goalExercises(goal))
  const follows = followsProgram(state, goal)
  const paused = !follows && included.every((id) => state.exercises.find((e) => e.id === id)?.removed !== false)
  const reached = goalReached(state, goal, today)
  const change = (part: { by?: Day; push?: boolean }) =>
    update((s, now) => replan({ ...s, goals: s.goals.map((g) => (g.id === goal.id ? ({ ...g, ...part } as Goal) : g)) }, now))

  let title: string
  let status: string
  let part: number
  if (goal.type === 'exercise' || goal.type === 'volume') {
    const unit = UNIT_LABEL[state.exercises.find((e) => e.id === goal.exerciseId)?.unit ?? 'reps']
    if (goal.type === 'exercise') {
      const best = bestDay(state, goal.exerciseId, goal.start)
      title = `${name(goal.exerciseId)}: ${goal.target} ${unit} in a day`
      status = `Best day so far: ${best} ${unit}`
      part = best / goal.target
    } else {
      const sum = totalBetween(state, goal.exerciseId, goal.start, tomorrow)
      title = `${name(goal.exerciseId)}: ${goal.target} ${unit} in total`
      status = `${sum} of ${goal.target} ${unit}`
      part = sum / goal.target
    }
  } else if (goal.type === 'consistency') {
    const n = consistencyDays(state, goal, weekStart(today), tomorrow)
    title = `Active ${goal.daysPerWeek} ${goal.daysPerWeek === 1 ? 'day' : 'days'} a week`
    status = `${n} of ${goal.daysPerWeek} this week. A day counts once you finish any one of its targets.`
    part = n / goal.daysPerWeek
  } else {
    const kg = latestWeight(state, goal.start) ?? goal.startKg
    title = `Weight: ${goal.targetKg} kg`
    status = `Now ${kg} kg, started at ${goal.startKg} kg`
    part = (goal.startKg - kg) / (goal.startKg - goal.targetKg)
  }
  part = Math.max(0, Math.min(1, part))

  const climbing = (goal.type === 'exercise' || goal.type === 'volume') && !reached && !paused
  const end = climbing ? forecast(state, goal, today) : null
  const late = climbing && (!end || end > goal.by)

  return (
    <section className="goal">
      <h2>{title}</h2>
      <div className="bar" aria-hidden="true"><i style={{ width: `${part * 100}%` }} /></div>
      <p>{status}</p>
      {follows && <p className="hint">The exercises of {state.program!.title} count for this goal while you use that plan.</p>}
      <TooFewDays state={state} goal={goal} update={update} />
      {paused && <p className="note">Paused, because its exercises were removed. Add one back in Setup to go on.</p>}
      {goal.type !== 'consistency' && !paused && (
        <p>
          {reached
            ? 'Goal reached. Well climbed!'
            : late || goal.type === 'body'
              ? `Your date is ${formatDay(goal.by)}.`
              : `On track for ${formatDay(goal.by)} if you meet your targets.`}
        </p>
      )}
      {late && (
        <div className="note">
          <p>{end ? `At your gentle pace you would get there around ${formatDay(end)}.` : 'At your gentle pace this is more than five years away.'}</p>
          <div className="actions">
            {end && <button type="button" className="secondary" onClick={() => change({ by: end })}>Move the date</button>}
            {'push' in goal && !goal.push && <button type="button" className="secondary" onClick={() => change({ push: true })}>Push harder</button>}
          </div>
        </div>
      )}
      {'push' in goal && goal.push && !reached && (
        <p>
          Pushing harder: targets rise up to twice as fast.{' '}
          <button type="button" className="link" onClick={() => change({ push: false })}>Go gently again</button>
        </p>
      )}
      {goal.type === 'body' && <WeightLog goal={goal} state={state} today={today} update={update} />}
      {asking ? (
        <div className="note">
          <p>Remove this goal? What you logged is kept.</p>
          <div className="actions">
            <button type="button" className="secondary" onClick={() => setAsking(false)}>Keep it</button>
            <button
              type="button"
              className="danger"
              onClick={() => update((s, now) => replan({ ...s, goals: s.goals.filter((g) => g.id !== goal.id) }, now))}
            >
              Remove goal
            </button>
          </div>
        </div>
      ) : (
        <button type="button" className="link" onClick={() => setAsking(true)}>Remove goal</button>
      )}
    </section>
  )
}

function WeightLog({ goal, state, today, update }: { goal: BodyGoal; state: AppState; today: Day; update: Update }) {
  const [text, setText] = useState('')
  const [error, setError] = useState('')
  const points = state.weights.filter((w) => w.day >= goal.start).sort((a, b) => (a.day < b.day ? -1 : 1))
  const values = [...points.map((p) => p.kg), goal.targetKg]
  const lo = Math.min(...values) - 0.5
  const hi = Math.max(...values) + 0.5
  const span = Math.max(1, daysBetween(goal.start, points.at(-1)?.day ?? today))
  const x = (d: Day) => 10 + (daysBetween(goal.start, d) / span) * 300
  const y = (kg: number) => 10 + ((hi - kg) / (hi - lo)) * 80
  return (
    <>
      {points.length > 1 && (
        <svg className="weights" viewBox="0 0 320 100" role="img" aria-label={`Weight from ${points[0].kg} kg to ${points.at(-1)!.kg} kg. The dashed line is your target of ${goal.targetKg} kg.`}>
          <path className="aim" d={`M10 ${y(goal.targetKg)}H310`} />
          <polyline points={points.map((p) => `${x(p.day)},${y(p.kg)}`).join(' ')} />
          <circle cx={x(points.at(-1)!.day)} cy={y(points.at(-1)!.kg)} r="5" />
        </svg>
      )}
      <form
        className="inline-form"
        onSubmit={(e) => {
          e.preventDefault()
          const kg = parseAmount(text)
          if (!kg) return setError(amountError(text) ?? 'Enter your weight in kg.')
          update((s, now) => ({ ...s, weights: withWeight(s, now, kg) }))
          setText('')
          setError('')
        }}
      >
        <NumberField id={`kg-${goal.id}`} label="Weight today" value={text} onChange={setText} suffix="kg" />
        <button className="secondary" type="submit">Save</button>
      </form>
      {error && <p className="error" role="alert">{error}</p>}
    </>
  )
}
