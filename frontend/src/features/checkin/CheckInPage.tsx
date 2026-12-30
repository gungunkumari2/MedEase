import { type FormEvent, useState } from 'react'
import goodFace from '../../assets/drawings/face-good.svg?raw'
import okayFace from '../../assets/drawings/face-okay.svg?raw'
import unwellFace from '../../assets/drawings/face-unwell.svg?raw'
import { api } from '../../shared/api'
import { Cup } from '../../shared/Cup'
import { errorText, formatDate } from '../../shared/format'
import { Drawing, Icon } from '../../shared/Icon'
import { Roll } from '../../shared/Roll'
import type { Quote } from '../../shared/types'
import { Notice, OriginTag, PageHead, PageStatus, QuoteSource } from '../../shared/ui'
import { useLoad } from '../../shared/useLoad'

type Feeling = 'good' | 'okay' | 'unwell'
export type CheckIn = {
  day: string
  feeling: Feeling
  sweet_tea: number | null
  walk_minutes: number | null
  symptoms: string[]
  bp_high: number | null
  bp_low: number | null
  note: string
}
type Symptom = { key: string; name: string; urgent: boolean; source: Quote }
type Noticed = { days: string[]; text: string; source: Quote | null; question: string; urgent: boolean }
type LastBp = { high: number; low: number; doctor_wrote: string; source: Quote }
export type CheckIns = { today: string; days: string[]; check_ins: CheckIn[]; symptoms: Symptom[]; notices: Noticed[]; last_bp?: LastBp | null }

const FEELINGS: { key: Feeling; name: string; face: string }[] = [
  { key: 'good', name: 'Good', face: goodFace },
  { key: 'okay', name: 'So-so', face: okayFace },
  { key: 'unwell', name: 'Not well', face: unwellFace },
]
const WALKS = [0, 10, 20, 30, 45, 60]
const TRAY = 8
const NONE = 'none'

function Face({ feeling }: { feeling: Feeling }) {
  return <Drawing svg={FEELINGS.find((f) => f.key === feeling)!.face} className={`face face-${feeling}`} />
}

const WEEKDAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']
const ONE_DAY = 86_400_000

/** Whole weeks, Monday to Sunday, around the days she can fill in. */
function calendarDays(open: string[]): string[] {
  const times = open.map((d) => Date.parse(d)).sort((a, b) => a - b)
  const weekday = (time: number) => (new Date(time).getUTCDay() + 6) % 7
  const monday = times[0] - weekday(times[0]) * ONE_DAY
  const sunday = times.at(-1)! + (6 - weekday(times.at(-1)!)) * ONE_DAY
  return Array.from({ length: (sunday - monday) / ONE_DAY + 1 }, (_, i) => new Date(monday + i * ONE_DAY).toISOString().slice(0, 10))
}

const withWeekday = (iso: string) => new Date(`${iso}T00:00:00`).toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' })

function Form({ day, saved, symptoms, lastBp, onSaved }: { day: string; saved?: CheckIn; symptoms: Symptom[]; lastBp?: LastBp | null; onSaved: (all: CheckIns) => void }) {
  const [feeling, setFeeling] = useState<Feeling | null>(saved?.feeling ?? null)
  const [tea, setTea] = useState(saved?.sweet_tea ?? null)
  const [walk, setWalk] = useState(saved?.walk_minutes ?? null)
  const [ticked, setTicked] = useState(saved?.symptoms ?? [])
  const [high, setHigh] = useState(saved?.bp_high?.toString() ?? '')
  const [low, setLow] = useState(saved?.bp_low?.toString() ?? '')
  const [note, setNote] = useState(saved?.note ?? '')
  const [isSaving, setIsSaving] = useState(false)
  const [message, setMessage] = useState('')
  const [problem, setProblem] = useState('')

  async function submit(event: FormEvent) {
    event.preventDefault()
    setMessage('')
    setProblem('')
    if (!feeling) return setProblem('Please press how you feel first.')
    setIsSaving(true)
    try {
      onSaved(await api<CheckIns>(`/checkins/${day}`, 'PUT', {
        feeling, sweet_tea: tea, walk_minutes: walk, symptoms: ticked, note,
        bp_high: high ? Number(high) : null, bp_low: low ? Number(low) : null,
      }))
      setMessage('Saved. Thank you, Maya.')
    } catch (failure) {
      setProblem(errorText(failure))
    }
    setIsSaving(false)
  }

  return (
    <form className="check-in" onSubmit={submit}>
      <fieldset className="card">
        <legend>How do you feel?</legend>
        <div className="feelings">
          {FEELINGS.map((f) => (
            <button type="button" key={f.key} aria-pressed={feeling === f.key} onClick={() => setFeeling(f.key)}>
              <Face feeling={f.key} />{f.name}
            </button>
          ))}
        </div>
      </fieldset>

      <fieldset className="card">
        <legend>Cups of sweet tea</legend>
        <p className="quiet">Press the last cup you had.</p>
        <div className="tray">
          {Array.from({ length: TRAY }, (_, i) => (
            <button type="button" key={i} aria-label={`${i + 1} sweet tea`} aria-pressed={tea === i + 1} onClick={() => setTea(i + 1)}>
              <Cup state={i < (tea ?? 0) ? 'full' : 'empty'} />
            </button>
          ))}
        </div>
        <div className="row">
          <button type="button" className="small" aria-pressed={tea === 0} onClick={() => setTea(0)}>No sweet tea</button>
          <p role="status">{tea === null ? 'Not told yet' : tea === 1 ? '1 cup' : `${tea} cups`}</p>
        </div>
      </fieldset>

      <fieldset className="card">
        <legend>How long did you walk?</legend>
        <div className="walks">
          {WALKS.map((w) => (
            <button type="button" className="small" key={w} aria-pressed={walk === w} onClick={() => setWalk(w)}>
              {w === 0 ? 'Not today' : `${w} minutes`}
            </button>
          ))}
        </div>
      </fieldset>

      <fieldset className="card">
        <legend>Did you notice any of these?</legend>
        <p className="quiet">Tick what you had, or “None of these”. Your papers talk about each one.</p>
        <ul className="symptoms">
          {symptoms.map((s) => {
            const isOn = ticked.includes(s.key)
            return (
              <li key={s.key}>
                <label>
                  <input type="checkbox" checked={isOn} onChange={() => setTicked(isOn ? ticked.filter((k) => k !== s.key) : [...ticked.filter((k) => k !== NONE), s.key])} />
                  <span>{s.name}</span>
                </label>
                {isOn && (
                  <div role="status">
                    {s.urgent && <Notice tone="error"><strong>If this is happening now, get medical help straight away.</strong></Notice>}
                    <QuoteSource source={s.source} />
                  </div>
                )}
              </li>
            )
          })}
          <li className="none-of-these">
            <label>
              <input type="checkbox" checked={ticked.includes(NONE)} onChange={() => setTicked(ticked.includes(NONE) ? [] : [NONE])} />
              <span>None of these</span>
            </label>
            {ticked.includes(NONE) && <p role="status">Good to know. I will save that you had none of these.</p>}
          </li>
        </ul>
      </fieldset>

      <details className="card" open={Boolean(high || note)}>
        <summary>Add blood pressure or a note</summary>
        {lastBp && (
          <div className="last-bp">
            <p><b>{lastBp.high}/{lastBp.low} mmHg</b> your last clinic reading, {formatDate(lastBp.source.date)}</p>
            {lastBp.doctor_wrote && <p>Your doctor wrote: “{lastBp.doctor_wrote}”</p>}
            <OriginTag origin={lastBp.source.origin} />
          </div>
        )}
        <p>Did you measure it at home or at the pharmacy? Write your numbers here. If not, leave it empty.</p>
        <div className="times">
          <label>Upper number (systolic)<input type="number" inputMode="numeric" min={50} max={300} placeholder={lastBp?.high.toString()} value={high} onChange={(e) => setHigh(e.target.value)} /></label>
          <label>Lower number (diastolic)<input type="number" inputMode="numeric" min={20} max={200} placeholder={lastBp?.low.toString()} value={low} onChange={(e) => setLow(e.target.value)} /></label>
        </div>
        {lastBp && !high && !low && (
          <button type="button" className="small" onClick={() => { setHigh(lastBp.high.toString()); setLow(lastBp.low.toString()) }}>I measured the same: {lastBp.high}/{lastBp.low}</button>
        )}
        {high && low && <p role="status">You measured <strong>{high}/{low} mmHg</strong></p>}
        <label className="note">Anything else?<textarea rows={2} maxLength={500} value={note} onChange={(e) => setNote(e.target.value)} /></label>
      </details>

      <div>
        {problem && <Notice tone="error">{problem}</Notice>}
        <button className="primary wide" disabled={isSaving}><Roll>{isSaving ? 'Saving…' : 'Save my day'}</Roll></button>
        <p role="status">{message}</p>
      </div>
    </form>
  )
}

function NoticedCard({ noticed: n }: { noticed: Noticed }) {
  const [isAdded, setIsAdded] = useState(false)
  const [problem, setProblem] = useState('')
  async function add() {
    try {
      await api('/visit/questions', 'POST', { text: n.question })
      setIsAdded(true)
    } catch (failure) {
      setProblem(errorText(failure))
    }
  }
  return (
    <article className={n.urgent ? 'card noticed noticed-urgent' : 'card noticed'}>
      <OriginTag origin="history" />
      <p><strong>{n.text}</strong></p>
      {n.source && <details><summary>See the paper</summary><QuoteSource source={n.source} /></details>}
      {n.question && <button className="small" disabled={isAdded} onClick={add}>{isAdded ? 'Added to your visit ✓' : 'Ask this at my visit'}</button>}
      {problem && <Notice tone="error">{problem}</Notice>}
    </article>
  )
}

export function CheckInPage() {
  const loaded = useLoad<CheckIns>('/checkins')
  const [saved, setSaved] = useState<CheckIns | null>(null)
  const [removals, setRemovals] = useState(0) // a removed day starts again with an empty form
  const [picked, setPicked] = useState('')
  const [problem, setProblem] = useState('')
  const data = saved ?? loaded.data
  if (!data) return <PageStatus error={loaded.error} />
  const day = picked || data.today
  const month = formatDate(data.today).split(' ').slice(1).join(' ')
  const byDay = new Map(data.check_ins.map((c) => [c.day, c]))

  // A note belongs to the days it comes from. An urgent one also stays on today, so she cannot miss it.
  const noticed = data.notices.filter((n) => n.days.includes(day) || (n.urgent && day === data.today))

  async function remove() {
    if (!window.confirm(`Remove what you wrote for ${formatDate(day)}?`)) return
    try {
      setSaved(await api<CheckIns>(`/checkins/${day}`, 'DELETE'))
      setRemovals(removals + 1)
      setProblem('')
    } catch (failure) {
      setProblem(errorText(failure))
    }
  }

  return (
    <>
      <PageHead title="How are you today?">One minute, a few taps. I remember it, so you don’t have to.</PageHead>

      <section className="week-days" aria-labelledby="week">
        <h2 id="week">{month}</h2>
        <div className="calendar">
          {WEEKDAYS.map((name) => <span className="weekday" key={name} aria-hidden="true">{name}</span>)}
          {calendarDays(data.days).map((d) => {
            const [date, name] = formatDate(d).split(' ')
            // The first of a month says which month it is.
            const label = <b>{Number(date)}{date === '1' && ` ${name.slice(0, 3)}`}</b>
            if (!data.days.includes(d)) return <span className="day" key={d} aria-hidden="true">{label}</span>
            const c = byDay.get(d)
            const told = c ? `${FEELINGS.find((f) => f.key === c.feeling)!.name}${c.sweet_tea ? `, ${c.sweet_tea} sweet tea` : ''}${c.walk_minutes ? `, ${c.walk_minutes} minutes walk` : ''}` : 'nothing yet'
            const isToday = d === data.today
            return (
              <button className={isToday ? 'day is-today' : 'day'} key={d} aria-pressed={d === day} onClick={() => setPicked(d)} aria-label={`${isToday ? 'Today, ' : ''}${formatDate(d)}: ${told}`}>
                {label}
                {c ? <Face feeling={c.feeling} /> : <small>{isToday ? 'Today' : '+'}</small>}
              </button>
            )
          })}
        </div>
        <p className="quiet">Missed a day? Press a white day to fill it in. It is fine to leave it.</p>
      </section>

      <div className="columns">
        <section aria-labelledby="day">
          <h2 id="day">{day === data.today && 'Today, '}{withWeekday(day)}</h2>
          <Form key={`${day}-${removals}`} day={day} saved={byDay.get(day)} symptoms={data.symptoms} lastBp={data.last_bp} onSaved={setSaved} />
          {byDay.has(day) && <button className="plain" onClick={remove}>Remove this day</button>}
          {problem && <Notice tone="error">{problem}</Notice>}
        </section>
        <div aria-live="polite">
          {(byDay.has(day) || noticed.length > 0) && (
            <section aria-labelledby="noticed">
              <h2 id="noticed">What I noticed</h2>
              {noticed.length === 0 && <p className="card">Nothing stands out for this day.</p>}
              {noticed.map((n) => <NoticedCard key={n.text} noticed={n} />)}
              <p className="quiet"><Icon name="shield" /> I only count what you tell me and show what your papers say. I can’t tell you what it means. Your doctor can.</p>
            </section>
          )}
        </div>
      </div>
    </>
  )
}
