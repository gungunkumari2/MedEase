import { useRef } from 'react'
import { Link } from 'react-router-dom'
import plate from '../../assets/drawings/plate.svg'
import { formatDate } from '../../shared/format'
import { Icon, type IconName } from '../../shared/Icon'

type Side = { label: string; value: string }
type Range = {
  type: 'range'; name: string; value: string; unit: string; limit: string
  before: string | null; before_date: string | null; band: [number, number]; spot: number
  place: 'above' | 'below' | 'inside' | null
}
export type Item =
  | Range
  | { type: 'compare' | 'eyes'; name: string; sides: [Side, Side] }
  | { type: 'medicine'; name: string; action: string; dose: string | null; details: string[] }
  | { type: 'fact' | 'check'; name: string; value: string }
  | { type: 'vaccine'; name: string; date: string; next: string }
  | { type: 'plate'; text: string; half: string; quarters: [string, string] }
  | { type: 'date'; date: string; text: string }
  | { type: 'main' | 'text' | 'tip' | 'urgent' | 'note'; text: string }

type Step = 'allergy' | 'background' | 'found' | 'vaccine' | 'medicines' | 'advice' | 'next'
export type PaperSection = { heading: string; text: string; step: Step; items: Item[] }

// The path through a paper: what matters most to her comes first.
const PATH: { step: Step; name: string; icon: IconName }[] = [
  { step: 'found', name: 'What was found', icon: 'search' },
  { step: 'vaccine', name: 'Vaccine', icon: 'shield' },
  { step: 'medicines', name: 'Medicines', icon: 'pill' },
  { step: 'advice', name: 'Advice', icon: 'heart' },
  { step: 'next', name: 'What is next', icon: 'calendar' },
  { step: 'allergy', name: 'Allergy', icon: 'alert' },
  { step: 'background', name: 'Background', icon: 'paper' },
]

// The picture only helps her find a line. The paper's words always stand beside it.
const TOPIC: [RegExp, IconName][] = [
  [/\b(?:feet|foot|toes?|toenails|barefoot|shoes|ankles?)\b/i, 'foot'],
  [/\b(?:walk|activity|exercise)/i, 'walk'],
  [/\b(?:strips?|tablets?|medicines?|metformin|losartan)\b/i, 'pill'],
  [/\b(?:water|blood|sample)\b/i, 'drop'],
  [/\btea\b|\bsugary?\b|\bsweet/i, 'cup'],
  [/\b(?:eyes?|vision|glasses)\b/i, 'eye'],
  [/\b(?:salt|meals?|rice|fruit|grains|eat)\b/i, 'meals'],
  [/\b(?:vaccine|arm)\b/i, 'shield'],
  [/\b(?:rest|sleep\w*|tired\w*|night)\b/i, 'bed'],
  [/\b(?:chest|breath\w*|cough|heart)\b/i, 'heart'],
  [/\b(?:clinic|doctor|contact)\b/i, 'chat'],
  [/\b(?:return|repeat|visit|weeks?|months?|admitted|discharged)\b/i, 'calendar'],
]
const topic = (text: string): IconName => TOPIC.find(([words]) => words.test(text))?.[1] ?? 'paper'

const WHEN: [RegExp, IconName][] = [[/morning/i, 'morning'], [/night|bedtime|evening/i, 'night'], [/meals|food/i, 'meals']]
const PLACE = { above: 'Above the range', below: 'Below the range', inside: 'In the range' }

type Pair = Extract<Item, { type: 'compare' | 'eyes' }>
const MAIN_ROWS = 4
const EASY_HEADING: Record<string, string> = { Assessment: 'In short', Findings: 'Measurements' }

/** The numbers of one table, with the two dates (or the two eyes) written once, at the top. */
function Pairs({ items }: { items: Pair[] }) {
  const [old, now] = items[0].sides
  const isChange = items[0].type === 'compare'
  const unit = (text: string) => text.match(/^[\d./]+( \D+)$/)?.[1]
  return (
    <table className="pairs">
      <thead>
        <tr><td /><th scope="col">{old.label}</th><th scope="col">{now.label === 'Today' ? 'That day' : now.label}</th></tr>
      </thead>
      <tbody>
        {items.map(({ name, sides: [a, b] }) => (
          <tr key={name}>
            <th scope="row">{name}</th>
            {/* The unit is written once, beside the newer number. */}
            <td className={isChange ? 'old' : ''}>{unit(a.value) && isChange && unit(a.value) === unit(b.value) ? a.value.replace(unit(a.value)!, '') : a.value}</td>
            <td>{b.value}</td>
          </tr>
        ))}
      </tbody>
    </table>
  )
}

function RangeRow({ item: r }: { item: Range }) {
  const isOut = r.place === 'above' || r.place === 'below'
  return (
    <div className={isOut ? 'slip range is-out' : 'slip range'}>
      <h4>{r.name}</h4>
      <p className="big">{r.value} <span>{r.unit}</span></p>
      <div className="range-bar" aria-hidden="true">
        <i className="range-band" style={{ left: `${r.band[0]}%`, width: `${r.band[1] - r.band[0]}%` }} />
        <i className="range-spot" style={{ left: `${r.spot}%` }} />
      </div>
      {r.place && <b className="range-word">{PLACE[r.place]}</b>}
      <small>
        <span>The paper’s range: {r.limit}</span>
        {r.before && <span>Before: {r.before}</span>}
      </small>
    </div>
  )
}

function Plate({ half, quarters }: { half: string; quarters: [string, string] }) {
  return (
    <div className="slip plate">
      <img src={plate} alt="" />
      <ul>
        <li><b>Half your plate</b> {half}</li>
        <li><b>A quarter</b> {quarters[0]}</li>
        <li><b>A quarter</b> {quarters[1]}</li>
      </ul>
    </div>
  )
}

function Entry({ item, isAllergy }: { item: Item; isAllergy: boolean }) {
  switch (item.type) {
    case 'range': return <RangeRow item={item} />
    case 'plate': return <Plate {...item} />
    case 'eyes':
    case 'compare': return <Pairs items={[item]} />
    case 'medicine': {
      const details = item.details.join(', ')
      return (
        <div className={`slip medicine ${item.action === 'Stopped' ? 'is-stopped' : ''}`}>
          <h4>{item.name}</h4>
          {item.action && <span className="tag">{item.action}</span>}
          {item.dose && <p className="big">{item.dose}</p>}
          <p className="when">{WHEN.filter(([words]) => words.test(details)).map(([, icon]) => <Icon key={icon} name={icon} />)} {details}</p>
        </div>
      )
    }
    case 'fact':
    case 'check':
      return <div className="slip fact-row"><h4>{item.name}</h4><p>{item.value}</p></div>
    case 'vaccine':
      return (
        <>
          <div className="slip"><h4>{item.name}</h4></div>
          <div className="slip fact-row"><h4>Given</h4><p>{formatDate(item.date)}</p></div>
          <div className="slip fact-row"><h4>Next due</h4><p>{item.next}</p></div>
        </>
      )
    case 'date':
      return (
        <div className="slip line">
          <span className="tile-icon"><Icon name="calendar" /></span>
          <div><p className="big">{formatDate(item.date)}</p><p>{item.text}</p></div>
        </div>
      )
    case 'main': return <p className="slip main-words">{item.text}</p>
    case 'note': return <p className="slip quiet">{item.text}</p>
    default:
      return (
        <p className={`slip line line-${item.type}`}>
          <span className="tile-icon"><Icon name={item.type === 'urgent' || isAllergy ? 'alert' : topic(item.text)} /></span>
          <span>{item.text}</span>
        </p>
      )
  }
}

/** One card for one heading of the paper. A long table shows its first rows, and the rest on one press. */
function Part({ section }: { section: PaperSection }) {
  const { items, heading, step } = section
  const pairs = items.filter((i): i is Pair => i.type === 'compare' || i.type === 'eyes')
  const others = items.filter((i) => i.type !== 'compare' && i.type !== 'eyes')
  const isNotChecked = /told by the patient/i.test(heading)
  return (
    <div className="part">
      {step !== 'allergy' && <h3>{EASY_HEADING[heading] ?? heading}</h3>}
      <div className={`panel ${isNotChecked ? 'not-checked' : ''} ${items.some((i) => i.type === 'main') ? 'panel-main' : ''}`}>
        {pairs.length > 0 && <Pairs items={pairs.slice(0, MAIN_ROWS)} />}
        {pairs.length > MAIN_ROWS && (
          <details className="more">
            <summary>Show {pairs.length - MAIN_ROWS} more</summary>
            <Pairs items={pairs.slice(MAIN_ROWS)} />
          </details>
        )}
        {others.map((item, i) => <Entry key={i} item={item} isAllergy={step === 'allergy'} />)}
      </div>
    </div>
  )
}

/** One paper as a path of pictures. Every word and number comes from the paper itself. */
export function Picture({ sections, date }: { sections: PaperSection[]; date: string }) {
  const places = useRef<Partial<Record<Step, HTMLElement | null>>>({})
  const path = PATH.filter(({ step }) => sections.some((s) => s.step === step))
  // A laboratory table has one earlier date for all its rows, so it is written once.
  const before = sections.flatMap((s) => s.items).find((i) => i.type === 'range' && i.before_date) as Range | undefined
  const isMain = (s: PaperSection) => s.items.some((i) => i.type === 'main')

  function go(step: Step) {
    const place = places.current[step]
    if (place instanceof HTMLDetailsElement) place.open = true
    place?.scrollIntoView({ behavior: 'smooth' })
  }

  return (
    <div className="picture">
      {path.length > 1 && (
        <nav className="path" aria-label="Parts of this paper">
          {path.map(({ step, name, icon }) => (
            <button key={step} onClick={() => go(step)}><span className="tile-icon"><Icon name={icon} /></span>{name}</button>
          ))}
        </nav>
      )}
      {path.map(({ step, name, icon }) => {
        const title = <><span className="tile-icon"><Icon name={icon} /></span>{name}</>
        const parts = sections
          .filter((s) => s.step === step)
          .sort((a, b) => Number(isMain(b)) - Number(isMain(a))) // what the doctor concluded comes first
          .map((s, i) => <Part key={i} section={s} />)
        // The background matters least, so it waits behind one press.
        if (step === 'background' && path.length > 1) {
          return (
            <details key={step} className="step" ref={(el) => { places.current[step] = el }}>
              <summary><h2>{title}</h2></summary>
              {parts}
            </details>
          )
        }
        return (
          <section key={step} className={`step step-${step}`} aria-label={name} ref={(el) => { places.current[step] = el }}>
            <h2>{title}</h2>
            {step === 'medicines' && (
              <p className="quiet">Written on {formatDate(date)}. Doses can change later. <Link to="/medicines">See my medicines now</Link></p>
            )}
            {before?.before_date && step === 'found' && <p className="quiet">“Before” means {formatDate(before.before_date)}.</p>}
            {parts}
          </section>
        )
      })}
    </div>
  )
}
