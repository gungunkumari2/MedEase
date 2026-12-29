import { useState } from 'react'
import { Link } from 'react-router-dom'
import { Icon } from '../../shared/Icon'
import { Roll } from '../../shared/Roll'
import { api } from '../../shared/api'
import { doseText, errorText, formatDate } from '../../shared/format'
import type { EntryDraft, Medicine } from '../../shared/types'
import { Notice, OriginTag, PageHead, PageStatus, QuoteSource } from '../../shared/ui'
import { useLoad } from '../../shared/useLoad'
import { Words } from '../../shared/Words'
import { EntryForm } from '../history/EntryForm'
import { MedicineReminder } from './MedicineReminder'
import { PaperMedicines } from './PaperMedicines'
import { LABEL, type Verdict } from './verdicts'

export type Strip = {
  id: number
  name: string
  strength_mg: number | null
  verdict: Verdict
  message: string
  record: Medicine | null
}

function recordLine(m: Medicine): string {
  if (m.status === 'stopped') return `Stopped on ${formatDate(m.since)}`
  if (m.status === 'finished') return `Short course from ${formatDate(m.since)}`
  return `Your records say: ${doseText(m)}`
}

export function StripCard({ strip, isNew, onChange }: { strip: Strip; isNew?: boolean; onChange: () => void }) {
  const [problem, setProblem] = useState('')
  const [isSaved, setIsSaved] = useState(false)
  const label = LABEL[strip.verdict]
  const name = `${strip.name}${strip.strength_mg ? ` ${strip.strength_mg} mg` : ''}`

  async function addQuestion() {
    const text = strip.verdict === 'stopped' || strip.verdict === 'finished'
      ? `I still have a strip of ${name}. Should I return it to the pharmacy?`
      : `I have a strip of ${name} at home. Should I use it?`
    try {
      await api('/visit/questions', 'POST', { text })
      setIsSaved(true)
    } catch (failure) {
      setProblem(errorText(failure))
    }
  }

  async function remove() {
    if (!window.confirm(`Remove ${name} from your list?`)) return
    try {
      await api(`/history/${strip.id}`, 'DELETE')
      onChange()
    } catch (failure) {
      setProblem(errorText(failure))
    }
  }

  return (
    <article className={`strip strip-${label.tone}`}>
      <div className="foil" aria-hidden="true">{label.mark}</div>
      <div className="strip-body">
        <h3>{name}</h3>
        <p className="verdict">{label.text}</p>
        <p>{isNew ? <Words>{strip.message}</Words> : strip.message}</p>
        {strip.record && <p><strong>{recordLine(strip.record)}</strong></p>}
        {strip.record && (
          <details>
            <summary>Where this comes from</summary>
            {strip.record.sources.map((s) => <QuoteSource key={s.document_id} source={s} />)}
          </details>
        )}
        {problem && <Notice tone="error">{problem}</Notice>}
        <div className="row">
          {strip.verdict !== 'matches' && (
            <button onClick={addQuestion} disabled={isSaved}>
              {isSaved ? 'Added to your visit ✓' : 'Ask at my visit'}
            </button>
          )}
          <button className="plain" onClick={remove} aria-label={`Remove ${name}`}>Remove</button>
        </div>
      </div>
    </article>
  )
}

function Papers({ medicine }: { medicine: Medicine }) {
  return (
    <>
      {medicine.sources.map((s) => <QuoteSource key={s.document_id} source={s} />)}
      {medicine.conflicts.map((c) => (
        <Notice key={c.document_id} tone="warn">
          <p>
            One paper disagrees. The {c.title.toLowerCase()} of {formatDate(c.date)} says {c.dose_mg} mg.
            That was what the hospital was told, and it was not checked against your records.
          </p>
          <p>If you have been taking {c.dose_mg} mg, tell your doctor.</p>
          <QuoteSource source={c} />
        </Notice>
      ))}
    </>
  )
}

export function MedicineCard({ medicine }: { medicine: Medicine }) {
  const when = [medicine.how_often, medicine.timing].filter(Boolean).join(', ')
  return (
    <article className="fact">
      <h3 className="fact-name"><span className="tile-icon"><Icon name="pill" /></span>{medicine.medicine}</h3>
      <strong className="figure">{medicine.dose_mg ? `${medicine.dose_mg}\u00a0mg` : 'No dose written'}</strong>
      {when && <span className="fact-line">{when}</span>}
      <details>
        <summary>See the paper</summary>
        <Papers medicine={medicine} />
      </details>
    </article>
  )
}

export function StripsPage() {
  const strips = useLoad<Strip[]>('/medicines/strips')
  const medicines = useLoad<Medicine[]>('/medicines')
  const [isAdding, setIsAdding] = useState(false)

  async function add(draft: EntryDraft) {
    await api('/history', 'POST', draft)
    setIsAdding(false)
    strips.reload()
  }

  if (!strips.data || !medicines.data) return <PageStatus error={strips.error || medicines.error} />
  const current = medicines.data.filter((m) => m.status === 'current')
  const past = medicines.data.filter((m) => m.status !== 'current')
  const origins = [...new Set(current.flatMap((m) => m.sources.map((source) => source.origin)))]

  return (
    <>
      <PageHead title="My medicines">The medicines in your papers, and the strips you have at home.</PageHead>

      <section aria-labelledby="now">
        <div className="facts-head">
          <h2 id="now">Medicines in your records now</h2>
          {origins.map((o) => <OriginTag key={o} origin={o} />)}
        </div>
        <div className="facts">
          {current.map((m) => <MedicineCard key={m.medicine} medicine={m} />)}
        </div>
        <p className="quiet">Only your doctor can change your medicines. This list shows what your papers say.</p>
      </section>

      {past.length > 0 && (
        <section className="roomy" aria-labelledby="past">
          <h2 id="past">Stopped or finished</h2>
          <div className="card rows">
            {past.map((m) => (
              <details key={m.medicine}>
                <summary><b>{m.medicine}</b><span>{recordLine(m)}</span></summary>
                <Papers medicine={m} />
              </details>
            ))}
          </div>
        </section>
      )}

      <section className="roomy" aria-labelledby="home">
        <h2 id="home">At home</h2>
        <div className="facts">
          {isAdding ? (
            <EntryForm category="medicine" onSave={add} onCancel={() => setIsAdding(false)} />
          ) : (
            <article className="fact">
              <h3 className="fact-name"><span className="tile-icon"><Icon name="search" /></span>Found an old strip?</h3>
              <p>Type the name on it, or <Link to="/ask">add a picture of it</Link>. I’ll look for it in your papers.</p>
              <button className="primary" onClick={() => setIsAdding(true)}><Roll>Check a strip</Roll></button>
            </article>
          )}
          <MedicineReminder />
        </div>
        {strips.data.length > 0 && <h3>My strips at home</h3>}
        {strips.data.map((s) => <StripCard key={s.id} strip={s} onChange={strips.reload} />)}
      </section>

      <PaperMedicines />

      <Link className="card link-card" to="/results">
        <strong>Is my health improving?</strong>
        <span>See your sugar, cholesterol and blood pressure this year</span>
      </Link>
    </>
  )
}
