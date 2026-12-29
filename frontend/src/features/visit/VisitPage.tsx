import { type FormEvent, useState } from 'react'
import { Link } from 'react-router-dom'
import { api } from '../../shared/api'
import { daysLeft, errorText, formatDate } from '../../shared/format'
import { Roll } from '../../shared/Roll'
import { saveCalendar } from '../../shared/calendar'
import { Icon } from '../../shared/Icon'
import type { Quote } from '../../shared/types'
import { DocumentLink, Notice, OriginTag, PageHead, PageStatus, QuoteSource } from '../../shared/ui'
import { useLoad } from '../../shared/useLoad'
import { points } from './points'

type Question = { id: number; text: string; asked: boolean }
export type Visit = {
  date: string | null
  days_left: number | null
  source: Quote | null
  later: { date: string; source: Quote }[]
  prepare: { heading: string; text: string }[]
  questions: Question[]
  allergies: Quote[]
}

const IDEAS = [
  'On the morning of my blood test, should I take my medicines before or after it?',
  'What HbA1c and LDL cholesterol numbers are you aiming for, for me?',
  'Do I need the pneumonia vaccine?',
]

export function VisitPage() {
  const { data: visit, error, reload } = useLoad<Visit>('/visit')
  const [text, setText] = useState('')
  const [problem, setProblem] = useState('')

  async function run(action: () => Promise<unknown>) {
    setProblem('')
    try {
      await action()
      reload()
      return true
    } catch (failure) {
      setProblem(errorText(failure))
      return false
    }
  }

  const add = (question: string) => run(() => api('/visit/questions', 'POST', { text: question }))

  async function submit(event: FormEvent) {
    event.preventDefault()
    if (await add(text)) setText('')
  }

  if (!visit) return <PageStatus error={error} />
  const ideas = IDEAS.filter((idea) => !visit.questions.some((q) => q.text === idea))

  return (
    <>
      <PageHead title="My next visit" />
      <div className="visit-date">
        <span className="tile-icon"><Icon name="calendar" /></span>
        {visit.date ? (
          <div>
            <strong>{formatDate(visit.date)}</strong>
            {daysLeft(visit.days_left ?? 0)}{visit.days_left ? ' from today' : ''}
          </div>
        ) : (
          <p>Your papers don’t show a coming visit.</p>
        )}
        <div className="row">
          {visit.date && (
            <button className="small" onClick={() => saveCalendar([{ title: 'Clinic visit. Open MedEase to get ready.', at: visit.date! }])}>
              <Icon name="clock" /> Remind me the day before
            </button>
          )}
          <Link className="pill small" to="/visit/sheet"><Icon name="print" /> Page for my doctor</Link>
        </div>
      </div>

      {visit.later.length > 0 && (
        <Notice tone="warn">
          <p>Your papers also give {visit.later.length === 1 ? 'another date' : 'other dates'}. If you are not sure which is right, ask your clinic.</p>
          {visit.later.map((v) => (
            <div key={v.date}><strong>{formatDate(v.date)}</strong><QuoteSource source={v.source} /></div>
          ))}
        </Notice>
      )}

      <div className="columns">
        <section aria-labelledby="questions">
          <div className="facts-head"><h2 id="questions">Questions to ask</h2></div>
          <div className="card">
            {visit.questions.length === 0 && <p className="quiet">Nothing yet. Add questions as you think of them.</p>}
            <ul className="questions">
              {visit.questions.map((q) => (
                <li key={q.id}>
                  <label>
                    <input
                      type="checkbox" checked={q.asked}
                      onChange={() => run(() => api(`/visit/questions/${q.id}`, 'PATCH', { asked: !q.asked }))}
                    />
                    <span>{q.text}</span>
                  </label>
                  <button
                    className="plain" aria-label={`Remove question: ${q.text}`}
                    onClick={() => window.confirm(`Remove the question “${q.text}”?`) && run(() => api(`/visit/questions/${q.id}`, 'DELETE'))}
                  >
                    Remove
                  </button>
                </li>
              ))}
            </ul>
            <form className="ask-form add-line" onSubmit={submit}>
              <label>
                Add your own
                <input required minLength={2} maxLength={500} value={text} onChange={(e) => setText(e.target.value)} />
              </label>
              <button className="primary"><Roll>Add</Roll></button>
            </form>
            {problem && <Notice tone="error">{problem}</Notice>}
            {ideas.length > 0 && (
              <details>
                <summary>Ideas: your papers leave these open</summary>
                <div className="examples">
                  {ideas.map((idea) => <button key={idea} onClick={() => add(idea)}>+ {idea}</button>)}
                </div>
              </details>
            )}
          </div>
        </section>

        {visit.source && (
          <section aria-labelledby="before">
            <div className="facts-head">
              <h2 id="before">Before you go</h2>
              <OriginTag origin={visit.source.origin} />
            </div>
            <div className="card before">
              {visit.prepare.map((p) => (
                <div key={p.heading}>
                  <h3>{p.heading}</h3>
                  <ul>{points(p.text).map((line) => <li key={line}>{line}</li>)}</ul>
                </div>
              ))}
              <DocumentLink id={visit.source.document_id} title={visit.source.title} date={visit.source.date} />
            </div>
          </section>
        )}
      </div>
    </>
  )
}
