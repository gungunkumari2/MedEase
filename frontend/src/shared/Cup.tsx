import fullCup from '../assets/drawings/cup-full.svg?raw'
import emptyCup from '../assets/drawings/cup.svg?raw'
import { Drawing } from './Icon'

/** A tea cup: full, or an empty outline. */
export function Cup({ state }: { state: 'full' | 'empty' }) {
  return <Drawing svg={state === 'full' ? fullCup : emptyCup} className={`cup cup-${state}`} />
}
