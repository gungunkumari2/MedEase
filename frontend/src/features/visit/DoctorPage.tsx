import { formatDate } from '../../shared/format'
import { Roll } from '../../shared/Roll'
import { Icon, type IconName } from '../../shared/Icon'
import type { Entry, Medicine, Quote } from '../../shared/types'
import { PageHead, PageStatus } from '../../shared/ui'
import { useLoad } from '../../shared/useLoad'
import type { CheckIns } from '../checkin/CheckInPage'
import { Chart, type Results } from '../results/ResultsPage'
import type { Strip } from '../strips/StripsPage'
import { LABEL } from '../strips/verdicts'
import type { Visit } from './VisitPage'

/** The top of the page says once that facts are from her papers, so a line only adds a label when it is not. */
function From({ source }: { source: Quote }) {
  return <small>{source.origin === 'added' && 'Paper added by the patient: '}{source.title}, {formatDate(source.date)}</small>
}

/** "Visit note: 12 May 2026, 10 November 2026". Each paper's name once, with the date of every result in it. */
function papersOf(readings: Results['tests'][number]['readings']) {
  const papers = new Map<string, string[]>()
  for (const { date, source } of readings) {
    const name = `${source.origin === 'added' ? 'Paper added by the patient, ' : ''}${source.title}`
    const when = date === source.date ? formatDate(date) : `${formatDate(date)} (written on ${formatDate(source.date)})`
    papers.set(name, [...(papers.get(name) ?? []), when])
  }
  return [...papers].map(([name, dates]) => `${name}: ${dates.join(', ')}`)
}

function Head({ icon, children }: { icon: IconName; children: string }) {
  return <h3><Icon name={icon} /> {children}</h3>
}

/** One page to print or show. It only repeats her records, each with where it came from. */
export function DoctorPage() {
  const visit = useLoad<Visit>('/visit')
  const medicines = useLoad<Medicine[]>('/medicines')
  const results = useLoad<Results>('/results')
  const strips = useLoad<Strip[]>('/medicines/strips')
  const history = useLoad<Entry[]>('/history')
  const checkIns = useLoad<CheckIns>('/checkins')

  // All or nothing: a page with a part missing could mislead the doctor.
  if (!visit.data || !medicines.data || !results.data || !strips.data || !history.data || !checkIns.data) {
    return <PageStatus error={visit.error || medicines.error || results.error || strips.error || history.error || checkIns.error} />
  }
  const symptomName = (key: string) => key === 'none' ? 'none of the symptoms listed in MedEase' : checkIns.data!.symptoms.find((s) => s.key === key)?.name ?? key
  const current = medicines.data.filter((m) => m.status === 'current')
  const stopped = medicines.data.filter((m) => m.status === 'stopped')
  const allergies = history.data.filter((e) => e.category === 'allergy')
  const symptoms = history.data.filter((e) => e.category === 'symptom')
  const questions = visit.data.questions.filter((q) => !q.asked)

  return (
    <>
      <PageHead title="Page for my doctor">Print it, or show it on this screen at your visit.</PageHead>
      <button className="primary print-button" onClick={() => window.print()}><Icon name="print" /> <Roll>Print this page</Roll></button>

      <article className="sheet">
        <header>
          <h2>Maya Example</h2>
          <p><Icon name="calendar" /> {visit.data.date ? `Visit on ${formatDate(visit.data.date)}` : 'Next visit'}</p>
          <small>From her papers, unless a line says something else. Please check it against your records.</small>
        </header>

        <section className="sheet-allergy">
          <Head icon="alert">Allergies</Head>
          <ul>
            {visit.data.allergies.map((a) => <li key={a.quote}><b>{a.quote}</b><From source={a} /></li>)}
            {allergies.map((e) => <li key={e.id}><b>{e.title}</b> {e.details}<small>Told by the patient</small></li>)}
          </ul>
          {visit.data.allergies.length === 0 && allergies.length === 0 && <p>None written in these papers.</p>}
        </section>

        <section>
          <Head icon="pill">Medicines in the papers now</Head>
          <ul className="tiles">
            {current.map((m) => (
              <li key={m.medicine}>
                <b>{m.medicine}</b>
                {m.dose_mg && <strong>{m.dose_mg} mg</strong>}
                <span>{[m.how_often, m.timing].filter(Boolean).join(', ') || (!m.dose_mg && 'no dose written')}</span>
                <From source={m.sources[0]} />
              </li>
            ))}
          </ul>
          {current.flatMap((m) => m.conflicts.map((c) => (
            <em key={m.medicine + c.document_id}><b>Please check {m.medicine}.</b> {c.title}, {formatDate(c.date)}, says {c.dose_mg} mg (told by the patient, not checked).</em>
          )))}
          {stopped.length > 0 && (
            <ul className="stopped">
              {stopped.map((m) => <li key={m.medicine}><Icon name="close" /> <b>{m.medicine}</b> stopped on {formatDate(m.since)}<From source={m.sources[0]} /></li>)}
            </ul>
          )}
        </section>

        <section>
          <Head icon="chart">Results</Head>
          <ul className="tiles">
            {results.data.tests.map((t) => (
              <li key={t.test}>
                <b>{t.test} <small>{t.unit}</small></b>
                <Chart test={t} />
                {papersOf(t.readings).map((line) => <small key={line}>{line}</small>)}
              </li>
            ))}
          </ul>
        </section>

        <div className="sheet-ends">
          <section>
            <Head icon="chat">Questions to ask</Head>
            {questions.length === 0 && <p>None saved yet.</p>}
            <ul className="ask-list">{questions.map((q) => <li key={q.id}>{q.text}</li>)}</ul>
          </section>

          {(strips.data.length > 0 || symptoms.length > 0 || checkIns.data.check_ins.length > 0) && (
            <section>
              <Head icon="pencil">Told by the patient</Head>
              <ul className="told">
                {strips.data.map((s) => (
                  <li key={s.id}><b>Strip at home</b><span>{s.name}{s.strength_mg ? ` ${s.strength_mg} mg` : ''}: {LABEL[s.verdict].text.toLowerCase()}</span></li>
                ))}
                {symptoms.map((e) => <li key={e.id}><b>{e.title}</b><span>{e.details}</span></li>)}
                {checkIns.data.check_ins.slice(0, 14).map((c) => (
                  <li key={c.day}>
                    <b>{formatDate(c.day)}</b>
                    <span>
                      {[
                        `felt ${{ good: 'good', okay: 'so-so', unwell: 'not well' }[c.feeling]}`,
                        c.bp_high && `blood pressure ${c.bp_high}/${c.bp_low} mmHg (measured by the patient)`,
                        ...c.symptoms.map((key) => symptomName(key)),
                        c.note && `“${c.note}”`,
                      ].filter(Boolean).join('; ')}
                    </span>
                  </li>
                ))}
              </ul>
            </section>
          )}
        </div>
      </article>
    </>
  )
}
