import { Fragment, useState } from 'react'
import { amountError, newId, parseAmount, PRESETS, UNIT_LABEL } from '../lib/catalog.ts'
import { addDays, type Day } from '../lib/dates.ts'
import { dayProgress, doneOn, quickAdds, remaining, replan, stagesDone, trainingIndex } from '../lib/engine.ts'
import { count, workText } from '../lib/program.ts'
import type { AppState, Exercise } from '../lib/types.ts'
import type { Update } from '../lib/useStore.ts'
import { Dialog } from './Dialog.tsx'
import { Choices, NumberField } from './Fields.tsx'
import { Figure, Line } from './Icon.tsx'
import { Trail } from './Trail.tsx'
import { VideoLink } from './VideoLink.tsx'

function addLog(state: AppState, day: Day, exerciseId: string, amount: number): AppState {
  if (!(amount > 0)) return state
  return { ...state, logs: [...state.logs, { id: newId(), day, exerciseId, amount, at: Date.now() }] }
}

export function Today({ state, today, update, onAddGoal }: { state: AppState; today: Day; update: Update; onAddGoal: () => void }) {
  const [open, setOpen] = useState<Exercise | null>(null)
  const [all, setAll] = useState(false)
  const plan = state.plans[today]
  const progress = dayProgress(state, today)
  const exercises = state.exercises.filter((e) => !e.removed)
  const training = plan?.training && state.program?.id === plan.training.program ? state.program.days[plan.training.index] : null
  const next = training ? null : trainingIndex(state, addDays(today, 1))
  // The PDF's exercises come first, in the order of the PDF.
  const place = (e: Exercise) => (training?.items.findIndex((i) => i.exerciseId === e.id) ?? -1) + 1 || Infinity
  const wanted = exercises.filter((e) => plan?.targets[e.id]).sort((a, b) => (place(a) === place(b) ? 0 : place(a) - place(b)))
  const others = exercises.filter((e) => !plan?.targets[e.id])
  const todays = state.logs.filter((l) => l.day === today)
  // A PDF can bring many exercises, so only those of the day show at first.
  const hidden = all ? [] : others.filter((e) => (training || e.program) && !todays.some((l) => l.exerciseId === e.id))
  const cards = [...wanted, ...others.filter((e) => !hidden.includes(e))]
  const last = todays[todays.length - 1]
  const done = progress === 1
  const stage = stagesDone(state) + (done ? 0 : 1)

  let title = 'Climb to the hut'
  let sub = `${training?.name ?? `Stage ${stage}`}, ${Math.round((progress ?? 0) * 100)}% of the way up`
  if (done) {
    title = 'You made it!'
    sub = `Stage ${stage} is done. See you on the next one.`
  } else if (progress === null) {
    title = plan?.rest ? 'Rest day' : 'No targets today'
    sub = plan?.rest ? 'Camp and recover. Nothing is lost.' : 'Anything you log still counts.'
    if (state.program && next !== null) sub = `${plan?.rest ? 'Camp and recover' : 'Nothing is asked for'}. Next: ${state.program.days[next].name}.`
    else if (!state.goals.length) sub = 'Add a goal to get daily targets.'
    else if (!plan?.rest && state.goals.some((g) => g.type === 'consistency')) sub = 'Your goals ask for nothing more today.'
  }

  return (
    <main className="today">
      <div className="scene">
        <div className="scene-head">
          <div aria-live="polite">
            <h1>{title}</h1>
            <p>{sub}</p>
          </div>
          {last && (
            <button
              type="button"
              className="plain"
              onClick={() => update((s) => ({ ...s, logs: s.logs.filter((l) => l.id !== last.id) }))}
            >
              Undo
            </button>
          )}
        </div>
        <Trail progress={progress ?? 0} camping={progress === null} label={`Mountain trail. ${title}. ${sub}`} />
        {!state.goals.length && !state.program && <button type="button" className="primary float" onClick={onAddGoal}>Add a goal</button>}
      </div>
      <ul className="cards">
        {cards.map((e) => {
          const target = plan?.targets[e.id]
          const amount = doneOn(state, today, e.id)
          const full = target !== undefined && remaining(state, today, e.id) === 0
          const work = training?.items.find((i) => i.exerciseId === e.id)?.work
          const fromPdf = work && target !== undefined
          return (
            <li key={e.id} className={full ? 'full' : ''}>
              <div className={fromPdf ? 'card-top watch' : 'card-top'}>
                <button type="button" className="card-head" onClick={() => setOpen(e)} aria-label={`${e.name}: enter an exact amount`}>
                  {!fromPdf && (!e.program || PRESETS.some((p) => p.id === e.id)) && <Figure id={e.id} />}
                  <span>
                    <strong>{e.name}</strong>
                    <span className="amounts">
                      {target === undefined ? `${amount} ${UNIT_LABEL[e.unit]}` : `${amount} of ${target} ${UNIT_LABEL[e.unit]}`}
                      {fromPdf && <small>PDF: {workText(work, e.unit).split(', ').map((w, i) => <Fragment key={i}>{i > 0 && ', '}<b>{w}</b></Fragment>)}</small>}
                    </span>
                  </span>
                </button>
                {fromPdf && <VideoLink exercise={e} />}
              </div>
              <div className={target === undefined ? 'adds two' : 'adds'}>
                {quickAdds(e.unit, target ?? e.level, target === undefined ? undefined : work).map((n) => (
                  <button key={n} type="button" aria-label={`Add ${n} ${UNIT_LABEL[e.unit]} to ${e.name}`} onClick={() => update((s, d) => addLog(s, d, e.id, n))}>
                    +{n}
                  </button>
                ))}
                {target !== undefined && (
                  <button
                    type="button"
                    className="done"
                    disabled={full}
                    aria-label={full ? `${e.name} is done` : `Mark ${e.name} done`}
                    onClick={() => update((s, d) => addLog(s, d, e.id, remaining(s, d, e.id)))}
                  >
                    <Line name="check" />
                  </button>
                )}
              </div>
            </li>
          )
        })}
        {(hidden.length > 0 || all) && (
          <li className="more">
            <button type="button" className="plain" onClick={() => setAll(!all)}>{all ? 'Show fewer exercises' : `Show ${count(hidden.length, 'more exercise', 'more exercises')}`}</button>
          </li>
        )}
      </ul>
      {open && <LogDialog state={state} today={today} exercise={open} update={update} onClose={() => setOpen(null)} />}
    </main>
  )
}

function LogDialog({ state, today, exercise, update, onClose }: { state: AppState; today: Day; exercise: Exercise; update: Update; onClose: () => void }) {
  const [when, setWhen] = useState<'today' | 'yesterday'>('today')
  const [text, setText] = useState('')
  const [error, setError] = useState('')
  const day = when === 'today' ? today : addDays(today, -1)
  const unit = UNIT_LABEL[exercise.unit]
  const logs = state.logs.filter((l) => l.day === day && l.exerciseId === exercise.id)
  // Yesterday decides today's targets, so work them out again.
  const change = (f: (s: AppState) => AppState) => update((s, now) => (day === now ? f(s) : replan(f(s), now)))
  return (
    <Dialog title={exercise.name} onClose={onClose}>
      <form
        className="stack"
        onSubmit={(e) => {
          e.preventDefault()
          const amount = parseAmount(text, exercise.unit)
          if (!amount) return setError(amountError(text, exercise.unit) ?? (exercise.unit === 'reps' ? 'Enter a whole number.' : 'Enter a number.'))
          change((s) => addLog(s, day, exercise.id, amount))
          onClose()
        }}
      >
        <Choices
          legend="Day"
          name="log-day"
          value={when}
          options={[{ value: 'today', label: 'Today' }, { value: 'yesterday', label: 'Yesterday' }]}
          onChange={setWhen}
        />
        <NumberField id="log-amount" label="Exact amount" value={text} onChange={setText} suffix={unit} whole={exercise.unit === 'reps'} />
        {error && <p className="error" role="alert">{error}</p>}
        <button className="primary" type="submit">Add</button>
      </form>
      <VideoLink exercise={exercise} wide />
      {logs.length > 0 && (
        <>
          <h3>Logged {when}</h3>
          <ul className="log-list">
            {logs.map((l) => (
              <li key={l.id}>
                <span>{l.amount} {unit}</span>
                <button type="button" className="plain" aria-label={`Delete ${l.amount} ${unit}`} onClick={() => change((s) => ({ ...s, logs: s.logs.filter((x) => x.id !== l.id) }))}>
                  Delete
                </button>
              </li>
            ))}
          </ul>
        </>
      )}
    </Dialog>
  )
}
