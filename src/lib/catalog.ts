import type { Exercise, Unit } from './types.ts'

export const UNIT_LABEL: Record<Unit, string> = { reps: 'reps', km: 'km', min: 'min' }

type Preset = Omit<Exercise, 'removed'> & { timed?: boolean }

/** `timed` exercises can be counted in distance or in minutes. */
export const PRESETS: Preset[] = [
  { id: 'pushups', name: 'Push-ups', unit: 'reps', level: 10 },
  { id: 'pullups', name: 'Pull-ups', unit: 'reps', level: 3 },
  { id: 'situps', name: 'Sit-ups', unit: 'reps', level: 15 },
  { id: 'squats', name: 'Squats', unit: 'reps', level: 15 },
  { id: 'walking', name: 'Walking', unit: 'km', level: 2, timed: true },
  { id: 'jogging', name: 'Jogging', unit: 'km', level: 1, timed: true },
  { id: 'running', name: 'Running', unit: 'km', level: 1, timed: true },
]

/** What the app starts with when there is no PDF. */
export const DEFAULTS = ['pushups', 'squats', 'situps', 'walking']

export const newId = () => `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`

// Recognise a minus sign so negative numbers get the lower-bound message.
const AMOUNT = /^-?(\d+([.,]\d*)?|[.,]\d+)$/
// "1,000" or "1.000": the separator may mean thousands.
const GROUPED = /^[1-9]\d{0,2}[.,]\d{3}$/
const joined = (typed: string) => typed.replace(/[.,]/, '')
const decimal = (typed: string) => Math.round(Number(typed.replace(',', '.')) * 100) / 100

/** Empty fields keep their own prompts in each form. */
function readAmount(text: string, unit?: Unit): number | string | null {
  const typed = text.trim()
  if (!typed) return null
  if (!AMOUNT.test(typed)) return 'Use digits with at most one comma or point.'
  const unclear = unclearAmount(typed, unit)
  if (unclear) return unclear
  const grouped = unit === 'reps' && GROUPED.test(typed)
  const n = Number(grouped ? joined(typed) : typed.replace(',', '.'))
  if (n >= 100_000) return 'Enter a number below 100,000.'
  if (n <= 0) return 'Enter a number above 0.'
  if (unit === 'reps' && !Number.isInteger(n)) return 'Enter a whole number.'
  const r = Math.round(n * 100) / 100
  return r > 0 ? r : 'That rounds to 0. Try 0.01 or more.'
}

/** Accepts "2.5" and "2,5", and reads "1,000" reps as a thousand. */
export function parseAmount(text: string, unit?: Unit): number | null {
  const result = readAmount(text, unit)
  return typeof result === 'number' ? result : null
}

/** Why a non-empty amount could not be used. */
export function amountError(text: string, unit?: Unit): string | null {
  const result = readAmount(text, unit)
  return typeof result === 'string' ? result : null
}

/** What to say when an amount could mean two things, such as "1,234" km. */
export function unclearAmount(text: string, unit?: Unit): string | null {
  const typed = text.trim()
  if (unit === 'reps' || !GROUPED.test(typed)) return null
  return `${typed} can mean two things. Type ${joined(typed)} or ${decimal(typed)}.`
}
