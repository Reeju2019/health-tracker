// Uses the test app on a connected Android phone or emulator the way a person would:
// real touches, typing, the back gesture and restarts. It erases the test app's data only.
//
//   npm run android && (cd android && ./gradlew installDebug)
//   npm run test:phone            # add -- <serial> when several devices are connected
import { execFileSync } from 'node:child_process'
import path from 'node:path'

const APP = 'com.reeju.healthtracker.debug'
const PORT = 9455
const sdk = process.env.ANDROID_HOME
const ADB = sdk ? path.join(sdk, 'platform-tools', 'adb') : 'adb'
const serial = process.argv[2]
const adb = (...args) => execFileSync(ADB, [...(serial ? ['-s', serial] : []), ...args], { encoding: 'utf8' }).trim()
const wait = (ms) => new Promise((r) => setTimeout(r, ms))

let socket
let nextId = 0
const waiting = new Map()
const errors = []

const send = (method, params = {}) =>
  new Promise((resolve, reject) => {
    waiting.set(++nextId, { resolve, reject })
    socket.send(JSON.stringify({ id: nextId, method, params }))
  })

async function run(expression) {
  const r = await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true })
  if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description ?? r.exceptionDetails.text)
  return r.result.value
}

/** Start the app and connect to its screen. */
async function open() {
  adb('shell', 'am', 'start', '-W', '-n', `${APP}/com.reeju.healthtracker.MainActivity`)
  for (let i = 0; i < 40; i++) {
    await wait(250)
    try {
      adb('forward', `tcp:${PORT}`, `localabstract:webview_devtools_remote_${adb('shell', 'pidof', APP)}`)
      const page = (await (await fetch(`http://127.0.0.1:${PORT}/json`)).json()).find((p) => p.type === 'page')
      socket = new WebSocket(page.webSocketDebuggerUrl)
      await new Promise((resolve, reject) => Object.assign(socket, { onopen: resolve, onerror: reject }))
      break
    } catch {
      if (i === 39) throw new Error('The test app did not open. Is it installed, and is the phone unlocked?')
    }
  }
  socket.onmessage = ({ data }) => {
    const m = JSON.parse(data)
    if (m.id) {
      const { resolve, reject } = waiting.get(m.id)
      waiting.delete(m.id)
      if (m.error) reject(new Error(m.error.message))
      else resolve(m.result)
    } else if (m.method === 'Runtime.exceptionThrown') {
      errors.push(m.params.exceptionDetails.exception?.description ?? m.params.exceptionDetails.text)
    }
  }
  await send('Runtime.enable')
  await until('the first screen', `!!document.querySelector('main h1')`)
}

async function until(what, expression, ms = 6000) {
  for (const end = Date.now() + ms; Date.now() < end; await wait(60)) if (await run(expression)) return
  throw new Error(`Waited for ${what}. The screen shows:\n${await run('document.body.innerText')}`)
}
const text = (s) => JSON.stringify(s)
const sees = (s) => until(text(s), `document.body.innerText.includes(${text(s)})`)
const gone = (s) => until(`${text(s)} to go away`, `!document.body.innerText.includes(${text(s)})`)
const check = async (what, expression) => {
  if (!(await run(expression))) throw new Error(`Not true: ${what}`)
}

/** Touch something by its name. Fails if it is missing, off the screen, or covered. */
async function tap(name) {
  const find = `(() => {
    const top = [...document.querySelectorAll('dialog[open]')].at(-1) ?? document
    const all = [...top.querySelectorAll('button, label, input, a')]
    const names = (e) => [e.getAttribute('aria-label'), e.textContent.trim()]
    return all.find((e) => names(e).includes(${text(name)})) ?? all.find((e) => names(e).some((n) => n?.startsWith(${text(name)})))
  })()`
  await until(`something named ${text(name)}`, `!!${find}`)
  // The keyboard may still be sliding in, so look again until the screen is still.
  let at = null
  for (let i = 0; i < 20 && !at; i++) {
    await run(`${find}.scrollIntoView({ block: 'center' })`)
    await wait(100)
    at = await run(`(() => {
      const e = ${find}, r = e.getBoundingClientRect(), x = r.x + r.width / 2, y = r.y + r.height / 2
      const hit = document.elementFromPoint(x, y)
      return hit && (e.contains(hit) || hit.contains(e)) ? { x, y } : null
    })()`)
  }
  if (!at) throw new Error(`${text(name)} is covered or off the screen`)
  await run(`window.clicked = false; addEventListener('click', () => (window.clicked = true), { capture: true, once: true })`)
  await send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [at] })
  await send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
  // Some phones take a moment to turn a touch into a click. Scrolling earlier would move the click to something else.
  await until(`the tap on ${text(name)} to arrive`, 'window.clicked', 2000)
  await wait(60)
}

async function type(selector, value) {
  await until(`the field ${selector}`, `!!document.querySelector(${text(selector)})`)
  await run(`(() => { const e = document.querySelector(${text(selector)}); e.scrollIntoView({ block: 'center' }); e.focus(); e.select() })()`)
  await send('Input.insertText', { text: value })
  await wait(60)
}

async function checkAmountErrors(selector, submit, unit) {
  const cases = [
    ['100000', 'Enter a number below 100,000.'],
    ['0', 'Enter a number above 0.'],
    ['1..2', 'Use digits with at most one comma or point.'],
  ]
  if (unit === 'reps') {
    cases.push(['100,000', 'Enter a number below 100,000.'], ['2.5', 'Enter a whole number.'])
  } else {
    cases.push(['1,234', '1,234 can mean two things. Type 1234 or 1.23.'], ['0.001', 'That rounds to 0. Try 0.01 or more.'])
  }
  for (const [value, message] of cases) {
    await type(selector, value)
    await tap(submit)
    await sees(message)
  }
}

const back = async () => {
  adb('shell', 'input', 'keyevent', 'KEYCODE_BACK')
  await wait(500)
}
/** The app that the phone shows now. */
const inFront = () => adb('shell', 'dumpsys', 'activity', 'activities').match(/^.*ResumedActivity.*$/m)?.[0] ?? ''
const restart = async () => {
  // Android writes a change to disk about a second after it is made.
  await wait(2000)
  socket.close()
  adb('shell', 'am', 'force-stop', APP)
  await open()
}
const state = () => run(`JSON.parse(localStorage['health-tracker:v1'])`)

/** Hand files to the app as if they were chosen in the phone's file picker. */
const choose = (accept, files) =>
  run(`(() => {
    const input = document.querySelector('input[type=file][accept*="${accept}"]')
    const chosen = new DataTransfer()
    for (const [name, body] of ${JSON.stringify(files)}) chosen.items.add(new File([body], name))
    input.files = chosen.files
    input.dispatchEvent(new Event('change', { bubbles: true }))
  })()`)

/** Make a PDF. Each page is a list of texts with their size and place, counted from the bottom left, and sometimes a link. */
function makePdf(pages) {
  const kids = pages.map((_, i) => `${4 + i * 2} 0 R`).join(' ')
  const parts = ['<</Type/Catalog/Pages 2 0 R>>', `<</Type/Pages/Kids[${kids}]/Count ${pages.length}>>`, '<</Type/Font/Subtype/Type1/BaseFont/Helvetica>>']
  for (const [i, page] of pages.entries()) {
    const draw = page.map(([size, x, y, words]) => `BT /F ${size} Tf ${x} ${y} Td (${words}) Tj ET`).join('\n')
    const links = page.flatMap(([size, x, y, words, link]) =>
      link ? `<</Type/Annot/Subtype/Link/Rect[${x} ${y - size / 4} ${x + words.length * size * 0.6} ${y + size}]/A<</S/URI/URI(${link})>>>>` : [],
    )
    parts.push(`<</Type/Page/Parent 2 0 R/MediaBox[0 0 595 842]/Resources<</Font<</F 3 0 R>>>>/Annots[${links.join('')}]/Contents ${5 + i * 2} 0 R>>`)
    parts.push(`<</Length ${draw.length}>>stream\n${draw}\nendstream`)
  }
  let pdf = '%PDF-1.7\n'
  const offsets = parts.map((part, i) => {
    const at = pdf.length
    pdf += `${i + 1} 0 obj${part}endobj\n`
    return String(at).padStart(10, '0')
  })
  const start = pdf.length
  return `${pdf}xref\n0 ${parts.length + 1}\n0000000000 65535 f \n${offsets.map((o) => `${o} 00000 n \n`).join('')}trailer<</Size ${parts.length + 1}/Root 1 0 R>>\nstartxref\n${start}\n%%EOF`
}

/** A made-up training day: a title above a table. A fourth cell is the address that the exercise links to. */
const trainingDay = (y, name, rows) => [
  [16, 60, y, name],
  ...[['Exercise', 'Sets', 'Reps'], ...rows].flatMap((cells, i) => cells.slice(0, 3).map((words, c) => [11, [60, 300, 380][c], y - 30 - i * 20, words, c === 0 ? cells[3] : undefined])),
]

/** Move everything one day into the past, as if the owner came back tomorrow. */
async function nextDay() {
  // A change must be stored before it is moved.
  await wait(500)
  await run(`(() => {
    const shift = (d) => { const t = new Date(d + 'T12:00'); t.setDate(t.getDate() - 1); return t.toLocaleDateString('sv') }
    const s = JSON.parse(localStorage['health-tracker:v1'])
    s.activeDays = s.activeDays.map(() => true)
    for (const l of s.logs) l.day = shift(l.day)
    for (const w of s.weights) w.day = shift(w.day)
    for (const g of s.goals) g.start = shift(g.start)
    if (s.program) s.program.from.day = shift(s.program.from.day)
    s.plans = Object.fromEntries(Object.entries(s.plans).map(([d, p]) => [shift(d), p]))
    localStorage['health-tracker:v1'] = JSON.stringify(s)
  })()`)
  await restart()
}

const steps = {
  async 'first setup, with the back gesture'() {
    await sees('Step 1 of 3')
    await tap('Pull-ups')
    await tap('Walking')
    await checkAmountErrors('.level input', 'Next', 'reps')
    await type('.level input', '10')
    await tap('Next')
    await sees('Which days are free?')
    await back()
    await sees('Step 1 of 3')
    await check('the choices were kept', `document.querySelectorAll('.rows li.on').length === 4`)
    await tap('Next')
    for (const day of ['Saturday', 'Sunday']) await tap(day)
    await tap('Next')
    await tap('Start the climb')
    await sees('Enter a whole number for the target.')
    await checkAmountErrors('#goal-target', 'Start the climb', 'reps')
    await type('#goal-target', '5')
    await sees('You can already do about 10 reps')
    await type('#goal-target', '50')
    await sees('Your first target is about 10 reps')
    await tap('Start the climb')
    await sees('0 of 10 reps')
  },
  async 'logging, undo and finishing a day'() {
    await tap('Add 5 reps to Push-ups')
    await sees('5 of 10 reps')
    await sees('50% of the way up')
    await tap('Undo')
    await sees('0 of 10 reps')
    await tap('Mark Push-ups done')
    await sees('You made it!')
    await tap('Push-ups: enter an exact amount')
    await tap('Add')
    await sees('Enter a whole number.')
    await checkAmountErrors('#log-amount', 'Add', 'reps')
    await type('#log-amount', '7')
    await tap('Add')
    await sees('17 of 10 reps')
    await tap('Push-ups: enter an exact amount')
    await sees('Logged today')
    await tap('Delete 7 reps')
    await back()
    await sees('10 of 10 reps')
    await tap('Squats: enter an exact amount')
    await tap('Yesterday')
    await type('#log-amount', '20')
    await tap('Add')
    const s = await state()
    await check('yesterday has the 20 squats', String(s.logs.some((l) => l.exerciseId === 'squats' && l.amount === 20 && l.day < s.logs[0].day)))
  },
  async 'every kind of goal'() {
    await tap('Goals')
    await sees('Best day so far: 10 reps')
    await sees('1 stage climbed')
    await tap('Push harder')
    await sees('Pushing harder')
    await tap('Go gently again')
    await gone('Pushing harder')
    await tap('Move the date')
    await sees('On track for')

    await tap('Add a goal')
    await tap('Reach a total')
    await tap('Squats')
    await checkAmountErrors('#goal-target', 'Add goal', 'reps')
    await type('#goal-target', '300')
    await tap('Add goal')
    await sees('Squats: 300 reps in total')

    await tap('Add a goal')
    await tap('Build a habit')
    await tap('4')
    await tap('Add goal')
    await sees('Active 4 days a week')

    await tap('Add a goal')
    await tap('Body weight')
    await checkAmountErrors('#goal-start-kg', 'Add goal', 'kg')
    await type('#goal-start-kg', '80')
    await checkAmountErrors('#goal-target-kg', 'Add goal', 'kg')
    await type('#goal-target-kg', '80')
    await tap('Add goal')
    await sees('Choose a target that differs')
    await type('#goal-target-kg', '75,5')
    await tap('Add goal')
    await sees('Now 80 kg, started at 80 kg')
    await checkAmountErrors('[id^="kg-"]', 'Save', 'kg')
    await type('[id^="kg-"]', '79.4')
    await tap('Save')
    await sees('Now 79.4 kg')

    await tap('Add a goal')
    await back()
    await check('back closed the form', `!document.querySelector('dialog[open]')`)
    await check('there are 4 goals', `document.querySelectorAll('.goal').length === 4`)
    await tap('Remove goal')
    await tap('Keep it')
    await tap('Remove goal')
    await tap('Remove goal')
    await gone('Push-ups: 50 reps in a day')
  },
  async 'exercises and free days'() {
    await tap('Setup')
    await tap('Add your own exercise')
    await type('#exercise-name', 'squats')
    await type('#exercise-level', '3')
    await tap('Add exercise')
    await sees('You already have an exercise with that name.')
    await type('#exercise-name', 'Plank')
    await checkAmountErrors('#exercise-level', 'Add exercise', 'reps')
    await type('#exercise-level', '3')
    await tap('Minutes')
    await tap('Add exercise')
    await sees('3 min')
    await tap('Plank')
    await checkAmountErrors('#edit-level', 'Save', 'min')
    await type('#edit-level', '4')
    await tap('Save')
    await sees('4 min')
    await tap('Squats')
    await tap('Remove exercise')
    await sees('+ Squats')
    await tap('Goals')
    await sees('Paused, because its exercises were removed.')
    await tap('Setup')
    await tap('+ Squats')
    await tap('Goals')
    await gone('Paused')
    await tap('Setup')
    const today = await run(`['Sunday','Monday','Tuesday','Wednesday','Thursday','Friday','Saturday'][new Date().getDay()]`)
    await tap(today)
    await tap('Today')
    await sees('Rest day')
    await tap('Setup')
    await tap(today)
    await tap('Today')
    await gone('Rest day')
  },
  async 'a restart and the next day'() {
    const before = JSON.stringify(await state())
    await restart()
    await check('nothing was lost', `localStorage['health-tracker:v1'] === ${text(before)}`)
    await nextDay()
    await sees('0% of the way up')
    const s = await state()
    await check('yesterday is kept and today is new', String(Object.keys(s.plans).length === Object.keys(JSON.parse(before).plans).length + 1))
  },
  async 'PDFs'() {
    const program = makePdf([1, 2, 3, 4, 5].map((n) => [[48, 60, 700, `Page ${n}`]]))
    await tap('PDFs')
    await choose('pdf', [['Leg_day.pdf', program], ['Notes.pdf', '<html>'], ['Broken.pdf', '%PDF-1.7 nothing here']])
    await sees('Notes is not a PDF')
    await sees('Broken is damaged')
    await sees('5 pages')
    await choose('pdf', [['Leg_day.pdf', program]])
    await sees('Leg day is already here.')
    await tap('Leg day')
    const drawn = (n) => until(`page ${n}`, `document.querySelector('.sheet canvas')?.dataset.drawn === '${n}'`)
    await drawn(1)
    await check('the page is not blank', `(() => { const c = document.querySelector('.sheet canvas'); return c.getContext('2d').getImageData(0, 0, c.width, c.height).data.some((v, i) => i % 4 === 0 && v < 100) })()`)
    await tap('Next')
    await drawn(2)
    await type('.reader input', '99')
    await run(`document.activeElement.blur()`)
    await drawn(5)
    await tap('Previous')
    await drawn(4)
    await tap('Zoom in')
    await until('a larger page', `document.querySelector('.sheet canvas').clientWidth > innerWidth * 1.4`)
    await back()
    await sees('Page 4 of 5')
    await restart()
    await tap('PDFs')
    await tap('Leg day')
    await drawn(4)
    await tap('Close PDF')
    await tap('Remove Leg day')
    await tap('Keep it')
    await tap('Remove Leg day')
    await tap('Remove')
    await gone('Page 4 of 5')
    await check('the file was deleted', String(!adb('shell', 'run-as', APP, 'ls', 'files/books').includes('.pdf')))
  },
  async 'exercises from a PDF, and back to your own'() {
    const plan = makePdf([
      [...trainingDay(780, 'Workout A', [['Demo press', '2', '8-10', 'https://youtu.be/abcdefghijk?si=x'], ['Demo row', '3', '12']]), ...trainingDay(560, 'Workout B', [['Demo lunge', '2', '10-12']])],
    ])
    await choose('pdf', [['Made_up_plan.pdf', plan], ['Talk.pdf', makePdf([[[12, 60, 700, 'Most people do 3 sets of 10 when they start.']]])]])
    await sees('No training plan was found in Talk')
    await tap('OK')
    await sees('Made up plan has a training plan: 2 training days with 3 exercises.')
    await tap('See the plan')
    await sees('3 exercises, 1 with a video')
    await back()
    await check('back closed the plan', `!document.querySelector('dialog[open]')`)
    await tap('See the plan')
    await tap('Use this plan')
    await sees('Workout A, 0% of the way up')
    await sees('0 of 16 reps')
    await sees('PDF: 2 × 8–10')
    const leadsTo = (name, address) => check(`${name} leads to ${address}`, `document.querySelector('a[aria-label="${name}"]')?.href === ${text(address)}`)
    await leadsTo('Watch the video for Demo press on YouTube', 'https://youtu.be/abcdefghijk')
    await leadsTo('Search YouTube for Demo row', 'https://www.youtube.com/results?search_query=Demo%20row%20exercise%20how%20to')
    await tap('Watch the video for Demo press')
    await wait(1500)
    if (inFront().includes(`${APP}/`)) throw new Error('The video did not open outside the app')
    adb('shell', 'am', 'start', '-W', '-n', `${APP}/com.reeju.healthtracker.MainActivity`)
    await sees('0 of 16 reps')
    await tap('Add 8 reps to Demo press')
    await tap('Mark Demo press done')
    await tap('Mark Demo row done')
    await sees('36 of 36 reps')
    await nextDay()
    await sees('Workout B, 0% of the way up')
    await sees('0 of 20 reps')
    // Nothing was done, so the same training day comes again and asks for a little less.
    await nextDay()
    await sees('Workout B, 0% of the way up')
    await sees('0 of 19 reps')
    await tap('Mark Demo lunge done')
    await nextDay()
    await sees('Workout A, 0% of the way up')
    await sees('0 of 17 reps')
    await tap('Goals')
    await sees('The exercises of Made up plan count for this goal')
    await tap('Setup')
    await tap('Open the plan')
    await tap('Stop using this plan')
    await tap('Stop using it')
    await gone('Open the plan')
    await tap('Today')
    await gone('PDF:')
    await check('the habit asks for the own exercises again', `(() => {
      const s = JSON.parse(localStorage['health-tracker:v1'])
      return !s.program && 'squats' in Object.entries(s.plans).sort().at(-1)[1].targets
    })()`)
    // Use it again, so that the next steps run with a plan.
    await tap('PDFs')
    await tap('Find exercises in Made up plan')
    await tap('Use this plan')
    await sees('PDF: 2 × 8–10')
  },
  async 'backup, erase and restore'() {
    await tap('Setup')
    const before = await state()
    await tap('Save a backup file')
    await sees('Saved in your phone')
    const name = await run(`document.body.innerText.match(/health-tracker-backup-[\\w-]+\\.json/)[0]`)
    const saved = adb('shell', 'cat', `/sdcard/Download/${name}`)
    adb('shell', 'rm', `/sdcard/Download/${name}`)
    await tap('Erase all data')
    await tap('Keep my data')
    await tap('Erase all data')
    await tap('Erase everything')
    await sees('Step 1 of 3')
    await choose('json', [['wrong.json', '{}']])
    await sees('That file is not a backup from this app')
    await choose('json', [[name, saved]])
    await tap('Cancel')
    await choose('json', [[name, saved]])
    await tap('Use this backup')
    await gone('Step 1 of 3')
    const after = await state()
    await check('everything came back', String(JSON.stringify(after) === JSON.stringify(before)))
  },
  async 'nothing is cut off at common screen sizes'() {
    for (const [width, height] of [[320, 568], [360, 780], [344, 882], [768, 830], [915, 412]]) {
      await send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: true })
      for (const tab of ['Today', 'Goals', 'PDFs', 'Setup']) {
        await tap(tab)
        const cut = await run(`[...document.querySelectorAll('button, input, h1, h2, p')].filter((e) => { const r = e.getBoundingClientRect(); return r.width && (r.left < -1 || r.right > innerWidth + 1) }).map((e) => e.textContent).join(' | ')`)
        if (cut) throw new Error(`${tab} at ${width} x ${height}: ${cut}`)
      }
    }
    await send('Emulation.clearDeviceMetricsOverride')
  },
  async 'old data can still be saved after setup and a restart'() {
    const broken = '{"unfinished": "café"'
    await run(`localStorage['health-tracker:v1'] = ${text(broken)}`)
    await restart()
    await sees('Save the old data as a file')
    await tap('Next')
    await tap('Next')
    await tap('Skip for now')
    await restart()
    await tap('Setup')
    await tap('Save the old data as a file')
    await sees('Saved in your phone')
    const name = await run(`document.body.innerText.match(/health-tracker-old-\\d+\\.txt/)[0]`)
    const saved = adb('shell', 'cat', `/sdcard/Download/${name}`)
    adb('shell', 'rm', `/sdcard/Download/${name}`)
    await check('the text is unchanged', String(saved === broken))
  },
}

adb('shell', 'am', 'force-stop', APP)
adb('shell', 'pm', 'clear', APP)
let failed = false
try {
  await open()
  for (const [name, step] of Object.entries(steps)) {
    await step()
    if (errors.length) throw new Error(`Errors in the app:\n${errors.join('\n')}`)
    console.log(`ok   ${name}`)
  }
} catch (e) {
  failed = true
  console.error(`FAIL ${e.stack}`)
}
adb('forward', '--remove', `tcp:${PORT}`)
process.exit(failed ? 1 : 0)
