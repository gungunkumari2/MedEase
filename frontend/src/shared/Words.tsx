/**
 * An answer that appears word by word. The whole answer has passed its checks before this starts:
 * it is only a gentle way to show it, and never text the AI is still writing.
 * `after` is how many words are shown before these.
 */
export function Words({ children, after = 0 }: { children: string; after?: number }) {
  if (!window.matchMedia?.('(prefers-reduced-motion: no-preference)').matches) return children
  const parts = children.split(/(\s+)/)
  const step = Math.min(60, 3000 / (parts.length / 2)) // a long answer still takes about 3 seconds
  return parts.map((part, i) => (i % 2 ? part : <span key={i} className="word" style={{ animationDelay: `${(after + i / 2) * step}ms` }}>{part}</span>))
}
