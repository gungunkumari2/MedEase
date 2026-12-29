import { useEffect, useRef } from 'react'

const EASE = 'cubic-bezier(0.44, 0, 0.56, 1)'
const FAN = 'fan'

// What moves in, from where (px right, px down), and for how long. The first match wins.
const ENTRANCES: [selector: string, x: number | typeof FAN, y: number, ms: number][] = [
  ['.hero h1', 0, 33, 500],
  ['.stats > *, .signin-card', 0, 87, 600],
  ['.intro > *', 0, 200, 600],
  ['.pair > :first-child', -150, 0, 700],
  ['.pair > :last-child', 150, 0, 800],
  ['.features > *', FAN, 150, 700],
  ['.landing > section > h2, .timeline > *, .bento > * > *, .story > *, .faq, .band h2, .band .pill, .band .chips', 0, 150, 700],
]
// Start just outside the screen, so nothing flashes at the edge.
const EDGE = 60
const isNear = ({ top, bottom }: DOMRect) => bottom > -EDGE && top < innerHeight + EDGE

const ALL = ENTRANCES.map(([selector]) => selector).join(', ')

function enter(el: Element): Animation {
  const [, x, y, ms] = ENTRANCES.find(([selector]) => el.matches(selector))!
  const index = [...el.parentElement!.children].indexOf(el)
  const box = el.getBoundingClientRect()
  const row = el.parentElement!.getBoundingClientRect()
  // Side by side on a desktop, the cards start stacked in the middle and spread out.
  if (x === FAN && row.width > box.width * 3) {
    const toMiddle = row.left + row.width / 2 - (box.left + box.width / 2)
    return el.animate([{ translate: `${toMiddle}px 0` }, { translate: '0 0' }], { duration: 1800, easing: 'cubic-bezier(0.2, 1.08, 0.3, 1)' })
  }
  const from = box.top < 0 ? -y : y // scrolling up, it comes down from above
  return el.animate(
    [{ opacity: 0, translate: `${x === FAN ? 0 : x}px ${from}px` }, { opacity: 1, translate: '0 0' }],
    { duration: ms + Math.min(index, 3) * 100, easing: EASE },
  )
}

/**
 * Only for the opening page. Pages with her records stay still, so they are easy to read.
 * Parts of a page move in every time they come into view, scrolling down or up. Nothing is hidden beforehand,
 * so if this cannot run she still sees everything.
 */
export function Motion() {
  const cursor = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!('IntersectionObserver' in window) || matchMedia('(prefers-reduced-motion: reduce)').matches) return
    const content = document.getElementById('content')!
    const seen = new WeakSet<Element>()
    const shown = new Set<Element>()
    const moving = new Set<Element>()
    const show = (el: Element) => {
      if (shown.has(el)) return
      shown.add(el)
      moving.add(el)
      enter(el).onfinish = () => {
        moving.delete(el)
        if (!isNear(el.getBoundingClientRect())) shown.delete(el)
      }
    }
    const inView = new IntersectionObserver((entries) => {
      for (const { isIntersecting, target } of entries) {
        if (isIntersecting) show(target)
        // A part that is still moving can leave the screen by itself. Counting that would replay it forever.
        else if (!moving.has(target)) shown.delete(target)
      }
    }, { rootMargin: `${EDGE}px 0px` })
    let frame = 0
    const scan = () => {
      for (const el of content.querySelectorAll(ALL)) {
        if (seen.has(el)) continue
        seen.add(el)
        // Already on screen: start before it is painted, so it does not flash.
        if (isNear(el.getBoundingClientRect())) show(el)
        inView.observe(el)
      }
    }
    const added = new MutationObserver(() => {
      cancelAnimationFrame(frame)
      frame = requestAnimationFrame(scan)
    })
    added.observe(content, { childList: true, subtree: true })
    scan()

    const follow = (e: PointerEvent) => {
      cursor.current!.style.translate = `${e.clientX}px ${e.clientY}px`
      cursor.current!.style.opacity = '1'
    }
    const hide = () => { cursor.current!.style.opacity = '0' }
    window.addEventListener('pointermove', follow)
    document.documentElement.addEventListener('pointerleave', hide)
    return () => {
      cancelAnimationFrame(frame)
      inView.disconnect()
      added.disconnect()
      window.removeEventListener('pointermove', follow)
      document.documentElement.removeEventListener('pointerleave', hide)
    }
  }, [])

  return <div className="cursor" ref={cursor} aria-hidden="true" />
}
