import { useEffect } from 'react'
import { useLocation, useNavigationType } from 'react-router-dom'

// A new screen opens at the top (Giorgi, 2026-11-13: a legal page opened where the last page was scrolled).
// Going back (the phone's back gesture or browser back) keeps the browser's own place.
export default function ScrollToTop() {
  const { pathname } = useLocation()
  const type = useNavigationType()
  useEffect(() => {
    if (type !== 'POP') window.scrollTo(0, 0)
  }, [pathname, type])
  return null
}
