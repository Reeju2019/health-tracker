import type { Unit, Work } from './types.ts'
import { videoId } from './video.ts'

/** One piece of text on a page, measured from the top left corner. */
export interface Piece {
  text: string
  x: number
  y: number
  width: number
  size: number
  /** Written sideways, as a label next to a table. */
  turned?: boolean
  /** The web address that this text links to. */
  link?: string
}

export interface FoundItem {
  name: string
  unit: Unit
  work: Work[]
  /** The YouTube video that the exercise's name links to. */
  video?: string
}

export interface FoundDay {
  name: string
  week: number | null
  items: FoundItem[]
}

/** A PDF can hold several programs, such as one for four and one for six days a week. */
export interface FoundPart {
  name: string
  days: FoundDay[]
}

export interface Found {
  parts: FoundPart[]
  /** Exercises that ask for no number, such as "as many as possible". */
  unread: string[]
  hasText: boolean
}

const MAX_DAYS = 400
const MAX_ITEMS = 40

const RANGE = String.raw`(\d+(?:[.,]\d+)?)(?:\s*(?:-|to|bis)\s*(\d+(?:[.,]\d+)?))?`
const SETS = /^(?:(?:working|work|hard|total|no\.? of|number of|#)\s*(?:of\s*)?)?(?:sets?|sätze|satz|serien|series)$/i
const REPS = /^(?:target\s*)?(?:reps?|rep\.? range|repetitions?|wdh\.?|wiederholungen|wiederh\.?|reps?\s*\/\s*(?:time|secs?|duration|distance)|reps? or time|time|duration|zeit|dauer)(?:\s*\((.*)\))?$/i
const NAME = /^(?:exercises?|movements?|lifts?|übung(?:en)?|exercise name|name)$/i
const WARM = /warm[\s-]*up|cool[\s-]*down|aufwärm|abwärm|mobility|dehn|stretch/i
const REST = /^(?:rest|off|recovery|ruhetag|pause|rest\s*(?:day)?s?.*)$/i
const WEEK = /^(?:.{0,24}\b)?(?:weeks?|wochen?)\s*#?\s*(\d{1,2})(?:\s*(?:-|to|bis|&|and|und)\s*(\d{1,2}))?\b/i
const DAY =
  /^(?:(?:day|tag|workout|session|training|einheit|trainingstag)\s*#?\s*(?:\d{1,2}|[a-h])\b|(?:mon|tues|wednes|thurs|fri|satur|sun)day|montag|dienstag|mittwoch|donnerstag|freitag|samstag|sonntag|(?:push|pull|legs?|upper|lower|full[\s-]*body|chest|back|shoulders?|arms?|core|abs|cardio|conditioning|ganzkörper|oberkörper|unterkörper|beine?|brust|rücken)\b)/i
const CARDIO = /\b(?:run(?:ning)?|jog(?:ging)?|walk(?:ing)?|cycl(?:e|ing)|bik(?:e|ing)|swim(?:ming)?|row(?:ing)?|elliptical|treadmill|hik(?:e|ing)|laufen|joggen|gehen|spazieren|radfahren|schwimmen|rudern|plank)\b/i
/** Words that begin a sentence, not the name of an exercise. */
const TALK =
  /^(?:for|if|do|doing|perform|take|then|with|when|use|add|try|and|or|the|your|you|start|aim|about|of|to|week|day|rest|total|sets?|reps?|example|e\.g|this|that|at|in|on|by|from|complete|repeat|each|every|we|it|is|are|be|woche|tag|pause|beispiel|mach|mache|dann|und|oder|wenn)\b/i
const NOT_REPS = /^\s*(?:kg|lbs?|g|mg|ml|l|kcal|cal|calories|%|€|\$|cups?|scoops?|tablets?|capsules?|servings?|portion\w*|meals?|x\s*bodyweight)(?![a-zäöü])/i

const flat = (s: string) => s.normalize('NFKC').replace(/[‐-―−]/g, '-').replace(/[×✕✖∗]/g, 'x').replace(/[’‘´`]/g, "'").replace(/\s+/g, ' ').trim()
const num = (s: string) => Number(s.replace(',', '.'))
const round = (n: number) => Math.round(n * 1000) / 1000

/** The same exercise, whether it is written "Push-Ups", "PUSH UP" or "Push ups". */
export const nameKey = (name: string) =>
  flat(name).toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim().split(' ').map((w) => (w.length > 3 ? w.replace(/(?<!s)s$/, '') : w)).join('').replace(/up(?:s)$/, 'up')

const SHORT = new Set(['RDL', 'RDLS', 'DB', 'DBS', 'BB', 'EZ', 'KB', 'SLDL', 'GHR', 'GHD', 'TRX', 'JM', 'BW', 'ATG', 'SSB', 'KH', 'LH', 'SZ', 'HIIT', 'LISS', 'ISO', 'T', 'V', 'Y', 'W', 'L', 'Z'])

/** A readable name: no list marks, no capitals for the whole name. */
export function cleanName(text: string): string {
  let s = flat(text)
    .replace(/^(?:[•●▪◦*·-]+\s*|\(?\d{1,2}[.)]\s+|[A-H]\d{0,2}[.):]\s*|[A-H]\d\s+|[A-H]\s+(?=\p{Lu}\p{Ll}+)(?!stance))+/iu, '')
    .replace(/[\s:*†‡,;=-]+$/, '')
    .trim()
  const letters = s.replace(/[^\p{L}]/gu, '')
  const shouted = letters === letters.toUpperCase() || (/^\p{Ll}/u.test(letters) && /^\S*\p{Lu}/u.test(s))
  if (shouted) {
    s = s.replace(/[\p{L}']+/gu, (w, at: number) => {
      const up = w.toUpperCase()
      const low = w.toLowerCase()
      if (SHORT.has(up) && (up.length > 1 || s[at + 1] === '-')) return up
      return at === 0 || !/\p{L}/u.test(s.slice(0, at)) ? low[0].toUpperCase() + low.slice(1) : low
    })
  }
  return (s.slice(0, 1).toUpperCase() + s.slice(1, 60)).trim()
}

function unitOf(word: string | undefined): { unit: Unit; times: number } | null {
  const w = (word ?? '').toLowerCase()
  if (!w || /^(?:reps?|wdh|wiederholungen|steps?|x)$/.test(w)) return { unit: 'reps', times: 1 }
  if (/^(?:s|secs?|seconds?|sek\w*|"|'')$/.test(w)) return { unit: 'min', times: 1 / 60 }
  if (/^(?:mins?|minutes?|minuten?|')$/.test(w)) return { unit: 'min', times: 1 }
  if (/^(?:h|hrs?|hours?|std|stunden?)$/.test(w)) return { unit: 'min', times: 60 }
  if (/^(?:km|kms|kilomet\w+)$/.test(w)) return { unit: 'km', times: 1 }
  if (/^(?:m|met(?:er|re)s?)$/.test(w)) return { unit: 'km', times: 0.001 }
  if (/^(?:mi|miles?)$/.test(w)) return { unit: 'km', times: 1.609 }
  if (/^(?:yd|yds|yards?)$/.test(w)) return { unit: 'km', times: 0.000914 }
  return null
}

const AMOUNT = new RegExp(String.raw`^${RANGE}\s*("|''|'|[a-zäöü]+)?`, 'i')
const LIST = /^\d{1,3}(?:\s*[,/]\s*\d{1,3}){1,9}(?![\d-])/

/** Read what one set asks for: "8-10", "12,10,8", "30 sec", "400 m". Null when it names no number. */
export function readAmount(text: string, fallback = ''): { unit: Unit; low: number; high: number; rest: string } | null {
  const s = flat(text).replace(/^(?:à|a|x|of|@)\s+/i, '')
  const list = LIST.exec(s)?.[0]
  if (list && !/^\d+,\d$/.test(list)) {
    const all = list.split(/[,/]/).map(Number)
    const middle = Math.round(all.reduce((a, b) => a + b, 0) / all.length)
    return middle > 0 && middle <= 300 ? { unit: 'reps', low: middle, high: middle, rest: s.slice(list.length) } : null
  }
  const m = AMOUNT.exec(s)
  if (!m || NOT_REPS.test(s.slice(m[1].length + (m[2] ? s.indexOf(m[2], m[1].length) - m[1].length + m[2].length : 0)))) return null
  const known = m[3] ? unitOf(m[3]) : null
  const kind = known ?? unitOf(fallback) ?? unitOf('')!
  const a = num(m[1])
  const b = m[2] ? num(m[2]) : a
  const low = round(Math.min(a, b) * kind.times)
  const high = round(Math.max(a, b) * kind.times)
  if (!(low > 0) || high > (kind.unit === 'reps' ? 300 : 360) || (kind.unit === 'reps' && !(Number.isInteger(low) && Number.isInteger(high)))) return null
  return { unit: kind.unit, low, high, rest: s.slice(m[0].length - (m[3] && !known ? m[3].length : 0)) }
}

function readSets(text: string): number | null {
  const m = /^(\d{1,2})(?:\s*-\s*\d{1,2})?\s*(?:x|sets?|sätze)?$/i.exec(flat(text))
  const n = m ? Number(m[1]) : 0
  return n >= 1 && n <= 20 ? n : null
}

interface Cell {
  text: string
  link?: string
  x: number
  right: number
  y: number
  size: number
}
interface Line {
  y: number
  size: number
  cells: Cell[]
}

const videoIn = (cells: Cell[]) => {
  for (const c of cells) {
    const video = c.link && videoId(c.link)
    if (video) return { video }
  }
  return {}
}

/** Put the pieces of a page back into lines, and each line into cells that are clearly apart. */
export function toLines(pieces: Piece[]): Line[] {
  const seen = new Set<string>()
  const kept = pieces.filter((p) => {
    // Some programs print a text twice for a shadow.
    const key = `${p.text}|${Math.round(p.x / 3)}|${Math.round(p.y / 3)}`
    if (p.turned || !p.text.trim() || seen.has(key)) return false
    seen.add(key)
    return true
  })
  const lines: Line[] = []
  for (const p of kept.sort((a, b) => a.y - b.y || a.x - b.x)) {
    const cell: Cell = { text: p.text, x: p.x, right: p.x + p.width, y: p.y, size: p.size, link: p.link }
    const line = lines.findLast((l) => Math.abs(l.y - p.y) < 0.35 * Math.min(l.size, p.size))
    if (line) line.cells.push(cell)
    else lines.push({ y: p.y, size: p.size, cells: [cell] })
  }
  for (const line of lines) {
    const joined: Cell[] = []
    for (const c of line.cells.sort((a, b) => a.x - b.x)) {
      const last = joined.at(-1)
      const gap = last ? c.x - last.right : 0
      const size = Math.min(c.size, last?.size ?? c.size)
      if (last && gap < 0.55 * size && !(/^[\d-]+$/.test(last.text.trim()) && /^\d+$/.test(c.text.trim()) && gap > 0.3 * size)) {
        last.text += (gap > 0.12 * size && !/\s$/.test(last.text) ? ' ' : '') + c.text
        last.right = Math.max(last.right, c.right)
        last.link ??= c.link
      } else joined.push({ ...c })
    }
    line.cells = joined.map((c) => ({ ...c, text: flat(c.text) })).filter((c) => c.text)
  }
  return lines.filter((l) => l.cells.length).sort((a, b) => a.y - b.y)
}

interface Table {
  top: number
  bottom: number
  left: number
  right: number
  name: Cell
  sets: Cell
  reps: Cell
  columns: Cell[]
  /** The day's name, when it stands where "Exercise" would be. */
  title: string | null
  /** The unit that the column for reps names, such as "sec". */
  unit: string
}

/** How far a cell is from lining up with a column, whether it is set left, right or in the middle. */
const off = (cell: Cell, column: Cell) =>
  cell.x >= column.x - 1 && cell.right <= column.right + 1 ? 0 : Math.min(Math.abs(cell.x - column.x), Math.abs(cell.right - column.right), Math.abs(cell.x + cell.right - column.x - column.right) / 2)

const columnOf = (c: Cell, t: Table) => [t.name, t.sets, t.reps, ...t.columns].reduce((a, b) => (off(c, b) < off(c, a) - 0.01 ? b : a))
const same = (a: Cell, b: Cell) => a === b || (a.x < b.right && b.x < a.right)

/** Headings of tables: a column for sets next to one for reps. */
function findTables(lines: Line[]): Table[] {
  const cells = lines.flatMap((l) => l.cells)
  const near = (a: Cell, b: Cell, reach: number) => Math.abs(a.y - b.y) < reach * Math.max(a.size, b.size)
  const isWarm = (c: Cell) => WARM.test(c.text) || cells.some((o) => o !== c && near(o, c, 1.7) && same(o, c) && WARM.test(o.text))
  const tables: Table[] = []
  for (const reps of cells) {
    const unit = REPS.exec(reps.text)
    if (!unit) continue
    const sets = cells
      .filter((c) => c !== reps && SETS.test(c.text) && near(c, reps, 1.5) && !isWarm(c))
      .sort((a, b) => Math.abs(a.x - reps.x) - Math.abs(b.x - reps.x))[0]
    if (!sets || tables.some((t) => t.sets === sets)) continue
    const start = Math.min(sets.x, reps.x)
    // Another table on the same line ends where its own reps are.
    const before = tables.filter((t) => near(t.reps, reps, 1.5) && t.reps.right < start)
    const from = Math.max(0, ...before.map((t) => t.reps.right))
    const row = cells.filter((c) => near(c, sets, 1.3) && c.size < 1.4 * sets.size && c.x >= from)
    const columns: Cell[] = []
    for (const c of [...row].sort((a, b) => a.x - b.x)) {
      const last = columns.at(-1)
      if (last && same(last, c)) Object.assign(last, { x: Math.min(last.x, c.x), right: Math.max(last.right, c.right), text: `${last.text} ${c.text}` })
      else columns.push({ ...c })
    }
    const left = row.filter((c) => c.right <= start && /\p{L}/u.test(c.text) && !SETS.test(c.text) && !isWarm(c)).sort((a, b) => a.x - b.x)
    const known = left.find((c) => NAME.test(c.text))
    const plain = left.find((c) => !WEEK.test(c.text) && !/^(?:rpe|rir|rest|tempo|load|weight|notes?|order|#)\b/i.test(c.text))
    const name = known ?? plain ?? left[0]
    const column = name ? columns.find((c) => same(c, name)) : undefined
    tables.push({
      top: Math.max(sets.y, reps.y, name?.y ?? 0),
      bottom: Infinity,
      left: from,
      right: Infinity,
      name: column ?? { text: '', x: from, right: start - 1, y: sets.y, size: sets.size },
      sets,
      reps,
      columns,
      title: known || !plain ? null : cleanName(plain.text),
      unit: unit[1] ?? (/time|zeit|dauer|duration/i.test(reps.text) && !/rep/i.test(reps.text) ? 'min' : /secs?/i.test(reps.text) ? 'sec' : ''),
    })
  }
  for (const t of tables) {
    for (const o of tables) {
      if (o === t) continue
      if (near(o.sets, t.sets, 1.5)) {
        if (o.name.x > t.reps.x) t.right = Math.min(t.right, o.name.x - 1)
      } else if (o.top > t.top && o.name.x < t.reps.right && t.name.x < o.reps.right) t.bottom = Math.min(t.bottom, o.top - o.sets.size)
    }
  }
  for (const t of tables) widen(lines, t)
  return tables.sort((a, b) => a.top - b.top || a.left - b.left)
}

/** Headings are often centred above numbers that are not. A row with a cell for each column shows where the columns really are. */
function widen(lines: Line[], t: Table) {
  t.columns = t.columns.filter((c) => c.x < t.right)
  const wide = t.columns.map((c) => ({ ...c }))
  for (const l of lines) {
    const cells = l.y > t.top + 0.3 * t.sets.size && l.y < t.bottom ? l.cells.filter((c) => c.x >= t.left - 1 && c.x < t.right) : []
    if (cells.length === wide.length) cells.forEach((c, i) => Object.assign(wide[i], { x: Math.min(wide[i].x, c.x), right: Math.max(wide[i].right, c.right) }))
  }
  if (wide.some((c, i) => i > 0 && c.x < wide[i - 1].right)) return
  const now = (old: Cell) => wide[t.columns.findIndex((c) => same(c, old))] ?? old
  Object.assign(t, { name: now(t.name), sets: now(t.sets), reps: now(t.reps), columns: wide })
}

interface Row {
  y: number
  item: FoundItem | null
  name: string
}

/** The rows of a table: numbers under sets and reps, with the nearest name. A name can take two lines. */
function readRows(lines: Line[], t: Table): Row[] {
  const inside = lines.filter((l) => l.y > t.top + 0.3 * t.sets.size && l.y < t.bottom).map((l) => ({ ...l, cells: l.cells.filter((c) => c.x >= t.left - 1 && c.x < t.right) }))
  const rows: { y: number; size: number; sets: string; reps: string; names: Cell[] }[] = []
  const names: Cell[] = []
  for (const line of inside) {
    const under = (column: Cell) => line.cells.filter((c) => same(columnOf(c, t), column))
    const sets = under(t.sets).find((c) => readSets(c.text) !== null || /^(?:n\/?a|-)$/i.test(c.text))
    const asked = under(t.reps).filter((c) => c !== sets)
    const reps = asked.find((c) => /\d/.test(c.text)) ?? asked[0]
    if (sets && reps) rows.push({ y: line.y, size: Math.max(sets.size, reps.size), sets: sets.text, reps: reps.text, names: [] })
    names.push(...line.cells.filter((c) => c !== sets && c !== reps && /\p{L}/u.test(c.text) && same(columnOf(c, t), t.name) && !REST.test(c.text)))
  }
  for (const c of names) {
    const row = rows.reduce<(typeof rows)[number] | null>((a, b) => (!a || Math.abs(b.y - c.y) < Math.abs(a.y - c.y) ? b : a), null)
    if (row && Math.abs(row.y - c.y) < 1.9 * Math.max(row.size, c.size)) row.names.push(c)
  }
  return rows.flatMap((r) => {
    const name = cleanName(r.names.sort((a, b) => a.y - b.y || a.x - b.x).map((c) => c.text).join(' '))
    if (name.replace(/[^\p{L}]/gu, '').length < 3) return []
    const amount = readAmount(r.reps, t.unit)
    const sets = readSets(r.sets) ?? (amount && amount.unit !== 'reps' && !/\d/.test(r.sets) ? 1 : null)
    if (sets === null) return []
    return [{ y: r.y, name, item: amount && { name, unit: amount.unit, work: [{ sets, low: amount.low, high: amount.high }], ...videoIn(r.names) } }]
  })
}

/** Labels beside a table name its days, either next to a day's first row or in the middle of its rows. */
function splitByLabels(rows: Row[], labels: { text: string; top: number; middle: number }[], size: number): { name: string | null; rows: Row[] }[] {
  if (!labels.length || !rows.length) return [{ name: null, rows }]
  const atTop = labels.map((l, i) => rows.filter((r) => (i === 0 || r.y >= l.top - 0.8 * size) && (i === labels.length - 1 || r.y < labels[i + 1].top - 0.8 * size)))
  const inMiddle: Row[][] = []
  let next = 0
  labels.forEach((l, i) => {
    const last = rows.length - (labels.length - 1 - i)
    let end = next
    for (let e = next; e < last; e++) if (Math.abs((rows[next].y + rows[e].y) / 2 - l.middle) <= Math.abs((rows[next].y + rows[end].y) / 2 - l.middle)) end = e
    if (i === labels.length - 1) end = rows.length - 1
    inMiddle.push(rows.slice(next, end + 1))
    next = end + 1
  })
  const miss = (groups: Row[][], at: (g: Row[], i: number) => number) => (groups.some((g) => !g.length) ? Infinity : groups.reduce((sum, g, i) => sum + Math.abs(at(g, i)), 0))
  const top = miss(atTop, (g, i) => g[0].y - labels[i].top)
  const middle = miss(inMiddle, (g, i) => (g[0].y + g.at(-1)!.y) / 2 - labels[i].middle)
  const groups = top === Infinity && middle === Infinity ? [rows] : top <= middle ? atTop : inMiddle
  return groups.map((g, i) => ({ name: cleanName(labels[i].text), rows: g }))
}

const INLINE = new RegExp(
  String.raw`(?:^|[\s(:|-])(\d{1,2})(?:\s*-\s*\d{1,2})?\s*(?:x\s*|\*\s*|(?:working\s+)?(?:sets?|sätze|satz)\s*(?:of|x|à|a|mit|with|,|/|-)?\s*)(?=\d)`,
  'i',
)
const ALONE = new RegExp(String.raw`(?:^|\s)${RANGE}\s*(km|k|mi|miles?|min|mins|minutes?|minuten)\b`, 'i')

/** One exercise on a line of its own, such as "Push-ups 3 x 10" or "3 sets of 10 push-ups". */
function readLine(line: Line): FoundItem | null {
  const text = line.cells.map((c) => c.text).join('  ')
  if (text.split(/\s+/).length > 22 || /[a-zäöü]{3}[.!?]\s+\p{Lu}/u.test(text)) return null
  const m = INLINE.exec(text)
  let before: string
  let after: string
  let work: Work
  let unit: Unit
  if (m) {
    const sets = Number(m[1])
    const amount = readAmount(text.slice(m.index + m[0].length))
    if (!amount || sets < 1 || sets > 20) return null
    before = text.slice(0, m.index)
    after = amount.rest
    work = { sets, low: amount.low, high: amount.high }
    unit = amount.unit
  } else {
    // "Run 5 km" has no sets. Accept it only for what is measured that way.
    const a = ALONE.exec(text)
    if (!a || !CARDIO.test(text) || text.split(/\s+/).length > 8) return null
    const amount = readAmount(text.slice(a.index).trim())
    if (!amount) return null
    before = text.slice(0, a.index)
    after = amount.rest
    work = { sets: 1, low: amount.low, high: amount.high }
    unit = amount.unit
  }
  const parts = before.split(/\s{2,}/).filter((p) => /\p{L}{3}/u.test(p) && !DAY.test(p.replace(/\s.*$/, '')) )
  let name = cleanName((parts[0] ?? before).replace(/\s+(?:for|do|à|with|mit|je)$/i, ''))
  if (!/\p{L}{3}/u.test(name)) {
    const rest = after.replace(/^\s*(?:reps?|wdh\.?|repetitions?|wiederholungen)?\s*(?:of|x|each|on|per side|per leg)?\s*/i, '')
    name = cleanName(rest.split(/\s{2,}|\s+(?:with|at|@|then|mit|bei)\s+|[,(;|]|\s-\s/i)[0])
  }
  if (!/\p{L}{3}/u.test(name) || TALK.test(name) || /[.!?]/.test(name) || name.split(' ').length > 7 || /\d\s*(?:%|kg|kcal)/.test(name)) return null
  return { name, unit, work: [work], ...videoIn(line.cells) }
}

interface Label {
  text: string
  top: number
  middle: number
}

/** Names of days in a column to the left of the exercises. */
function findLabels(pieces: Piece[], lines: Line[], t: Table): Label[] {
  if (t.title !== null || !t.name.text) return []
  const size = t.sets.size
  const inside = lines.filter((l) => l.y > t.top + 0.3 * size && l.y < t.bottom).flatMap((l) => l.cells).filter((c) => c.x >= t.left - 1 && c.right < Math.min(t.sets.x, t.reps.x) && /\p{L}{2}/u.test(c.text))
  const names = inside.filter((c) => same(c, t.name))
  const edge = names.length ? Math.min(...names.map((c) => c.x)) : t.left
  const hasColumn = t.columns.some((c) => c.right < t.name.x)
  const labels: Label[] = []
  for (const c of inside) {
    const beside = hasColumn ? columnOf(c, t).right < t.name.x : c.right < edge - 0.2 * size
    if (!beside || REST.test(c.text)) continue
    const last = labels.at(-1)
    if (last && c.y - (2 * last.middle - last.top) < 1.7 * c.size) Object.assign(last, { text: `${last.text} ${c.text}`, middle: (last.top + c.y) / 2 })
    else labels.push({ text: c.text, top: c.y, middle: c.y })
  }
  if (!labels.length) {
    for (const p of pieces) {
      if (!p.turned || p.x > t.name.x || p.y < t.top || p.y - p.width > t.bottom || !/\p{L}{2}/u.test(p.text) || REST.test(flat(p.text))) continue
      labels.push({ text: p.text, top: p.y - p.width, middle: p.y - p.width / 2 })
    }
  }
  return labels.sort((x, y) => x.middle - y.middle)
}

interface Raw extends FoundDay {
  weeks: Weeks
  heading: string
}
type Weeks = [number, number] | null

/** The last week named at or above a height on the page. */
function weekAt(lines: Line[], y: number, before: Weeks): Weeks {
  let weeks = before
  for (const c of lines.filter((l) => l.y <= y).flatMap((l) => l.cells)) {
    const m = c.text.length <= 48 && !/[.!?]$/.test(c.text) ? WEEK.exec(c.text) : null
    if (m) weeks = [Number(m[1]), Math.max(Number(m[1]), Number(m[2] ?? m[1]))]
  }
  return weeks
}

/** The title of a page is clearly larger than most of its text. */
function headingOf(lines: Line[]): string | null {
  const cells = lines.flatMap((l) => l.cells)
  const middle = cells.map((c) => c.size).sort((a, b) => a - b)[cells.length >> 1]
  const big = cells.filter((c) => c.size > 1.25 * middle && /\p{L}{3}/u.test(c.text) && c.text.length < 80 && !WEEK.test(c.text) && !DAY.test(c.text))
  return big.length ? big.reduce((a, b) => (b.size > a.size ? b : a)).text : null
}

/** Same exercise twice in a day, such as heavy and light sets, is one exercise with more work. */
function addItem(day: FoundDay, item: FoundItem) {
  const twin = day.items.find((i) => i.unit === item.unit && nameKey(i.name) === nameKey(item.name))
  if (twin) {
    twin.work.push(...item.work)
    twin.video ??= item.video
  } else if (day.items.length < MAX_ITEMS) day.items.push({ ...item, work: [...item.work] })
}

const hasSame = (day: FoundDay, items: FoundItem[]) => items.some((i) => day.items.some((x) => nameKey(x.name) === nameKey(i.name)))

/** Find the training days in the text of a PDF. It knows tables and simple lines, not free text. */
export function findProgram(pages: Piece[][]): Found {
  const fromTables: Raw[] = []
  const fromLines: Raw[] = []
  const unread = new Set<string>()
  let hasText = false
  let weeks: Weeks = null
  let heading = ''
  let open: { table: Table; page: number } | null = null
  let lineDay: Raw | null = null

  pages.forEach((pieces, page) => {
    const lines = toLines(pieces)
    if (lines.some((l) => l.cells.some((c) => /\p{L}{3}/u.test(c.text)))) hasText = true
    const tables = findTables(lines)
    heading = headingOf(lines) ?? heading

    // A long table goes on at the top of the next page, sometimes without its heading.
    if (!tables.length && open?.page === page - 1) {
      const rows = readRows(lines, { ...open.table, top: -Infinity, bottom: Infinity })
      const day = fromTables.at(-1)
      if (day && rows.length) {
        for (const r of rows) if (r.item) addItem(day, r.item)
        open = { table: open.table, page }
      }
    }

    const ends: { top: number; end: number }[] = []
    tables.forEach((t, n) => {
      const size = t.sets.size
      const rows = readRows(lines, t)
      const start = Math.max(0, ...ends.filter((e) => e.top < t.top - size).map((e) => e.end))
      ends.push({ top: t.top, end: rows.at(-1)?.y ?? t.top })
      // The nearest short line above the table names the day, unless the table does.
      const above = lines
        .filter((l) => l.y > start + 0.5 * size && l.y < t.top - 1.35 * size && t.top - l.y < 9 * size)
        .flatMap((l) => l.cells)
        .filter((c) => /\p{L}{2}/u.test(c.text) && c.text.split(' ').length <= 8)
      const dayAbove = above.findLast((c) => DAY.test(c.text)) ?? above.findLast((c) => !WEEK.test(c.text) && c.text !== heading && !/[.!?]$/.test(c.text))
      const now = weekAt(lines, t.top + 0.4 * size, weeks)
      const before = open
      open = { table: t, page }
      if (WARM.test(t.title ?? dayAbove?.text ?? '')) return
      for (const g of splitByLabels(rows, findLabels(pieces, lines, t), size)) {
        const name = t.title ?? g.name ?? (dayAbove ? cleanName(dayAbove.text) : '')
        for (const r of g.rows) if (!r.item) unread.add(r.name)
        const items = g.rows.flatMap((r) => (r.item ? [r.item] : []))
        if (!items.length || WARM.test(name)) continue
        const last = fromTables.at(-1)
        const goesOn = last && !name && n === 0 && !above.length && before?.page === page - 1 && !hasSame(last, items)
        const day: Raw = goesOn ? last : { name, week: null, weeks: now, heading, items: [] }
        for (const i of items) addItem(day, i)
        if (!goesOn) fromTables.push(day)
      }
    })

    for (const line of lines) {
      const text = line.cells.map((c) => c.text).join(' ')
      const now = weekAt(lines, line.y, weeks)
      const item = readLine(line)
      if (item) {
        if (!lineDay || (lineDay.items.length && lineDay.weeks !== now && String(lineDay.weeks) !== String(now))) lineDay = { name: '', week: null, weeks: now, heading, items: [] }
        if (!fromLines.includes(lineDay)) fromLines.push(lineDay)
        addItem(lineDay, item)
      } else if (DAY.test(text) && text.split(' ').length <= 7 && !/[.!?]$/.test(text)) {
        lineDay = { name: cleanName(text), week: null, weeks: now, heading, items: [] }
      }
    }
    weeks = weekAt(lines, Infinity, weeks)
  })

  const count = (days: Raw[]) => days.reduce((n, d) => n + d.items.length, 0)
  const days = count(fromTables) >= 3 ? fromTables : count(fromLines) >= 3 ? fromLines : []
  return { parts: toParts(days), unread: days === fromTables ? [...unread] : [], hasText }
}

/** Weeks that start again belong to another program in the same PDF. */
function toParts(days: Raw[]): FoundPart[] {
  const groups: Raw[][] = []
  for (const day of days.filter((d) => d.items.length)) {
    const last = groups.at(-1)?.at(-1)
    if (!last || (day.weeks && last.weeks && day.weeks[0] < last.weeks[0])) groups.push([])
    groups.at(-1)!.push(day)
  }
  return groups.map((group, n) => {
    const out: FoundDay[] = []
    for (let i = 0; i < group.length; ) {
      // "Weeks 1-4" once in the PDF means the same days four times.
      const weeks = group[i].weeks
      let end = i + 1
      while (end < group.length && group[end].weeks?.[0] === weeks?.[0] && group[end].weeks?.[1] === weeks?.[1]) end++
      const [from, to] = weeks && weeks[1] - weeks[0] < 52 ? weeks : [0, 0]
      for (let w = from; w <= to; w++) {
        for (const d of group.slice(i, end)) {
          if (out.length < MAX_DAYS) out.push({ name: d.name || `Day ${out.length + 1}`, week: weeks ? w : null, items: d.items })
        }
      }
      i = end
    }
    const titles = groups.map((g) => g[0].heading)
    const own = titles[n] && titles.filter((t) => t === titles[n]).length === 1
    return { name: own ? titles[n].slice(0, 80) : `Part ${n + 1}`, days: out }
  })
}
