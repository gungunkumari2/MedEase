/** A button label that rolls up when pointed at, all at once or letter by letter. */
export function Roll({ children, byLetter = false }: { children: string; byLetter?: boolean }) {
  if (!byLetter) return <span className="roll"><span data-text={children}>{children}</span></span>
  return (
    <>
      <span className="roll" aria-hidden="true">
        {[...children].map((letter, i) => {
          const shown = letter === ' ' ? '\u00a0' : letter
          return <span key={i} data-text={shown} style={{ transitionDelay: `${i * 20}ms` }}>{shown}</span>
        })}
      </span>
      <span className="visually-hidden">{children}</span>
    </>
  )
}
