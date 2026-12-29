import { useEffect, useRef } from 'react'

/** Words turn from pale to dark as she scrolls down to them. */
export function ScrollFill({ children }: { children: string }) {
  const text = useRef<HTMLParagraphElement>(null)

  useEffect(() => {
    const words = [...text.current!.children]
    const fill = () => {
      const top = text.current!.getBoundingClientRect().top / window.innerHeight
      const filled = ((0.9 - top) / 0.6) * words.length // starts near the bottom, done above the middle
      words.forEach((word, i) => word.classList.toggle('filled', i < filled))
    }
    fill()
    window.addEventListener('scroll', fill, { passive: true })
    window.addEventListener('resize', fill)
    return () => {
      window.removeEventListener('scroll', fill)
      window.removeEventListener('resize', fill)
    }
  }, [])

  return <p className="statement" ref={text}>{children.split(' ').map((word, i) => <span key={i}>{word} </span>)}</p>
}
