import { useLayoutEffect, useRef } from 'react'

// Open/close lists (Today's exercises, the exercise library): when an open card ABOVE the tapped one closes,
// the page would jump up by that card's height. useKeepInPlace(openId) gives keep(el, change): it notes where
// the tapped element is, makes the change, and right after React draws it scrolls back by the same amount,
// so the tapped card stays exactly under the finger. If the page can't scroll that far, the card goes to the top.
export function useKeepInPlace(dep: unknown) {
  const pending = useRef<{ el: Element; before: number } | null>(null)
  useLayoutEffect(() => {
    const p = pending.current
    pending.current = null
    if (!p || !p.el.isConnected) return
    const moved = p.el.getBoundingClientRect().top - p.before
    if (Math.abs(moved) > 1) window.scrollBy({ top: moved, behavior: 'instant' })
    if (p.el.getBoundingClientRect().top < 0) p.el.scrollIntoView({ block: 'start', behavior: 'instant' })
  }, [dep])
  return (el: Element | null, change: () => void) => {
    if (el) pending.current = { el, before: el.getBoundingClientRect().top }
    change()
  }
}
