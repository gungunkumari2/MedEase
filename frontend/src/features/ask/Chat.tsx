import { type FormEvent, Fragment, type KeyboardEvent, useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { Roll } from '../../shared/Roll'
import { api } from '../../shared/api'
import { errorText } from '../../shared/format'
import { Icon } from '../../shared/Icon'
import type { Passage } from '../../shared/types'
import { Notice, PassageSource, QuoteSource } from '../../shared/ui'
import { ReadAloud } from '../../shared/ReadAloud'
import { Thinking } from '../../shared/Thinking'
import { Words } from '../../shared/Words'
import { TOPICS } from './topics'
import { type Turn, useChat } from './useChat'

/** Small topic buttons. Pressing one opens its ready questions over the page. */
function Topics({ isUp }: { isUp?: boolean }) {
  const { isWaiting, ask } = useChat()
  const [open, setOpen] = useState('')
  const box = useRef<HTMLDivElement>(null)
  const topic = TOPICS.find((t) => t.name === open)

  useEffect(() => {
    if (!open) return
    box.current?.querySelector('.topic-questions')?.scrollIntoView?.({ block: 'nearest', behavior: 'smooth' })
    const onPress = (event: PointerEvent) => { if (!box.current?.contains(event.target as Node)) setOpen('') }
    document.addEventListener('pointerdown', onPress)
    return () => document.removeEventListener('pointerdown', onPress)
  }, [open])

  function onKey(event: KeyboardEvent) {
    if (event.key !== 'Escape' || !open) return
    event.stopPropagation() // closes the questions, not the whole helper window
    box.current?.querySelector<HTMLElement>('[aria-expanded="true"]')?.focus()
    setOpen('')
  }

  return (
    <div className={isUp ? 'topics is-up' : 'topics'} ref={box} onKeyDown={onKey}>
      {TOPICS.map((t) => (
        <Fragment key={t.name}>
          <button className="topic" aria-expanded={t.name === open} onClick={() => setOpen(t.name === open ? '' : t.name)}>
            <Icon name={t.icon} /> {t.name}
          </button>
          {t === topic && (
            <div className="topic-questions" role="group" aria-label={t.name}>
              <b>{t.name}</b>
              {t.questions.map((q) => (
                <button key={q} disabled={isWaiting} onClick={() => { setOpen(''); void ask(q) }}>{q} <Icon name="arrow" /></button>
              ))}
            </div>
          )}
        </Fragment>
      ))}
    </div>
  )
}

function Source({ passage: p }: { passage: Passage }) {
  // A single checked line has no heading. It is shown as it is, with a link to its paper.
  if (!p.heading && p.document_id && p.date) {
    return <QuoteSource source={{ ...p, document_id: p.document_id, date: p.date, quote: p.text }} />
  }
  return <PassageSource passage={p} />
}

function Reply({ turn }: { turn: Turn }) {
  const { ask } = useChat()
  const [isNew] = useState(!turn.answer) // false when she comes back to an answer she has seen
  const [isSaved, setIsSaved] = useState(false)
  const [problem, setProblem] = useState('')
  const { answer, question, error } = turn

  if (error) {
    return (
      <Notice tone="error">
        <p>{error}</p>
        <button className="small" onClick={() => ask(question)}>Try again</button>
      </Notice>
    )
  }
  if (!answer) return <Thinking />

  const meant = answer.about || question
  const isHealth = answer.kind !== 'guide' && answer.kind !== 'urgent'

  async function save() {
    try {
      await api('/visit/questions', 'POST', { text: meant.slice(0, 500) })
      setIsSaved(true)
    } catch (failure) {
      setProblem(errorText(failure))
    }
  }

  return (
    <>
      <div className={`answer answer-${answer.kind}`}>
        {isHealth && meant !== question && <small>I understood: {meant}</small>}
        <p className="paper-text">{isNew && answer.kind !== 'urgent' ? <Words>{answer.answer}</Words> : answer.answer}</p>
        {answer.by && (
          <small>
            {answer.by === 'records'
              ? 'Taken straight from your records'
              : 'Put into words by the AI helper. Check it against the paper below.'}
          </small>
        )}
        {answer.links && answer.links.length > 0 && (
          <div className="row">
            {answer.links.map((l) => <Link key={l.to} className="pill small" to={l.to}><Roll>{`Open ${l.name}`}</Roll></Link>)}
          </div>
        )}
      </div>
      {answer.sources.length > 0 && (
        // Answers taken straight from her records are complete, so their papers wait behind one press.
        <details className="sources" open={answer.by !== 'records'}>
          <summary>
            {answer.kind === 'answer' || answer.kind === 'quotes' ? 'See where this comes from' : 'Parts of your papers that may help'}
          </summary>
          {answer.sources.map((p, i) => <Source key={i} passage={p} />)}
        </details>
      )}
      <div className="row">
        <ReadAloud text={answer.answer} />
        {isHealth && (
          <button className="small" onClick={save} disabled={isSaved}>
            {isSaved ? 'Added to your visit ✓' : 'Ask this at my visit'}
          </button>
        )}
      </div>
      {problem && <Notice tone="error">{problem}</Notice>}
    </>
  )
}

/**
 * The conversation. The Ask page and the helper window on every page both show this one.
 * On the page, before her first question, the box to write in is the main thing in the middle.
 */
export function Chat({ isPage }: { isPage?: boolean }) {
  const { turns, isWaiting, ask, clear } = useChat()
  const [text, setText] = useState('')
  const last = useRef<HTMLDivElement>(null)
  const count = turns.length
  const isAnswered = !isWaiting
  const isStart = isPage && count === 0

  useEffect(() => {
    // Loads the AI while she is still thinking. If that fails, asking will say so.
    api('/ask/ready', 'POST').catch(() => {})
  }, [])

  useEffect(() => {
    // Her newest question goes to the top, so she reads the answer from its first line.
    if (count) last.current?.scrollIntoView?.({ block: 'start', behavior: 'smooth' })
  }, [count, isAnswered])

  function submit(event: FormEvent) {
    event.preventDefault()
    if (isWaiting || text.trim().length < 2) return
    void ask(text)
    setText('')
  }

  return (
    <div className={isStart ? 'chat is-start' : 'chat'}>
      {isStart && <h2>Namaste, Maya. What would you like to know?</h2>}
      <div className="chat-log" role="log" aria-label="Conversation">
        {!isPage && (
          <div className="answer">
            <p>Namaste, Maya. What would you like to know? <b>Press a topic</b>, or write your own question below.</p>
          </div>
        )}
        {!isPage && count === 0 && <Topics />}
        {turns.map((turn, i) => (
          <div key={turn.id} className="turn" ref={i === count - 1 ? last : undefined}>
            <p className="asked">{turn.question}</p>
            <Reply turn={turn} />
          </div>
        ))}
        {count > 0 && !isWaiting && (
          <div className="more-questions">
            <p>Ask something else</p>
            <Topics isUp />
            <button className="plain" onClick={clear}>Clear this chat and start again</button>
          </div>
        )}
      </div>
      <form className="chat-form" onSubmit={submit}>
        <input
          aria-label="Your question" placeholder="Write your question here" autoComplete="off" maxLength={500}
          value={text} onChange={(e) => setText(e.target.value)}
        />
        <button className="primary" disabled={isWaiting || text.trim().length < 2}><Roll>Ask</Roll></button>
      </form>
      {isStart && <Topics />}
    </div>
  )
}
