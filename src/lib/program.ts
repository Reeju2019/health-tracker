import { DEFAULTS, PRESETS } from './catalog.ts'
import type { Day } from './dates.ts'
import { goalExercises, replan, tidy, trainingIndex, workRange } from './engine.ts'
import { type FoundPart, nameKey } from './findProgram.ts'
import type { AppState, Exercise, Program, ProgramDay, Unit, Work } from './types.ts'

/** The same exercise in a PDF and in the app. */
export const exerciseKey = (e: { name: string; unit: Unit }) => `${e.unit}:${nameKey(e.name)}`

export const dayName = (day: { name: string; week: number | null }) => (day.week === null ? day.name : `Week ${day.week}, ${day.name}`)

export const count = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`

/** "8 training days with 23 exercises" */
export function planSize(part: FoundPart): string {
  const names = new Set(part.days.flatMap((d) => d.items.map(exerciseKey)))
  return `${count(part.days.length, 'training day')} with ${count(names.size, 'exercise')}`
}

/** The video for each exercise, by its key. A PDF often links the same one every week, so the first counts. */
export function videosOf(part: FoundPart): Map<string, string> {
  const videos = new Map<string, string>()
  for (const i of part.days.flatMap((d) => d.items)) {
    const key = exerciseKey(i)
    if (i.video && !videos.has(key)) videos.set(key, i.video)
  }
  return videos
}

/** What the PDF asks for, such as "3 × 8–10" or "2 × 30 s". */
export function workText(work: Work[], unit: Unit): string {
  return work
    .map(({ sets, low, high }) => {
      const [times, label] = unit === 'min' ? (high < 1 ? [60, ' s'] : [1, ' min']) : unit === 'km' ? (high < 1 ? [1000, ' m'] : [1, ' km']) : [1, '']
      // Seconds and metres are stored as parts of a minute and a kilometre, so only whole ones make sense.
      const show = (n: number) => String(times > 1 ? Math.round(n * times) : tidy(n))
      const amount = (low === high ? show(low) : `${show(low)}–${show(high)}`) + label
      return sets === 1 && unit !== 'reps' ? amount : `${sets} × ${amount}`
    })
    .join(', ')
}

/** Everything that the sheet for a training plan decides. */
export interface Choice {
  part: FoundPart
  /** Keys of exercises to leave out. */
  off: string[]
  /** The training day to begin with. */
  first: number
}

/** Take the exercises of a PDF, and let the daily targets follow its training days from today on. */
export function startProgram(state: AppState, book: { id: string; title: string }, { part, off, first }: Choice, id: string, today: Day): AppState {
  const exercises = withoutProgram(state)
  const ids = new Map<string, string>()
  const videos = videosOf(part)
  const days: ProgramDay[] = part.days.map((d) => ({
    name: d.name,
    week: d.week,
    items: d.items.map((item) => {
      const key = exerciseKey(item)
      if (!ids.has(key)) {
        const at = exercises.findIndex((e) => exerciseKey(e) === key)
        if (at < 0) {
          const taken = exercises.some((e) => nameKey(e.name) === nameKey(item.name))
          const name = taken ? `${item.name} (${item.unit})` : item.name
          // The id comes from the name, so that the history goes on when the same PDF is used again.
          const preset = PRESETS.find((p) => exerciseKey(p) === key && !exercises.some((e) => e.id === p.id))
          exercises.push({ id: preset?.id ?? `pdf:${key}`, name, unit: item.unit, level: workRange(item.work).low, removed: false, program: true })
        } else if (exercises[at].removed) exercises[at] = { ...exercises[at], removed: false, program: true }
        const now = at < 0 ? exercises.length - 1 : at
        if (videos.has(key)) exercises[now] = { ...exercises[now], video: videos.get(key) }
        ids.set(key, exercises[now].id)
      }
      return { exerciseId: ids.get(key)!, work: item.work }
    }),
  }))
  const program: Program = {
    id,
    bookId: book.id,
    title: book.title,
    days,
    off: off.flatMap((key) => ids.get(key) ?? []),
    push: false,
    from: { day: today, index: first },
  }
  return replan({ ...state, exercises, program }, today)
}

/** The exercises without those of the plan. What was logged or is used by a goal stays. */
function withoutProgram(state: AppState): Exercise[] {
  const used = new Set(state.goals.flatMap((g) => Object.keys(goalExercises(g))))
  const logged = new Set(state.logs.map((l) => l.exerciseId))
  return state.exercises.flatMap(({ program, ...e }) => (!program || used.has(e.id) ? [e] : logged.has(e.id) ? [{ ...e, removed: true }] : []))
}

/** Go back to the owner's exercises, or to the ones the app starts with. */
export function stopProgram(state: AppState, today: Day): AppState {
  const { program: _, ...rest } = state
  let exercises = withoutProgram(state)
  if (!exercises.some((e) => !e.removed)) {
    const presets = PRESETS.filter((p) => DEFAULTS.includes(p.id)).map(({ id, name, unit, level }) => ({ id, name, unit, level, removed: false }))
    exercises = [...exercises.filter((e) => !DEFAULTS.includes(e.id)), ...presets.map((p) => ({ ...p, ...exercises.find((e) => e.id === p.id), removed: false }))]
  }
  const live = exercises.filter((e) => !e.removed)
  const goals = state.goals.map((g) =>
    (g.type === 'consistency' || g.type === 'body') && !live.some((e) => e.id in g.exercises) ? { ...g, exercises: Object.fromEntries(live.map((e) => [e.id, e.level])) } : g,
  )
  return replan({ ...rest, exercises, goals }, today)
}

/** Change what is left out, or go on with another training day. */
export function changeProgram(state: AppState, part: { off?: string[]; first?: number; push?: boolean }, today: Day): AppState {
  if (!state.program) return state
  const { off = state.program.off, push = state.program.push, first } = part
  const from = first === undefined || first === trainingIndex(state, today) ? state.program.from : { day: today, index: first }
  return replan({ ...state, program: { ...state.program, off, push, from } }, today)
}

/** The plan in use, in the shape of one that was just found. */
export function programPart(state: AppState): FoundPart {
  const program = state.program!
  return {
    name: program.title,
    days: program.days.map((d) => ({
      ...d,
      items: d.items.map((i) => {
        const e = state.exercises.find((x) => x.id === i.exerciseId)
        return { name: e?.name ?? 'Exercise', unit: e?.unit ?? 'reps', work: i.work, ...(e?.video && { video: e.video }) }
      }),
    })),
  }
}
