import assert from 'node:assert/strict'
import { test } from 'node:test'
import { cleanName, findProgram, type Found, nameKey, type Piece, readAmount } from '../src/lib/findProgram.ts'

/** Text at a place on a made-up page. Letters are about half as wide as they are high. */
const at = (x: number, y: number, text: string, size = 10): Piece => ({ text, x, y, width: text.length * size * 0.5, size })
const row = (y: number, columns: number[], cells: string[], size = 10) => cells.flatMap((c, i) => (c ? [at(columns[i], y, c, size)] : []))
const table = (y: number, columns: number[], rows: string[][]) => rows.flatMap((r, i) => row(y + i * 20, columns, r))
/** Short form: "Week 1, Day A: Squat 3x5-8 | Plank 2x0.5min". */
const short = (found: Found) =>
  found.parts.map((p) =>
    p.days.map((d) => `${d.week ? `W${d.week} ` : ''}${d.name}: ${d.items.map((i) => `${i.name} ${i.work.map((w) => `${w.sets}x${w.low}${w.high > w.low ? `-${w.high}` : ''}`).join('+')}${i.unit === 'reps' ? '' : i.unit}`).join(' | ')}`),
  )

test('reads tables that name the day where "Exercise" would be', () => {
  const columns = [40, 200, 260, 320, 380]
  const page = [
    at(40, 30, 'WEEK 2: DAYS 1-2', 14),
    ...table(80, columns, [['PUSH #1', 'WARM-UP SETS', '', 'SETS', 'REPS'], ['BENCH PRESS', '3', '', '2', '5'], ['sTEP uP', '1', '', '3', '8-10'], ['Dips', '0', '', '2', 'AMRAP']]),
    ...table(200, columns, [['PULL #1', 'WARM-UP SETS', '', 'SETS', 'REPS'], ['1-ARM ROW', '1', '', '3', '10–12']]),
  ]
  const found = findProgram([page])
  assert.deepEqual(short(found), [['W2 Push #1: Bench press 2x5 | Step up 3x8-10', 'W2 Pull #1: 1-Arm row 3x10-12']])
  assert.deepEqual(found.unread, ['Dips'])
})

test('reads days from the column beside the exercises, set in the middle or at the top', () => {
  const columns = [20, 120, 300, 380]
  const rows = [['Week 1', 'Exercise', 'Working Sets', 'Reps'], ['', 'Box squat', '3', '5'], ['', 'Leg curl', '2', '12-15'], ['', 'Calf raise', '2', '12-15'], ['', 'Rest day', '', ''], ['', 'Bench press', '3', '6-8'], ['', 'Row', '3', '8']]
  const middle = [...table(60, columns, rows), at(20, 94, 'Lower'), at(20, 106, 'Body'), at(20, 170, 'Upper')]
  const top = [...table(60, columns, rows), at(20, 80, 'Lower Body'), at(20, 160, 'Upper')]
  for (const page of [middle, top]) assert.deepEqual(short(findProgram([page])), [['W1 Lower Body: Box squat 3x5 | Leg curl 2x12-15 | Calf raise 2x12-15', 'W1 Upper: Bench press 3x6-8 | Row 3x8']])
})

test('joins names of two lines, ignores doubled text, and goes on with a table on the next page', () => {
  const columns = [40, 200, 260]
  const first = [at(40, 40, 'Workout A', 12), ...table(80, columns, [['Exercise', 'Sets', 'Reps'], ['Squat', '3', '5']]), at(40, 124, 'Chest supported'), at(40, 136, 'row'), at(200, 130, '3'), at(260, 130, '8')]
  const second = table(40, columns, [['Plank', '3', '30-45 sec'], ['Farmer walk', '2', '400 m']])
  assert.deepEqual(short(findProgram([[...first, ...first], second])), [['Workout A: Squat 3x5 | Chest supported row 3x8 | Plank 3x0.5-0.75min | Farmer walk 2x0.4km']])
})

test('takes the video that the name of an exercise links to', () => {
  const linked = (piece: Piece, link: string): Piece => ({ ...piece, link })
  const page = [
    ...table(60, [40, 200, 260, 330], [['Exercise', 'Sets', 'Reps', 'Instead'], ['', '3', '8', ''], ['', '3', '10', ''], ['Calf raise', '3', '15', '']]),
    linked(at(40, 80, 'Squat'), 'https://youtu.be/aaaaaaaaaaa?si=x'),
    linked(at(330, 80, 'Leg press'), 'https://youtu.be/bbbbbbbbbbb'),
    linked(at(40, 100, 'Row'), 'https://example.com/row'),
  ]
  assert.deepEqual(findProgram([page]).parts[0].days[0].items.map((i) => [i.name, i.video]), [['Squat', 'aaaaaaaaaaa'], ['Row', undefined], ['Calf raise', undefined]])
  const lines = ['Push-ups 3 x 10', 'Dips 3 x 8', 'Rows 3 x 8'].map((t, i) => linked(at(40, 40 + i * 20, t), `https://www.youtube.com/watch?v=video-0000${i}`))
  assert.deepEqual(findProgram([lines]).parts[0].days[0].items.map((i) => i.video), ['video-00000', 'video-00001', 'video-00002'])
})

test('reads simple lines, and repeats weeks that are named together', () => {
  const page = ['Weeks 1-2', 'Day 1 - Push', '• Push-ups 3 x 8-10', '• Dips – 3 sets of 8 reps', 'Day 2 - Run', '• Run 5 km', '• 3 sets of 20 jumping jacks', 'Week 3', 'Day 1 - Push', '• Push-ups 4x10', 'It is fine to do 2 sets of 10 when you are tired. Rest well.']
  const week = (n: number) => [`W${n} Day 1 - Push: Push-ups 3x8-10 | Dips 3x8`, `W${n} Day 2 - Run: Run 1x5km | Jumping jacks 3x20`]
  assert.deepEqual(short(findProgram([page.map((t, i) => at(40, 40 + i * 20, t))])), [[...week(1), ...week(2), 'W3 Day 1 - Push: Push-ups 4x10']])
})

test('reads German plans', () => {
  const page = [at(40, 40, 'Tag 1: Oberkörper', 12), ...table(70, [40, 200, 260], [['Übung', 'Sätze', 'Wdh.'], ['Liegestütze', '3', '10 bis 12'], ['Rudern', '3', '12'], ['Unterarmstütz', '2', '30 Sek.']])]
  assert.deepEqual(short(findProgram([page])), [['Tag 1: Oberkörper: Liegestütze 3x10-12 | Rudern 3x12 | Unterarmstütz 2x0.5min']])
})

test('weeks that start again are another plan in the same PDF', () => {
  const page = (title: string, week: number, name: string) => [
    at(40, 20, title, 20),
    at(40, 50, `Week ${week}`, 12),
    ...table(80, [40, 200, 260], [['Exercise', 'Sets', 'Reps'], [name, '3', '5'], ['Row', '3', '8']]),
  ]
  const found = findProgram([page('Four days', 1, 'Squat'), page('Four days', 2, 'Squat'), page('Six days', 1, 'Press'), page('Six days', 2, 'Press')])
  assert.deepEqual(found.parts.map((p) => [p.name, p.days.length]), [['Four days', 2], ['Six days', 2]])
})

test('finds nothing in food, warm-ups, talk or a scan', () => {
  const food = ['Protein 2 x 30 g', 'Creatine 3 x 5 g', 'Oats 4 x 80 g', 'Take 3 x 500 mg', 'Eat 3 x 10 almonds. Drink water.'].map((t, i) => at(40, 40 + i * 20, t))
  const talk = ['Most people grow with 3 sets of 10 reps.', 'If you can do 3 x 12, add weight.', 'For example 5 x 5 on the squat.'].map((t, i) => at(40, 40 + i * 20, t))
  const warm = [at(40, 40, 'General warm-up', 12), ...table(70, [40, 200, 260], [['Exercise', 'Sets', 'Reps'], ['Arm circles', '1', '10'], ['Leg swings', '1', '10'], ['Rotations', '1', '15']])]
  for (const page of [food, talk, warm]) assert.deepEqual(findProgram([page]).parts, [])
  assert.deepEqual(findProgram([[], []]), { parts: [], unread: [], hasText: false })
})

test('reads what one set asks for', () => {
  const read = (text: string, unit?: string) => {
    const a = readAmount(text, unit)
    return a && [a.unit, a.low, a.high]
  }
  assert.deepEqual(read('8–10'), ['reps', 8, 10])
  assert.deepEqual(read('10 each leg'), ['reps', 10, 10])
  assert.deepEqual(read('12,10,8'), ['reps', 10, 10])
  assert.deepEqual(read('30s'), ['min', 0.5, 0.5])
  assert.deepEqual(read('30', 'sec'), ['min', 0.5, 0.5])
  assert.deepEqual(read('5-10min'), ['min', 5, 10])
  assert.deepEqual(read('400 m'), ['km', 0.4, 0.4])
  for (const text of ['AMRAP', '', '0', '30 g', '20 kg', '9999', 'to failure', '2,5']) assert.equal(read(text), null, text)
})

test('the same exercise has one name, however it is written', () => {
  for (const name of ['Push-ups', 'PUSH UP', 'push ups', 'Push‑Up']) assert.equal(nameKey(name), nameKey('Push up'), name)
  assert.notEqual(nameKey('Leg press'), nameKey('Leg pres'))
  assert.equal(cleanName('A1. BARBELL RDL'), 'Barbell RDL')
  assert.equal(cleanName('• Lat Pulldown:'), 'Lat Pulldown')
  assert.equal(cleanName('CHEST-SUPPORTED T-BAR ROW'), 'Chest-supported T-bar row')
})
