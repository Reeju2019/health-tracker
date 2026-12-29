import { useState } from 'react'
import type { FoundPart } from '../lib/findProgram.ts'
import { type Choice, count, dayName, exerciseKey, planSize, videosOf, workText } from '../lib/program.ts'
import { Dialog } from './Dialog.tsx'
import { Choices } from './Fields.tsx'

/** Shows the training plan of a PDF, to check it, leave exercises out, and choose where to begin. */
export function ProgramSheet(props: {
  title: string
  parts: FoundPart[]
  unread?: string[]
  off?: string[]
  first?: number
  saveLabel: string
  onSave: (choice: Choice) => void
  onStop?: () => void
  onClose: () => void
}) {
  const { parts, unread = [] } = props
  const [chosen, setChosen] = useState(0)
  const [off, setOff] = useState(props.off ?? [])
  const [first, setFirst] = useState(props.first ?? 0)
  const [stopping, setStopping] = useState(false)
  const part = parts[chosen]
  const exercises = [...new Map(part.days.flatMap((d) => d.items.map((i) => [exerciseKey(i), i.name]))).entries()]
  const videos = videosOf(part).size
  const left = exercises.filter(([key]) => !off.includes(key)).length
  return (
    <Dialog title="Training plan" onClose={props.onClose}>
      <p>
        <strong>{props.title}</strong>
        <br />
        {planSize(part)}
        {videos > 0 && `, ${videos === exercises.length ? 'each' : videos} with a video`}
      </p>
      {parts.length > 1 && (
        <Choices
          legend="This PDF has more than one plan"
          name="plan-part"
          value={chosen}
          options={parts.map((p, i) => ({ value: i, label: `${p.name} (${count(p.days.length, 'day')})` }))}
          onChange={(i) => {
            setChosen(i)
            setFirst(0)
          }}
        />
      )}
      <p className="hint">The app reads the PDF with simple rules, so compare the days with your PDF.</p>
      <ol className="plan-days">
        {part.days.map((d, i) => (
          <li key={i}>
            <details>
              <summary>
                <strong>{dayName(d)}</strong>
                <small>{count(d.items.length, 'exercise')}</small>
              </summary>
              <ul>
                {d.items.map((item) => (
                  <li key={exerciseKey(item)} className={off.includes(exerciseKey(item)) ? 'out' : ''}>
                    <span>{item.name}</span>
                    <span>{workText(item.work, item.unit)}</span>
                  </li>
                ))}
              </ul>
            </details>
          </li>
        ))}
      </ol>
      {unread.length > 0 && <p className="note">Not included, because the PDF names no number for them: {unread.slice(0, 6).join(', ')}{unread.length > 6 && ` and ${unread.length - 6} more`}.</p>}
      {part.days.length > 1 && (
        <div className="field">
          <label htmlFor="plan-first">{props.onStop ? 'Go on with' : 'Begin with'}</label>
          <select id="plan-first" value={first} onChange={(e) => setFirst(Number(e.target.value))}>
            {part.days.map((d, i) => <option key={i} value={i}>{i + 1}. {dayName(d)}</option>)}
          </select>
        </div>
      )}
      <details className="leave-out">
        <summary>Leave exercises out{off.length > 0 && ` (${exercises.length - left})`}</summary>
        <fieldset className="choices">
          <legend>Dark ones are in your plan. Tap to change.</legend>
          <div>
            {exercises.map(([key, name]) => (
              <label key={key}>
                <input type="checkbox" checked={!off.includes(key)} onChange={() => setOff(off.includes(key) ? off.filter((k) => k !== key) : [...off, key])} />
                <span>{name}</span>
              </label>
            ))}
          </div>
        </fieldset>
      </details>
      <p className="hint">Each active day asks for the next training day. Targets start at the low end of the PDF&apos;s range, rise when you meet them and ease when you miss them.</p>
      {!left && <p className="error" role="alert">Keep at least one exercise.</p>}
      <button type="button" className="primary" disabled={!left} onClick={() => props.onSave({ part, off, first })}>{props.saveLabel}</button>
      {props.onStop &&
        (stopping ? (
          <div className="note">
            <p>Stop using this plan? What you logged stays, and your goals go back to your other exercises.</p>
            <div className="actions">
              <button type="button" className="secondary" onClick={() => setStopping(false)}>Keep the plan</button>
              <button type="button" className="danger" onClick={props.onStop}>Stop using it</button>
            </div>
          </div>
        ) : (
          <button type="button" className="link" onClick={() => setStopping(true)}>Stop using this plan</button>
        ))}
    </Dialog>
  )
}
