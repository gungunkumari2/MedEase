import { useEffect, useRef } from 'react'
import { Icon } from '../../shared/Icon'
import { Chat } from './Chat'

/** The helper window. It opens over any page and fills the screen on a phone. */
export function ChatHelper({ onClose }: { onClose: () => void }) {
  const title = useRef<HTMLHeadingElement>(null)

  useEffect(() => {
    const opener = document.activeElement as HTMLElement | null
    title.current?.focus() // not the text box: on a phone that would open the keyboard over the questions
    const onKey = (event: KeyboardEvent) => event.key === 'Escape' && onClose()
    window.addEventListener('keydown', onKey)
    return () => {
      window.removeEventListener('keydown', onKey)
      opener?.focus()
    }
  }, [onClose])

  return (
    <section className="helper" role="dialog" aria-labelledby="helper-title">
      <header>
        <h2 id="helper-title" ref={title} tabIndex={-1}><Icon name="help" /> Ask about your papers</h2>
        <button className="small" onClick={onClose}><Icon name="close" /> Close</button>
      </header>
      <Chat />
    </section>
  )
}
