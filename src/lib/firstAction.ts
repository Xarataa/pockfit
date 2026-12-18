// "the trainee just did something useful" (a meal, a set, a weight): NotifyAsk waits for this before asking a
// trainee on their own to turn on notifications (2026-12-12), because people say yes right after they got value
export const FIRST_ACTION = 'pockfit:did-something'
export function didSomething() {
  try {
    window.dispatchEvent(new Event(FIRST_ACTION))
  } catch { /* not in a browser */ }
}
