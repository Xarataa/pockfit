import { useEffect, useRef, useState } from 'react'
import { fmtSecs } from '../lib/exAmount'
import { tap } from '../lib/haptics'
import { t } from '../lib/i18n'
import { Bar, Icon } from '../ui'

// Countdown for exercises counted in time (plank 3:00), builder part 2 (121).
// Counts from the clock, not from ticks, so it stays right if the phone is slow or the screen locks for a moment.
// At 0 the phone buzzes and onDone(secs, true) ticks the next set; Stop early gives onDone(elapsed, false),
// which only writes the seconds (the trainee decides whether to tick).
export default function SetTimer({ secs, onDone }: { secs: number; onDone: (secs: number, full: boolean) => void }) {
  const [endAt, setEndAt] = useState<number | null>(null)
  const [left, setLeft] = useState(secs)
  const [justDone, setJustDone] = useState(false)
  // the newest onDone (it reads the newest sets), without restarting the countdown
  const doneRef = useRef(onDone)
  useEffect(() => { doneRef.current = onDone })

  useEffect(() => {
    if (endAt == null) return
    const id = window.setInterval(() => {
      const l = Math.max(0, Math.ceil((endAt - Date.now()) / 1000))
      setLeft(l)
      if (l === 0) {
        window.clearInterval(id)
        setEndAt(null)
        setLeft(secs)
        setJustDone(true)
        tap('light')
        navigator.vibrate?.([200, 100, 200])
        doneRef.current(secs, true)
      }
    }, 200)
    return () => window.clearInterval(id)
  }, [endAt, secs])

  const running = endAt != null
  const start = () => { setJustDone(false); setLeft(secs); setEndAt(Date.now() + secs * 1000) }
  const stop = () => {
    const done = secs - left
    setEndAt(null)
    setLeft(secs)
    if (done > 0) doneRef.current(done, false)
  }

  return (
    <div className={`flex items-center gap-3 rounded-[14px] px-3.5 py-3 ${running ? 'bg-hero text-white' : 'bg-field'}`}>
      <div className="min-w-0 flex-1">
        <p role="timer" aria-label={t('Time left')} className="big text-[34px] leading-none tabular-nums">{fmtSecs(running ? left : secs)}</p>
        <div className="mt-2">
          {running
            ? <Bar pct={((secs - left) / secs) * 100} tone="pri" onDark />
            : <p className={`text-xs font-bold ${justDone ? 'text-ok-ink' : 'text-mut'}`} aria-live="polite">{justDone ? t('Time! Set ticked.') : t('Start, and the set ticks itself at 0.')}</p>}
        </div>
      </div>
      {running ? (
        <button type="button" onClick={stop} className="flex h-12 flex-none items-center gap-1.5 rounded-[12px] bg-white/15 px-4 text-sm font-bold text-white">
          <Icon name="pause" className="icon-in h-4 w-4" />{t('Stop')}
        </button>
      ) : (
        <button type="button" onClick={start} className="flex h-12 flex-none items-center gap-1.5 rounded-[12px] bg-pri px-4 text-sm font-bold text-on-pri">
          <Icon name="play" className="icon-in h-4 w-4" />{t('Start timer')}
        </button>
      )}
    </div>
  )
}
