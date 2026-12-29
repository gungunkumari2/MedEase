import { formatDate } from '../../shared/format'
import { Icon, type IconName } from '../../shared/Icon'
import type { Origin, Quote } from '../../shared/types'
import { OriginTag, PageHead, PageStatus } from '../../shared/ui'
import { useLoad } from '../../shared/useLoad'
import { Link } from 'react-router-dom'

type Reading = { date: string; value: string; source: Quote }
type Test = { test: string; unit: string; readings: Reading[] }
export type Results = {
  tests: Test[]
  assessment: { text: string; date: string; document_id: number; origin: Origin } | null
}

// Also the order they are shown in.
const PLAIN_NAME: Record<string, string> = {
  HbA1c: 'Average blood sugar, about 3 months',
  'LDL cholesterol': 'One of the cholesterol tests',
  'Blood pressure': 'Two numbers, measured at each visit',
}

const ICON: Record<string, IconName> = { HbA1c: 'drop', 'Blood pressure': 'heart' }

const WIDTH = 320
const HEIGHT = 168
const TOP = 40
const BOTTOM = 128
const EDGE = 8

const monthName = (iso: string) => formatDate(iso).split(' ')[1]

/** "February to November 2026" */
function spanOf(tests: Test[]) {
  const dates = tests.flatMap((t) => t.readings.map((r) => r.date)).sort()
  const [first, last] = [dates[0], dates.at(-1)!].map((d) => formatDate(d).split(' ').slice(1))
  if (first.join() === last.join()) return last.join(' ')
  return `${first[1] === last[1] ? first[0] : first.join(' ')} to ${last.join(' ')}`
}

/** One line from her first test to her latest. Every number is written once, and the latest is the largest. */
export function Chart({ test: { test, unit, readings } }: { test: Test }) {
  // Blood pressure is "126/78", so it has two lines. The other tests have one.
  const lines = readings[0].value.split('/').map((_, i) => readings.map((r) => Number(r.value.split('/')[i])))
  const all = lines.flat()
  const [low, high] = [Math.min(...all), Math.max(...all)]
  const y = (v: number) => BOTTOM - ((v - low) / (high - low || 1)) * (BOTTOM - TOP)

  const times = readings.map((r) => Date.parse(r.date))
  const last = readings.length - 1
  const xs = times.map((t) => EDGE + ((t - times[0]) / (times[last] - times[0] || 1)) * (WIDTH - 2 * EDGE))
  const anchor = (i: number) => (i === 0 ? 'start' : i === last ? 'end' : 'middle')
  const paths = lines.map((values) => values.map((v, i) => `${xs[i]},${y(v)}`))
  // Soft colour under the line, or between the two lines of a blood pressure.
  const under = paths[1] ? [...paths[1]].reverse() : [`${xs[last]},${BOTTOM + 12}`, `${xs[0]},${BOTTOM + 12}`]
  const isManyYears = readings[0].date.slice(0, 4) !== readings[last].date.slice(0, 4)

  return (
    <svg viewBox={`0 0 ${WIDTH} ${HEIGHT}`} className="chart" role="img" aria-label={`${test}: ${readings.map((r) => `${r.value} ${unit} on ${formatDate(r.date)}`).join(', ')}`}>
      <polygon points={[...paths[0], ...under].join(' ')} />
      {paths.map((points, line) => <polyline key={line} points={points.join(' ')} />)}
      {lines.map((values, line) => values.map((v, i) => (
        <circle key={`${line}-${i}`} className={i === last ? 'is-latest' : undefined} cx={xs[i]} cy={y(v)} r={i === last ? 6 : 4.5} />
      )))}
      {readings.map((r, i) => {
        const isClose = i > 0 && xs[i] - xs[i - 1] < 45 // no room beside the one before: under its dot
        const isFalling = i > 0 && lines[0][i] < lines[0][i - 1] // starts at the dot, clear of the line coming down
        return (
          <g key={r.date}>
            <text
              className={i === last ? 'chart-value is-latest' : 'chart-value'}
              x={xs[i]} y={y(lines[0][i]) + (isClose ? 20 : i === last ? -15 : -11)}
              textAnchor={i < last && isFalling ? 'start' : anchor(i)}
            >
              {r.value}
            </text>
            {!isClose && (
              <text className="chart-month" x={xs[i]} y={HEIGHT - 6} textAnchor={anchor(i)}>
                {monthName(r.date).slice(0, 3)}{isManyYears && ` ${r.date.slice(0, 4)}`}
              </text>
            )}
          </g>
        )
      })}
    </svg>
  )
}

export function ResultsPage() {
  const { data, error } = useLoad<Results>('/results')
  if (!data) return <PageStatus error={error} />
  const order = Object.keys(PLAIN_NAME)
  const tests = [...data.tests].sort((a, b) => order.indexOf(a.test) - order.indexOf(b.test))
  // Said once when every result comes from the same place. Otherwise each one says its own.
  const origins = [...new Set(tests.flatMap((t) => t.readings.map((r) => r.source.origin)))]
  return (
    <>
      <PageHead title="My results this year" />
      {data.assessment && (
        <section className="doctor-says" aria-labelledby="doctor-wrote">
          <div className="facts-head">
            <h2 id="doctor-wrote">What your doctor wrote</h2>
            <OriginTag origin={data.assessment.origin} />
          </div>
          <blockquote className="paper-text">{data.assessment.text}</blockquote>
          <Link to={`/papers/${data.assessment.document_id}`}>Visit of {formatDate(data.assessment.date)}</Link>
        </section>
      )}
      <div className="facts-head">
        <h2>My tests <small>{spanOf(tests)}</small></h2>
        {origins.length === 1 && <OriginTag origin={origins[0]} />}
      </div>
      <div className="facts">
        {tests.map((test) => (
            <section className="fact" key={test.test}>
              <h2 className="fact-name"><span className="tile-icon"><Icon name={ICON[test.test] ?? 'chart'} /></span>{test.test} <small>{test.unit}</small></h2>
              <p>{PLAIN_NAME[test.test]}</p>
              <Chart test={test} />
              <ul className="papers-of" aria-label="Open the paper of each test">
                <Icon name="paper" />
                {test.readings.map((r) => (
                  <li key={r.date}>
                    <Link to={`/papers/${r.source.document_id}`} aria-label={`${formatDate(r.date)}: ${r.value} ${test.unit}. Open the paper`}>
                      {Number(r.date.slice(8))} {monthName(r.date).slice(0, 3)}
                    </Link>
                    {origins.length > 1 && <OriginTag origin={r.source.origin} />}
                  </li>
                ))}
              </ul>
            </section>
        ))}
      </div>
      <p className="quiet">Each dot is a test. Press a date to open its paper.</p>
      <p className="quiet">
        The lab marks HbA1c as high above 5.7 %. That is the lab’s general range, not a personal target.
        Your papers don’t give your own target number, so ask your doctor.
      </p>
    </>
  )
}
