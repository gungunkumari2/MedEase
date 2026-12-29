import { Link } from 'react-router-dom'
import { daysLeft, formatDate } from '../../shared/format'
import { Icon, type IconName } from '../../shared/Icon'
import { PLACES } from '../../shared/places'
import type { Medicine, Origin } from '../../shared/types'
import { Notice, OriginTag, PageHead } from '../../shared/ui'
import { useLoad } from '../../shared/useLoad'
import type { Results } from '../results/ResultsPage'
import type { Visit } from '../visit/VisitPage'

/** One icon, one big figure, one line. A note is only for something she should check. */
function Fact({ to, icon, name, figure, line, note, origin }: { to: string; icon: IconName; name: string; figure: string; line?: string; note?: string | false; origin?: Origin }) {
  return (
    <Link className="fact" to={to}>
      <span className="fact-name"><span className="tile-icon"><Icon name={icon} /></span>{name}<Icon name="arrow" /></span>
      <strong className="figure">{figure}</strong>
      {line && <span className="fact-line">{line}</span>}
      {note && <em><Icon name="alert" /> {note}</em>}
      {origin && <OriginTag origin={origin} />}
    </Link>
  )
}

export function DashboardPage() {
  const visit = useLoad<Visit>('/visit')
  const results = useLoad<Results>('/results')
  const medicines = useLoad<Medicine[]>('/medicines')

  const error = visit.error || results.error || medicines.error
  const current = medicines.data?.filter((m) => m.status === 'current')
  const sugar = results.data?.tests.find((t) => t.test === 'HbA1c')
  const latest = sugar?.readings.at(-1)

  const origins = [current?.[0]?.sources[0]?.origin, visit.data?.source?.origin, latest?.source.origin]
  // Said once when all three come from the same place. Otherwise each card says its own.
  const isSame = new Set(origins.filter(Boolean)).size === 1
  const [medicineFrom, visitFrom, sugarFrom] = isSame ? [] : origins

  return (
    <>
      <PageHead title="Namaste, Maya" isStart>Here is what your papers say.</PageHead>
      {error && <Notice tone="error">{error}</Notice>}
      <div className="home">
        <div className="facts-head">
          <h2>At a glance</h2>
          {isSame && <OriginTag origin={origins.find(Boolean)!} />}
        </div>
        <div className="facts">
          <Fact
            to="/medicines" icon="pill" name="My medicines" origin={medicineFrom}
            figure={current ? `${current.length} ${current.length === 1 ? 'medicine' : 'medicines'} now` : '…'}
            line={current?.map((m) => m.medicine).join(', ')}
          />
          <Fact
            to="/visit" icon="calendar" name="My next visit" origin={visitFrom}
            figure={visit.data ? (visit.data.date ? daysLeft(visit.data.days_left ?? 0) : 'No date yet') : '…'}
            line={visit.data?.date ? formatDate(visit.data.date) : undefined}
            note={!!visit.data?.later.length && 'Your papers also give another date'}
          />
          <Fact
            to="/results" icon="drop" name="My blood sugar" origin={sugarFrom}
            figure={latest ? `${latest.value} ${sugar!.unit}` : results.data ? 'No result yet' : '…'}
            line={latest && `HbA1c, ${formatDate(latest.date)}`}
          />
        </div>
        <h2 id="places">What would you like to do?</h2>
        <nav className="places" aria-labelledby="places">
          {PLACES.map((p) => <Link key={p.to} to={p.to}><Icon name={p.icon} />{p.name}</Link>)}
        </nav>
        <Link className="sign-out" to="/sign-out">Not Maya? Sign out</Link>
      </div>
    </>
  )
}
