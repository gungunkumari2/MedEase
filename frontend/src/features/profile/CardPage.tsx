import { Link } from 'react-router-dom'
import { Icon } from '../../shared/Icon'
import { Roll } from '../../shared/Roll'
import type { Quote } from '../../shared/types'
import { OriginTag, PageHead, PageStatus, QuoteSource } from '../../shared/ui'
import { useLoad } from '../../shared/useLoad'

type Item = { text: string; source: Quote | null }
export type HealthCard = { name: string; groups: { name: string; items: Item[] }[]; dates: (Item & { when: string })[] }

function Fact({ item }: { item: Item }) {
  if (!item.source) return <><b>{item.text}</b> <OriginTag origin="history" /></>
  return (
    <details>
      <summary>{item.text} {item.source.origin !== 'document' && <OriginTag origin={item.source.origin} />}</summary>
      <QuoteSource source={item.source} />
    </details>
  )
}

export function CardPage() {
  const { data: card, error } = useLoad<HealthCard>('/profile')
  if (!card) return <PageStatus error={error} />
  return (
    <>
      <PageHead title="My health card">The most important things about you. Press any line to see the paper it comes from.</PageHead>
      <div className="columns">
        <article className="health-card">
          <header><Icon name="heart" /><div><small>MedEase health card</small><h2>{card.name}</h2></div></header>
          <p className="card-origin"><OriginTag origin="document" /> <small>unless a line is marked</small> <OriginTag origin="history" /></p>
          {card.groups.map((g) => g.items.length > 0 && (
            <section key={g.name} aria-label={g.name}>
              <h3>{g.name}</h3>
              <ul className="rows">{g.items.map((item) => <li key={item.text}><Fact item={item} /></li>)}</ul>
            </section>
          ))}
          <p className="quiet">Something missing? You can add it yourself.</p>
          <Link className="pill small" to="/history"><Roll>Add to my history</Roll></Link>
        </article>

        <section aria-label="Dates to remember">
          <h2>Dates to remember</h2>
          <div className="card rows">
            {card.dates.map((d) => (
              <details key={d.when + d.text}>
                <summary><b>{d.text}</b><span>{d.when}</span></summary>
                {d.source ? <QuoteSource source={d.source} /> : <OriginTag origin="history" />}
              </details>
            ))}
          </div>
          <p className="quiet">Where a paper gives only a month, only the month is shown.</p>
          <Link className="action gap" to="/visit"><Icon name="calendar" /><span><strong>Get ready for my visit</strong>What to do before, and what to ask.</span></Link>
          <Link className="action gap" to="/visit/sheet"><Icon name="print" /><span><strong>Print a page for my doctor</strong>Medicines, results and questions together.</span></Link>
        </section>
      </div>
    </>
  )
}
