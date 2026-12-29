import assert from 'node:assert/strict'
import { test } from 'node:test'
import { addDays } from '../src/lib/dates.ts'
import { consistencyDays, dayProgress, ensurePlans, quickAdds, replan, trainingIndex } from '../src/lib/engine.ts'
import { findProgram, type FoundPart } from '../src/lib/findProgram.ts'
import { changeProgram, exerciseKey, programPart, startProgram, stopProgram, workText } from '../src/lib/program.ts'
import { emptyState, parseState } from '../src/lib/storage.ts'
import type { AppState, Goal, Unit, Work } from '../src/lib/types.ts'

const MON = '2026-01-05'
const day = (n: number) => addDays(MON, n)
let n = 0
const sets = (count: number, low: number, high = low): Work[] => [{ sets: count, low, high }]
const item = (name: string, work: Work[], unit: Unit = 'reps') => ({ name, unit, work })
const part: FoundPart = {
  name: 'Demo',
  days: [
    { name: 'A', week: null, items: [item('Bench press', sets(2, 8, 10)), item('Push up', sets(2, 10))] },
    { name: 'B', week: null, items: [item('Front squat', sets(3, 5)), item('Plank', sets(2, 0.5, 0.75), 'min')] },
  ],
}
const choice = { part, off: [] as string[], first: 0 }
const book = { id: 'b', title: 'Demo PDF' }
const own = (goals: Goal[] = []): AppState => ({
  ...emptyState(),
  ready: true,
  activeDays: Array(7).fill(true),
  exercises: [
    { id: 'pushups', name: 'Push-ups', unit: 'reps', level: 10, removed: false },
    { id: 'walking', name: 'Walking', unit: 'km', level: 2, removed: false },
  ],
  goals,
})
const habit: Goal = { id: 'h', type: 'consistency', start: MON, daysPerWeek: 3, exercises: { walking: 2 } }
const body: Goal = { id: 'w', type: 'body', start: MON, startKg: 80, targetKg: 76, by: day(90), exercises: { pushups: 10 } }
const start = (goals: Goal[] = [], over = {}) => startProgram(own(goals), book, { ...choice, ...over }, 'p', MON)
const log = (s: AppState, d: string, exerciseId: string, amount: number): AppState => ({ ...s, logs: [...s.logs, { id: `l${n++}`, day: d, exerciseId, amount, at: n }] })
/** Do a share of each target on every day from `from` on. */
function live(s: AppState, from: number, days: number, share: number): AppState {
  for (let i = from; i < from + days; i++) {
    s = ensurePlans(s, day(i))
    for (const [id, t] of Object.entries(s.plans[day(i)].targets)) if (share > 0) s = log(s, day(i), id, t * share)
  }
  return ensurePlans(s, day(from + days))
}
const targets = (s: AppState, i: number) => s.plans[day(i)].targets
const bench = 'pdf:reps:benchpress'
const squat = 'pdf:reps:frontsquat'

test('a PDF brings its exercises, and one the owner already has is not doubled', () => {
  const s = start()
  assert.deepEqual(s.exercises.map((e) => [e.name, !!e.program]), [['Push-ups', false], ['Walking', false], ['Bench press', true], ['Front squat', true], ['Plank', true]])
  assert.deepEqual(targets(s, 0), { [bench]: 16, pushups: 20 })
})

test('an exercise that the app knows is the same one when it comes from a PDF', () => {
  const s = startProgram({ ...own(), exercises: [] }, book, choice, 'p', MON)
  assert.deepEqual(s.exercises.map((e) => e.id), [bench, 'pushups', squat, 'pdf:min:plank'])
  assert.deepEqual(stopProgram(s, MON).exercises.map((e) => [e.id, e.level]), [['pushups', 10], ['situps', 15], ['squats', 15], ['walking', 2]])
})

test('an exercise that the owner removes is not asked for by the plan', () => {
  const s = start()
  const after = replan({ ...s, exercises: s.exercises.map((e) => (e.id === 'pushups' ? { ...e, removed: true } : e)) }, MON)
  assert.deepEqual(targets(after, 0), { [bench]: 16 })
  assert.deepEqual(parseState(JSON.stringify(after)), after)
})

test('videos come with the exercises, and only YouTube videos are kept', () => {
  const linked: FoundPart = { name: '', days: [{ name: 'A', week: null, items: [{ ...item('Row', sets(3, 8)), video: 'aaaaaaaaaaa' }, { ...item('Push up', sets(3, 8)), video: 'bbbbbbbbbbb?t=30' }] }] }
  const s = start([], { part: { ...linked, days: [{ ...linked.days[0], items: [item('Row', sets(3, 8))] }, ...linked.days] } })
  assert.deepEqual(s.exercises.map((e) => [e.id, e.video]), [['pushups', 'bbbbbbbbbbb?t=30'], ['walking', undefined], ['pdf:reps:row', 'aaaaaaaaaaa']])
  assert.deepEqual(programPart(s).days[1].items.map((i) => i.video), ['aaaaaaaaaaa', 'bbbbbbbbbbb?t=30'])
  assert.deepEqual(parseState(JSON.stringify(s)), s)
  for (const video of ['https://example.com', 'aaaaaaaaaaa/../x', 5, '']) {
    assert.equal(parseState(JSON.stringify({ ...s, exercises: s.exercises.map((e) => ({ ...e, video })) })), null, String(video))
  }
})

test('training days come one after another, and one that was not touched comes again', () => {
  let s = live(start(), 0, 1, 1)
  assert.equal(trainingIndex(s, day(1)), 1)
  s = live(s, 1, 2, 0)
  assert.equal(trainingIndex(s, day(3)), 1)
  s = live(s, 3, 1, 1)
  assert.equal(trainingIndex(s, day(4)), 0)
})

test('targets rise from the low to the high end of the PDF, and never above it', () => {
  const s = live(start(), 0, 12, 1)
  assert.deepEqual([0, 2, 4, 6, 8, 10].map((i) => targets(s, i)[bench]), [16, 17, 18, 19, 20, 20])
  assert.deepEqual([1, 3, 5].map((i) => targets(s, i)[squat]), [15, 15, 15])
  for (const p of Object.values(s.plans)) assert.ok((p.targets['pdf:min:plank'] ?? 0) <= 1.5)
})

test('pushing harder goes above the PDF, and going back stays within it again', () => {
  let s = live(changeProgram(start(), { push: true }, MON), 0, 14, 1)
  assert.ok(targets(s, 12)[bench] > 20)
  s = changeProgram(s, { push: false }, day(14))
  assert.equal(targets(s, 14)[bench], 20)
})

test('missed days ease the targets, never below half, and partly done days hold them', () => {
  const s = live(start(), 0, 30, 0)
  const asked = Array.from({ length: 30 }, (_, i) => targets(s, i)[bench])
  asked.forEach((v, i) => i && assert.ok(v <= asked[i - 1]))
  assert.equal(asked.at(-1), 8)
  assert.equal(live(start(), 0, 2, 0.7).plans[day(2)].targets[bench], 16)
})

test('more sets later in the PDF start at their low end', () => {
  const weeks: FoundPart = { name: '', days: [2, 2, 3].map((c, i) => ({ name: 'A', week: i + 1, items: [item('Bench press', sets(c, 8, 10))] })) }
  const s = live(start([], { part: weeks }), 0, 2, 1)
  assert.deepEqual([0, 1, 2].map((i) => targets(s, i)[bench]), [16, 17, 24])
})

test('a training day that is done late, on a rest day, still counts', () => {
  let s: AppState = { ...start(), activeDays: [true, false, true, true, true, true, true] }
  s = ensurePlans(log(ensurePlans(s, day(1)), day(1), bench, 16), day(2))
  assert.equal(trainingIndex(s, day(2)), 1)
  s = ensurePlans(log(s, day(2), squat, 15), day(3))
  assert.equal(targets(s, 3)[bench], 17)
})

test('habits and body weight use the exercises of the PDF, and get their own back without it', () => {
  const before = replan(own([habit, body]), MON)
  assert.deepEqual(targets(before, 0), { walking: 1, pushups: 10 })
  let s = startProgram(before, book, choice, 'p', MON)
  assert.deepEqual(targets(s, 0), { [bench]: 16, pushups: 20 })
  s = live(s, 0, 2, 1)
  assert.equal(consistencyDays(s, habit, MON, day(2)), 2)
  const after = stopProgram(s, day(2))
  assert.equal(after.program, undefined)
  assert.deepEqual(targets(after, 2), { walking: 1, pushups: 10 })
  // What happened with the plan stays as it was.
  for (const i of [0, 1]) assert.deepEqual(after.plans[day(i)], s.plans[day(i)])
  assert.equal(consistencyDays(after, habit, MON, day(2)), 2)
  assert.deepEqual(after.exercises.filter((e) => e.removed).map((e) => e.name), ['Bench press', 'Front squat', 'Plank'])
})

test('a goal for one exercise goes on beside the plan, and keeps an exercise of the PDF', () => {
  const goal: Goal = { id: 'g', type: 'exercise', exerciseId: squat, from: 15, target: 40, start: MON, by: day(90), push: false }
  const s = replan({ ...start(), goals: [goal] }, MON)
  assert.deepEqual(targets(s, 0), { [bench]: 16, pushups: 20, [squat]: 15 })
  const after = stopProgram(s, MON)
  assert.deepEqual(after.exercises.map((e) => e.id), ['pushups', 'walking', squat])
  assert.deepEqual(targets(after, 0), { [squat]: 15 })
})

test('without any exercises of their own, the owner gets the usual ones back', () => {
  const s = startProgram({ ...own([{ ...habit, exercises: {} }]), exercises: [] }, book, choice, 'p', MON)
  const after = stopProgram(s, MON)
  assert.deepEqual(after.exercises.map((e) => e.id), ['pushups', 'situps', 'squats', 'walking'])
  assert.deepEqual(targets(after, 0), { pushups: 5, situps: 8, squats: 8, walking: 1 })
})

test('exercises can be left out, and the next training day can be chosen', () => {
  let s = start([], { off: [exerciseKey({ name: 'bench PRESS', unit: 'reps' })], first: 1 })
  assert.deepEqual(Object.keys(targets(s, 0)), [squat, 'pdf:min:plank'])
  s = changeProgram(s, { first: 0 }, MON)
  assert.deepEqual(targets(s, 0), { pushups: 20 })
  s = changeProgram(s, { off: [bench, 'pushups'] }, MON)
  assert.equal(trainingIndex(s, MON), 1)
  s = changeProgram(s, { off: [bench, 'pushups', squat, 'pdf:min:plank'] }, MON)
  assert.equal(trainingIndex(s, MON), null)
  assert.deepEqual(targets(s, 0), {})
})

test('another PDF replaces the plan, and history goes on when an exercise comes back', () => {
  const other: FoundPart = { name: '', days: [{ name: 'C', week: null, items: [item('Row', sets(3, 10))] }] }
  let s = live(start(), 0, 1, 1)
  s = startProgram(s, { id: 'c', title: 'Other' }, { part: other, off: [], first: 0 }, 'q', day(1))
  assert.deepEqual(targets(s, 1), { 'pdf:reps:row': 30 })
  assert.deepEqual(s.exercises.find((e) => e.id === bench)?.removed, true)
  s = startProgram(s, book, choice, 'r', day(1))
  assert.deepEqual(s.exercises.find((e) => e.id === bench), { id: bench, name: 'Bench press', unit: 'reps', level: 16, removed: false, program: true })
  assert.ok(!s.exercises.some((e) => e.name === 'Row'))
})

test('heavy and light sets of one exercise are asked for together', () => {
  const work = [...sets(1, 3, 5), ...sets(2, 8, 10)]
  const s = start([], { part: { name: '', days: [{ name: 'A', week: null, items: [item('Bench press', work)] }] } })
  assert.equal(targets(s, 0)[bench], 19)
  assert.equal(workText(work, 'reps'), '1 × 3–5, 2 × 8–10')
  assert.equal(workText(sets(2, 0.5, 0.75), 'min'), '2 × 30–45 s')
  assert.equal(workText(sets(3, 0.67), 'min'), '3 × 40 s')
  assert.equal(workText(sets(1, 5), 'km'), '5 km')
  assert.deepEqual(quickAdds('reps', 16, sets(2, 8, 10)), [8, 10])
  assert.deepEqual(quickAdds('min', 1.5, sets(2, 0.5, 0.75)), [0.5, 1])
})

test('a backup with a plan round-trips, one without it still loads, and a broken plan is refused', () => {
  const s = live(start([habit]), 0, 5, 1)
  assert.deepEqual(parseState(JSON.stringify(s)), s)
  const old = live(own([habit]), 0, 3, 1)
  assert.deepEqual(parseState(JSON.stringify(old)), old)
  assert.ok(!('program' in parseState(JSON.stringify(old))!))
  for (const broken of [{ days: [] }, { from: { day: MON, index: 2 } }, { off: [1] }, { days: [{ name: 'A', week: null, items: [{ exerciseId: 'x', work: [] }] }] }]) {
    assert.equal(parseState(JSON.stringify({ ...s, program: { ...s.program, ...broken } })), null, JSON.stringify(broken))
  }
})

test('whatever stands in a PDF, the data can be saved and loaded again', () => {
  let seed = 7
  const random = (below: number) => (seed = (seed * 48271) % 2147483647) % below
  const words = ['Sets', 'Reps', 'Exercise', '3', '0', '12-8', '1 x 4 m', '3 x 10', 'Squat', 'Plank', '0.001 km', 'Week 0', 'Weeks 9-2', 'Day 1', '99', '2,5', '(((', '10 sec', 'constructor', '__proto__', 'AMRAP', 'Übung', '1000000']
  let used = 0
  for (let i = 0; i < 1500; i++) {
    const page = Array.from({ length: 6 + random(30) }, () => {
      const text = words[random(words.length)]
      return { text, x: 40 + 90 * random(4), y: 40 + 14 * random(9), width: text.length * 5, size: 10 }
    })
    const found = findProgram([page, page])
    for (const p of found.parts) {
      used++
      let s = startProgram(own([habit, body]), book, { part: p, off: [], first: p.days.length - 1 }, 'p', MON)
      s = live(s, 0, 3, i % 3)
      assert.deepEqual(parseState(JSON.stringify(s)), s)
      const progress = dayProgress(s, day(1))
      assert.ok(progress === null || (progress >= 0 && progress <= 1))
      assert.equal(programPart(s).days.length, p.days.length)
      const after = stopProgram(s, day(3))
      assert.deepEqual(parseState(JSON.stringify(after)), after)
    }
  }
  assert.ok(used > 100, String(used))
})
