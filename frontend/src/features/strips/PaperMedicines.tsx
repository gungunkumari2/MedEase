import { useState } from 'react'
import { Link } from 'react-router-dom'
import { doseText, formatDate } from '../../shared/format'
import type { Origin } from '../../shared/types'
import { Notice, OriginTag } from '../../shared/ui'
import { useLoad } from '../../shared/useLoad'

type Listed = { medicine: string; action: keyof typeof ACTION; dose_mg: number | null; how_often: string; timing: string }
export type PaperList = { document_id: number; title: string; date: string; origin: Origin; medicines: Listed[]; also: string; quotes: string[] }

const ACTION = {
  started: 'Started',
  changed: 'Dose changed',
  continued: 'Same as before',
  stopped: 'Stopped',
  course: 'Short course',
  reported: 'Told by you, not checked',
}
const FIRST = 4
const count = (n: number) => `${n} ${n === 1 ? 'medicine' : 'medicines'}`

/** Each paper as it was written that day. What she takes now is decided elsewhere, at the top of the page. */
export function PaperMedicines() {
  const { data: papers, error } = useLoad<PaperList[]>('/medicines/papers')
  const [isAll, setIsAll] = useState(false)
  if (error) return <Notice tone="error">{error}</Notice>
  if (!papers?.length) return null
  const names = new Set(papers.flatMap((p) => p.medicines.map((m) => m.medicine.toLowerCase())))
  return (
    <section className="roomy" aria-labelledby="each-paper">
      <h2 id="each-paper">Medicines in each paper</h2>
      <p className="quiet">
        {papers.length} papers name {count(names.size)} in all. An old paper can show an old dose.
      </p>
      <div className="card rows">
        {(isAll ? papers : papers.slice(0, FIRST)).map((p) => (
          <details key={p.document_id}>
            <summary>
              <b>{p.title}<small>{formatDate(p.date)}</small></b>
              <span>{p.medicines.length ? count(p.medicines.length) : 'No medicine listed'}</span>
            </summary>
            {p.medicines.length > 0 && (
              <ul>
                {p.medicines.map((m) => (
                  <li key={m.medicine + m.action}>
                    <b>{m.medicine}</b> {ACTION[m.action]}
                    {m.dose_mg && <small>{doseText(m)}</small>}
                  </li>
                ))}
              </ul>
            )}
            {p.also && <p>Also given: {p.also}</p>}
            {p.quotes.map((q) => <blockquote key={q}>{q}</blockquote>)}
            <p><OriginTag origin={p.origin} /> <Link to={`/papers/${p.document_id}`}>Open this paper</Link></p>
          </details>
        ))}
      </div>
      {!isAll && papers.length > FIRST && <button className="small" onClick={() => setIsAll(true)}>Show all {papers.length} papers</button>}
    </section>
  )
}
