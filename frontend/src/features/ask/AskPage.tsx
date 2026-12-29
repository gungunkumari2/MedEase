import { PageHead } from '../../shared/ui'
import { PhotoCheck } from '../strips/PhotoCheck'
import { Chat } from './Chat'

export function AskPage() {
  return (
    <>
      <PageHead title="Ask about your papers">I answer only from your papers and what you wrote yourself. If they don’t say, I’ll tell you.</PageHead>
      <div className="ask-page"><Chat isPage /><PhotoCheck /></div>
    </>
  )
}
