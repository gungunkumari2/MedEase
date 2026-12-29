import { useEffect, useState } from 'react'
import { Icon } from './Icon'

/** Shown while the AI on this laptop works. The words change once, so she can see it has not stopped. */
export function Thinking({ first = 'Looking in your papers', then = 'Almost there. I am checking it against your papers' }: { first?: string; then?: string }) {
  const [isLong, setIsLong] = useState(false)
  useEffect(() => {
    const timer = setTimeout(() => setIsLong(true), 4000)
    return () => clearTimeout(timer)
  }, [])
  return (
    <div className="thinking" role="status">
      <span className="helper-face"><Icon name="help" /></span>
      <span className="dots" aria-hidden="true"><i /><i /><i /></span>
      <span>{isLong ? then : first}</span>
    </div>
  )
}
