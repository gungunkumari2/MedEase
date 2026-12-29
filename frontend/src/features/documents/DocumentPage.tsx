import { useCallback, useEffect, useRef, useState } from 'react'
import { useLocation, useNavigate, useParams } from 'react-router-dom'
import { Roll } from '../../shared/Roll'
import { api } from '../../shared/api'
import { doseText, errorText, formatDate } from '../../shared/format'
import { Notice, OriginTag, PageHead, PageStatus } from '../../shared/ui'
import { useLoad } from '../../shared/useLoad'
import type { PaperSummary } from './DocumentsPage'
import { type PaperSection, Picture } from './Picture'

export type Suggestion = { id: number; quote: string } & (
  | { kind: 'medicine'; medicine: string; action: string; dose_mg: number | null; how_often: string; timing: string }
  | { kind: 'result'; test: string; value: string; unit: string }
  | { kind: 'appointment'; date: string }
)

type Paper = PaperSummary & {
  sections: PaperSection[]
  suggestions: Suggestion[]
}

const ACTION: Record<string, string> = {
  started: 'started', changed: 'changed to', continued: 'continued,', stopped: 'stopped',
  course: 'short course,', reported: 'told by you, not checked,',
}

function suggestionText(s: Suggestion): string {
  if (s.kind === 'result') return `${s.test}: ${s.value} ${s.unit}`
  if (s.kind === 'appointment') return `Next visit: ${formatDate(s.date)}`
  const action = ACTION[s.action] ?? s.action
  return s.action === 'stopped' ? `${s.medicine}: ${action}` : `${s.medicine}: ${action} ${doseText(s)}`
}

type Point = { words: string; plain: string }

type ReviewProps = { suggestions: Suggestion[]; onDecide: (s: Suggestion, accept: boolean) => void }

export function Review({ suggestions, onDecide }: ReviewProps) {
  return (
    <section aria-label="Check these">
      <h2>Do these match your paper?</h2>
      <p className="quiet">I can misread things. Nothing changes in your records until you say yes.</p>
      {suggestions.map((s) => (
        <div className="card" key={`${s.kind}-${s.id}`}>
          <strong>{suggestionText(s)}</strong>
          <p className="quiet">The paper says:</p>
          <blockquote>{s.quote}</blockquote>
          <div className="row">
            <button className="primary" onClick={() => onDecide(s, true)}><Roll>Yes, it matches</Roll></button>
            <button onClick={() => onDecide(s, false)}>No</button>
          </div>
        </div>
      ))}
    </section>
  )
}

export function DocumentPage() {
  const { id } = useParams()
  const navigate = useNavigate()
  const isNew = Boolean(useLocation().state?.isNew)
  const { data: paper, error, reload } = useLoad<Paper>(`/documents/${id}`)
  const [points, setPoints] = useState<Point[]>([])
  const [busy, setBusy] = useState<'' | 'explain' | 'suggest'>('')
  const [problem, setProblem] = useState('')
  const [hasLooked, setHasLooked] = useState(false)
  const started = useRef(false)

  const run = useCallback(async (kind: 'explain' | 'suggest') => {
    setBusy(kind)
    setProblem('')
    try {
      const reply = await api<Point[]>(`/documents/${id}/${kind}`, 'POST')
      if (kind === 'explain') setPoints(reply)
      else {
        setHasLooked(true)
        reload()
      }
    } catch (failure) {
      setProblem(errorText(failure))
    } finally {
      setBusy('')
    }
  }, [id, reload])

  useEffect(() => {
    // A newly added paper is read for facts once, straight away.
    if (!isNew || started.current) return
    started.current = true
    window.history.replaceState({}, '')
    void run('suggest')
  }, [isNew, run])

  async function decide(s: Suggestion, accept: boolean) {
    setProblem('')
    try {
      await api(`/documents/${id}/decide`, 'POST', { kind: s.kind, fact_id: s.id, accept })
      reload()
    } catch (failure) {
      setProblem(errorText(failure))
    }
  }

  async function remove() {
    if (!window.confirm('Remove this paper, and everything taken from it?')) return
    try {
      await api(`/documents/${id}`, 'DELETE')
      navigate('/papers', { replace: true }) // so “Go back” never opens the removed paper
    } catch (failure) {
      setProblem(errorText(failure))
    }
  }

  if (!paper) return <PageStatus error={error} />

  return (
    <>
    <PageHead title={paper.title}>{paper.place}<br />{formatDate(paper.date)}</PageHead>
    <div>
      <OriginTag origin={paper.added_by_maya ? 'added' : 'document'} />

      {problem && <Notice tone="error">{problem}</Notice>}
      {busy === 'suggest' && <p className="working" role="status">Looking for medicines, results and dates in this paper…</p>}
      {paper.suggestions.length > 0 && <Review suggestions={paper.suggestions} onDecide={decide} />}
      {hasLooked && paper.suggestions.length === 0 && !busy && (
        <Notice>Nothing is waiting for you to check. You can ask questions about this paper on the Ask screen.</Notice>
      )}

      <section aria-label="Explanation">
        {points.length > 0 ? (
          <div className="doctor-says">
            <h2>In plain words</h2>
            <p className="quiet">What this paper said on {formatDate(paper.date)}.</p>
            {points.map((p) => (
              <div className="point" key={p.words}>
                {p.plain && <p>{p.plain}</p>}
                <blockquote>{p.words}</blockquote>
              </div>
            ))}
            <p className="quiet">Put into simple words by MedEase. The marked lines are the paper’s own words.</p>
          </div>
        ) : (
          <button className="primary wide" onClick={() => run('explain')} disabled={busy !== ''}>
            <Roll>{busy === 'explain' ? 'Reading this paper…' : 'Explain this in plain words'}</Roll>
          </button>
        )}
      </section>

      <Picture sections={paper.sections} date={paper.date} />

      <p><a href={`/api/v1/documents/${paper.id}/pdf`} target="_blank" rel="noreferrer">Open the original PDF</a></p>
      <details className="wording">
        <summary>Read the paper’s full wording</summary>
        {paper.sections.map((s, i) => (
          <div className="card" key={`${s.heading}-${i}`}>
            <h3>{s.heading}</h3>
            <p className="paper-text">{s.text}</p>
          </div>
        ))}
      </details>

      {paper.added_by_maya && (
        <div className="row">
          <button onClick={() => run('suggest')} disabled={busy !== ''}>Look for facts again</button>
          <button className="plain" onClick={remove}>Remove this paper</button>
        </div>
      )}
    </div>
    </>
  )
}
