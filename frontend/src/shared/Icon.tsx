import { icons } from '../assets/icons'

export type IconName = keyof typeof icons

/** An SVG file from src/assets, placed in the page itself so styles.css can colour it. Only for our own files. */
export function Drawing({ svg, className }: { svg: string; className: string }) {
  const shapes = svg.replace(/<\/?svg[^>]*>/g, '')
  return <svg viewBox="0 0 24 24" className={className} aria-hidden="true" dangerouslySetInnerHTML={{ __html: shapes }} />
}

/** Small line pictures. They sit beside a word. Only the round chat button stands alone, with a label for screen readers. */
export function Icon({ name }: { name: IconName }) {
  return <Drawing svg={icons[name]} className="icon" />
}
