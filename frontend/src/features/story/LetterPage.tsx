import { type FormEvent, useState } from 'react'
import { api } from '../../shared/api'
import { errorText } from '../../shared/format'
import { Icon } from '../../shared/Icon'
import { ReadAloud } from '../../shared/ReadAloud'
import { Thinking } from '../../shared/Thinking'
import { Roll } from '../../shared/Roll'
import type { Quote } from '../../shared/types'
import { Notice, PageHead, PageStatus, QuoteSource } from '../../shared/ui'
import { useLoad } from '../../shared/useLoad'
import type { Answer } from '../ask/useChat'
import { type Draft, useDraft } from './useDraft'

export type Topic = { key: string; name: string; text: string; sources: Quote[]; note: string }

/** Her daughter's question goes through the same checked Ask as every other question. */
function Question({ onAdd }: { onAdd: (text: string) => void }) {
  const [text, setText] = useState('')
  const [asked, setAsked] = useState('')
  const [answer, setAnswer] = useState<Answer | null>(null)
  const [isWaiting, setIsWaiting] = useState(false)
  const [problem, setProblem] = useState('')

  async function submit(event: FormEvent) {
    event.preventDefault()
    const question = text.trim()
    if (question.length < 2) return
    setIsWaiting(true)
    setAnswer(null)
    setProblem('')
    setAsked(question)
    try {
      setAnswer(await api<Answer>('/ask', 'POST', { question }))
    } catch (failure) {
      setProblem(errorText(failure))
    }
    setIsWaiting(false)
  }

  function finish(line: string) {
    onAdd(line)
    setAnswer(null)
    setText('')
  }

  async function askDoctor() {
    try {
      await api('/visit/questions', 'POST', { text: asked })
      finish(`You asked: “${asked}” I don’t know yet. I will ask my doctor at my next visit.`)
    } catch (failure) {
      setProblem(errorText(failure))
    }
  }

  const isHealth = answer && answer.kind !== 'guide' && answer.kind !== 'urgent'
  return (
    <section className="card" aria-labelledby="she-asked">
      <h2 id="she-asked">Did she ask you something?</h2>
      <form className="ask-form" onSubmit={submit}>
        <label>
          Write it as your own question
          <small>For example: Why was I in hospital?</small>
          <input required minLength={2} maxLength={300} value={text} onChange={(e) => setText(e.target.value)} />
        </label>
        <button className="primary" disabled={isWaiting}><Roll>Look in my papers</Roll></button>
      </form>
      {isWaiting && <Thinking />}
      {problem && <Notice tone="error">{problem}</Notice>}
      {answer && (
        <div role="status">
          <div className={`answer answer-${answer.kind}`}><p className="paper-text">{answer.answer}</p></div>
          {answer.sources.length > 0 && (
            <details>
              <summary>See where this comes from</summary>
              {answer.sources.map((s, i) => (
                <div className="source" key={i}><small>{[s.title, s.heading].filter(Boolean).join(': ')}</small><p className="paper-text">{s.quotes?.join('\n') ?? s.text}</p></div>
              ))}
            </details>
          )}
          <div className="row">
            {answer.kind === 'answer' && (
              <button className="small" onClick={() => finish(`You asked: “${asked}” MedEase found this in my papers (“you” means me): ${answer.answer.replace(/\n/g, ' ')}`)}>
                Add this to my letter
              </button>
            )}
            {isHealth && <button className="small" onClick={askDoctor}>Say I will ask my doctor</button>}
          </div>
        </div>
      )}
    </section>
  )
}

function writeLetter(topics: Topic[], draft: Draft): string[] {
  const chosen = topics.filter((t) => draft.picks[t.key] ?? !t.note)
  return [
    `Dear ${draft.name.trim() || 'daughter'},`,
    draft.words.trim(),
    chosen.length > 0 ? 'Here is how things are.' : '',
    ...chosen.map((t) => t.text),
    ...draft.answers,
    'With love,\nMaya',
    'This comes from my own clinic papers and notes, put together by MedEase. This is not medical advice.',
  ].filter(Boolean)
}

export function LetterPage() {
  const { data: topics, error } = useLoad<Topic[]>('/story/letter')
  const [draft, change] = useDraft()
  const [message, setMessage] = useState('')
  if (!topics) return <PageStatus error={error} />
  const lines = writeLetter(topics, draft)

  function update(part: Partial<Draft>) {
    setMessage('')
    change(part)
  }

  /** The device's own share menu. MedEase sends nothing: she picks the app, the person, and presses send there. */
  async function share() {
    setMessage('')
    const text = lines.join('\n\n')
    if (!navigator.share) {
      // Some browsers, and a phone over plain Wi-Fi, have no share menu. Her email app can still take the letter.
      window.location.href = `mailto:?subject=${encodeURIComponent('A letter from Maya')}&body=${encodeURIComponent(text)}`
      return setMessage('Your letter should open in your email app. Nothing is sent until you press send there.')
    }
    try {
      await navigator.share({ title: 'A letter from Maya', text })
    } catch (failure) {
      // Closing the menu is not a problem to tell her about.
      if ((failure as Error).name !== 'AbortError') setMessage('The share menu did not open. Please try again, or print your letter.')
    }
  }

  return (
    <>
      <PageHead title="A letter to my daughter">She is far away and wants to know how you are. Choose what to tell her.</PageHead>
      <div className="letter-page">
        <div className="letter-choices">
          <section className="card form" aria-labelledby="your-words">
            <h2 id="your-words">Your words</h2>
            <label>
              Her name
              <input maxLength={60} autoComplete="off" value={draft.name} onChange={(e) => update({ name: e.target.value })} />
            </label>
            <label>
              Say something to her <small>You can leave this empty</small>
              <textarea rows={3} maxLength={1500} value={draft.words} onChange={(e) => update({ words: e.target.value })} />
            </label>
          </section>

          <section className="card" aria-labelledby="what-to-tell">
            <h2 id="what-to-tell">What she should know</h2>
            <p className="quiet">You decide. Only what is ticked goes in the letter.</p>
            <ul className="topics-list">
              {topics.map((t) => (
                <li key={t.key}>
                  <label>
                    <input
                      type="checkbox" checked={draft.picks[t.key] ?? !t.note}
                      onChange={(e) => update({ picks: { ...draft.picks, [t.key]: e.target.checked } })}
                    />
                    <span>{t.name}{t.note && <small>{t.note}</small>}</span>
                  </label>
                </li>
              ))}
            </ul>
            <details>
              <summary>See where these come from</summary>
              {topics.filter((t) => t.sources.length > 0).map((t) => (
                <div key={t.key}>
                  <h3>{t.name}</h3>
                  {t.sources.map((s) => <QuoteSource key={s.document_id + s.quote} source={s} />)}
                </div>
              ))}
            </details>
          </section>

          <Question onAdd={(text) => update({ answers: [...draft.answers, text] })} />
        </div>

        <div className="letter-side">
          <div className="row no-print">
            <button className="primary" onClick={share}><Icon name="share" /> <Roll>Share</Roll></button>
            <button onClick={() => window.print()}><Icon name="print" /> Print</button>
            <ReadAloud text={lines.join('\n')} />
          </div>
          <p role="status" className="no-print">{message}</p>
          <article className="letter" aria-label="Your letter">
            {lines.map((line, i) => <p key={i} className="paper-text">{line}</p>)}
          </article>
          {draft.answers.length > 0 && (
            <button className="plain no-print" onClick={() => update({ answers: draft.answers.slice(0, -1) })}>Take out the last answer</button>
          )}
          <p className="quiet no-print">MedEase never sends this. It stays private until you share it. The app you choose will then carry it over the internet.</p>
        </div>
      </div>
    </>
  )
}
