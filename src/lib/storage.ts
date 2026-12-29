import { isDay } from './dates.ts'
import type { AppState, Goal, Program } from './types.ts'
import { isVideo } from './video.ts'

export const STORAGE_KEY = 'health-tracker:v1'

export const emptyState = (): AppState => ({
  version: 1,
  ready: false,
  activeDays: [true, true, true, true, true, false, false],
  exercises: [],
  goals: [],
  logs: [],
  weights: [],
  plans: {},
})

type Obj = Record<string, unknown>
const isObj = (v: unknown): v is Obj => typeof v === 'object' && v !== null && !Array.isArray(v)
const isId = (v: unknown): v is string => typeof v === 'string' && v.length > 0 && v.length <= 100
const isAmount = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v) && v > 0 && v < 1e7
const isAmounts = (v: unknown) => isObj(v) && Object.values(v).every(isAmount)
const all = (v: unknown, test: (item: Obj) => boolean) => Array.isArray(v) && v.every((x) => isObj(x) && test(x))

function isGoal(g: Obj): boolean {
  if (!isId(g.id) || !isDay(g.start)) return false
  switch (g.type as Goal['type']) {
    case 'exercise':
    case 'volume':
      return isId(g.exerciseId) && isAmount(g.target) && isAmount(g.from) && isDay(g.by) && typeof g.push === 'boolean'
    case 'consistency':
      return Number.isInteger(g.daysPerWeek) && Number(g.daysPerWeek) >= 1 && Number(g.daysPerWeek) <= 7 && isAmounts(g.exercises)
    case 'body':
      return isAmount(g.startKg) && isAmount(g.targetKg) && isDay(g.by) && isAmounts(g.exercises)
    default:
      return false
  }
}

const isIndex = (v: unknown, length = Infinity): v is number => Number.isInteger(v) && Number(v) >= 0 && Number(v) < length

function isProgram(p: unknown): p is Program {
  if (!isObj(p) || !isId(p.id) || !isId(p.bookId) || typeof p.title !== 'string' || typeof p.push !== 'boolean') return false
  const isWork = (w: Obj) => isIndex(w.sets) && w.sets > 0 && isAmount(w.low) && isAmount(w.high) && w.low <= w.high
  const isItem = (i: Obj) => isId(i.exerciseId) && Array.isArray(i.work) && i.work.length > 0 && all(i.work, isWork)
  return (
    Array.isArray(p.days) &&
    all(p.days, (d) => typeof d.name === 'string' && (d.week === null || isIndex(d.week)) && all(d.items, isItem)) &&
    Array.isArray(p.off) &&
    p.off.every(isId) &&
    isObj(p.from) &&
    isDay(p.from.day) &&
    isIndex(p.from.index, p.days.length)
  )
}

const isTraining = (t: unknown) => t === undefined || (isObj(t) && isId(t.program) && isIndex(t.index) && isAmounts(t.levels))

/** Read saved text or a backup file. Returns null unless every part is sound. */
export function parseState(text: string): AppState | null {
  let s: unknown
  try {
    s = JSON.parse(text)
  } catch {
    return null
  }
  if (!isObj(s) || s.version !== 1 || typeof s.ready !== 'boolean') return null
  const days = s.activeDays
  const ok =
    Array.isArray(days) &&
    days.length === 7 &&
    days.every((d) => typeof d === 'boolean') &&
    days.some(Boolean) &&
    all(
      s.exercises,
      (e) =>
        isId(e.id) &&
        typeof e.name === 'string' &&
        ['reps', 'km', 'min'].includes(e.unit as string) &&
        isAmount(e.level) &&
        typeof e.removed === 'boolean' &&
        (e.program === undefined || e.program === true) &&
        (e.video === undefined || isVideo(e.video)),
    ) &&
    all(s.goals, isGoal) &&
    all(s.logs, (l) => isId(l.id) && isDay(l.day) && isId(l.exerciseId) && isAmount(l.amount) && typeof l.at === 'number') &&
    all(s.weights, (w) => isDay(w.day) && isAmount(w.kg)) &&
    isObj(s.plans) &&
    Object.entries(s.plans).every(
      ([d, p]) => isDay(d) && isObj(p) && typeof p.rest === 'boolean' && isAmounts(p.tracks) && isAmounts(p.targets) && isTraining(p.training),
    ) &&
    (s.program === undefined || isProgram(s.program))
  if (!ok) return null
  const { version, ready, activeDays, exercises, goals, logs, weights, plans, program } = s as unknown as AppState
  return { version, ready, activeDays, exercises, goals, logs, weights, plans, ...(program && { program }) }
}
