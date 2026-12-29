// Temporary, only on this branch: how the app looks with Android's larger text sizes.
import { execFileSync } from 'node:child_process'
const APP = 'com.reeju.healthtracker.debug', PORT = 9456
const adb = (...a) => execFileSync('adb', a, { encoding: 'utf8' }).trim()
const wait = (ms) => new Promise((r) => setTimeout(r, ms))
let socket, id = 0
const waiting = new Map()
async function open() {
  adb('shell', 'am', 'start', '-W', '-n', `${APP}/com.reeju.healthtracker.MainActivity`)
  for (let i = 0; i < 60; i++) {
    await wait(500)
    try {
      adb('forward', `tcp:${PORT}`, `localabstract:webview_devtools_remote_${adb('shell', 'pidof', APP)}`)
      const page = (await (await fetch(`http://127.0.0.1:${PORT}/json`)).json()).find((p) => p.type === 'page')
      socket = new WebSocket(page.webSocketDebuggerUrl)
      await new Promise((ok, no) => Object.assign(socket, { onopen: ok, onerror: no }))
      break
    } catch { /* not ready yet */ }
  }
  socket.onmessage = ({ data }) => { const m = JSON.parse(data); if (m.id) { waiting.get(m.id)(m.result); waiting.delete(m.id) } }
  await wait(1500)
}
const run = (expression) => new Promise((ok) => { waiting.set(++id, (r) => ok(r.result.value ?? r.exceptionDetails?.exception?.description)); socket.send(JSON.stringify({ id, method: 'Runtime.evaluate', params: { expression, awaitPromise: true, returnByValue: true } })) })
const day = new Date().toLocaleDateString('sv')
const seed = { version: 1, ready: true, activeDays: Array(7).fill(true), logs: [], weights: [], plans: {},
  exercises: [['pushups', 'Push-ups', 'reps', 10], ['squats', 'Squats', 'reps', 15], ['walking', 'Walking', 'km', 2]].map(([id, name, unit, level]) => ({ id, name, unit, level, removed: false })),
  goals: [{ id: 'g', type: 'body', start: day, startKg: 80, targetKg: 75, by: '2027-12-01', exercises: { pushups: 10, squats: 15, walking: 2 } }] }
for (const scale of ['1.0', '1.3', '1.5', '2.0']) {
  adb('shell', 'am', 'force-stop', APP)
  adb('shell', 'settings', 'put', 'system', 'font_scale', scale)
  await wait(1500)
  await open()
  await run(`localStorage['health-tracker:v1'] = ${JSON.stringify(JSON.stringify(seed))}; location.reload()`)
  for (let i = 0; i < 40 && (await run(`!!document.querySelector('.cards')`)) !== true; i++) await wait(250)
  await wait(500)
  console.log(`TEXT ${scale}`, await run(`(async () => {
    const out = [innerWidth + 'x' + innerHeight, 'h1 ' + getComputedStyle(document.querySelector('h1')).fontSize]
    for (const e of document.querySelectorAll('.adds button')) if (e.scrollWidth > e.clientWidth + 1 || e.scrollHeight > e.clientHeight + 1) out.push('cut ' + e.textContent + ' ' + e.scrollWidth + '>' + e.clientWidth + ' ' + e.scrollHeight + '>' + e.clientHeight)
    const c = document.querySelector('.cards'); out.push('cards ' + c.clientHeight + ' of ' + c.scrollHeight)
    for (const s of document.querySelectorAll('.card-head strong')) { const r = document.createRange(); r.selectNodeContents(s); out.push(s.textContent + ' lines ' + new Set([...r.getClientRects()].map((x) => Math.round(x.top))).size) }
    for (const b of document.querySelectorAll('nav button')) if (b.scrollHeight > b.clientHeight + 1 || b.scrollWidth > b.clientWidth + 1) out.push('nav ' + b.textContent + ' ' + b.scrollWidth + '>' + b.clientWidth + ' ' + b.scrollHeight + '>' + b.clientHeight)
    return out.join('; ')
  })()`))
  for (const tab of ['Goals', 'Setup']) {
    await run(`[...document.querySelectorAll('nav button')].find((b) => b.textContent === '${tab}').click()`)
    await wait(300)
    console.log(`TEXT ${scale} ${tab}`, await run(`[...document.querySelectorAll('main *')].filter((e) => !e.closest('svg') && e.getBoundingClientRect().right > innerWidth + 1).map((e) => e.tagName + ' ' + e.textContent.slice(0, 20)).join('; ') + ' | days ' + [...document.querySelectorAll('.days span')].map((e) => e.scrollWidth + '>' + e.clientWidth).join(' ')`))
  }
  if (scale === '1.0') console.log('WAKELOCK', await run(`navigator.wakeLock ? navigator.wakeLock.request('screen').then((l) => 'works ' + l.type, (e) => 'refused ' + e) : 'not there'`), await run('navigator.userAgent'))
  socket.close()
}
adb('shell', 'settings', 'put', 'system', 'font_scale', '1.0')
process.exit(0)
