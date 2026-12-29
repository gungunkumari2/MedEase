import type { ReactNode } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { formatDate } from './format'
import { Icon } from './Icon'
import type { Origin, Passage, Quote } from './types'

const ORIGIN_LABEL: Record<Origin, string> = {
  document: 'From your documents',
  added: 'Added by you',
  history: 'You told us',
  checked: 'From your checked records',
}

/** Goes to the page she was on before. The first page she opens has none, so there it goes home. */
function Back() {
  const navigate = useNavigate()
  const isFirst = useLocation().key === 'default'
  return (
    <Link className="back" to="/dashboard" onClick={(e) => { if (!isFirst) { e.preventDefault(); navigate(-1) } }}><Icon name="arrow" /> Go back</Link>
  )
}

/** The same banner opens every page, so she always knows where she is and how to go back. */
export function PageHead({ title, children, isStart = false }: { title: string; children?: ReactNode; isStart?: boolean }) {
  return (
    <header className="page-head">
      {!isStart && <Back />}
      <h1>{title}</h1>
      {children && <p>{children}</p>}
    </header>
  )
}

export function OriginTag({ origin }: { origin: Origin }) {
  return <span className={`tag tag-${origin}`}>{ORIGIN_LABEL[origin]}</span>
}

export function Notice({ children, tone = 'info' }: { children: ReactNode; tone?: 'info' | 'warn' | 'error' }) {
  return (
    <div className={`notice notice-${tone}`} role={tone === 'error' ? 'alert' : undefined}>
      {children}
    </div>
  )
}

export function PageStatus({ error }: { error: string }) {
  return error ? <Notice tone="error">{error}</Notice> : <p className="quiet" role="status">Opening…</p>
}

export function DocumentLink({ id, title, date }: { id: number; title: string; date: string }) {
  return (
    <Link to={`/papers/${id}`}>
      {title}, {formatDate(date)}
    </Link>
  )
}

export function QuoteSource({ source }: { source: Quote }) {
  return (
    <figure className="source">
      <OriginTag origin={source.origin} />
      <blockquote>{source.quote}</blockquote>
      <figcaption>
        <DocumentLink id={source.document_id} title={source.title} date={source.date} />
      </figcaption>
    </figure>
  )
}

export function PassageSource({ passage }: { passage: Passage }) {
  return (
    <div className="source">
      {passage.quotes?.map((quote) => <blockquote key={quote}>{quote}</blockquote>)}
      <details>
      <summary>
        <OriginTag origin={passage.origin} />
        <span>
          {passage.heading}
          {passage.date && <small>{passage.title}, {formatDate(passage.date)}</small>}
        </span>
      </summary>
      <p className="paper-text">{passage.text}</p>
      {passage.document_id && passage.date && (
        <DocumentLink id={passage.document_id} title={passage.title} date={passage.date} />
      )}
      </details>
    </div>
  )
}
