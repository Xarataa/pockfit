import { useEffect, useState } from 'react'
import { useKept } from '../lib/kept'
import { t } from '../lib/i18n'
import { supabase } from '../lib/supabase'
import { btn, btnSecondary, errorBox } from '../styles'

type Ask = { id: string; coach_name: string }

// A coach who ended coaching asks to start again (56_restart_question.sql): the client answers
// on Today. Yes = back with that coach; No = stays on their own. `onDone` reloads the page.
export default function RestartAsk({ onDone }: { onDone: () => void }) {
  const [asks, setAsks] = useKept<Ask[]>('RestartAsk.RestartAsk.asks', [])
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')

  useEffect(() => {
    supabase.rpc('my_restart_requests').then(({ data }) => setAsks((data as Ask[]) ?? []))
  }, [])

  const answer = async (a: Ask, yes: boolean) => {
    setBusy(true)
    setErr('')
    const { error } = await supabase.rpc('respond_restart', { row_id: a.id, yes })
    setBusy(false)
    if (error) return setErr(error.message)
    setAsks((list) => list.filter((x) => x.id !== a.id))
    onDone()
  }

  if (asks.length === 0) return null
  const a = asks[0]
  return (
    <div className="flex flex-col gap-3 rounded-[18px] bg-sec-soft p-4">
      <p className="big text-[19px]">{t('{coach} wants to restart coaching with you.', { coach: a.coach_name })}</p>
      <p className="text-sm">{t('Yes brings back your programs and chat with them. No keeps you on your own.')}</p>
      {err && <p className={errorBox}>{err}</p>}
      <div className="grid grid-cols-2 gap-2">
        <button type="button" disabled={busy} onClick={() => answer(a, false)} className={btnSecondary}>{t('No, thanks')}</button>
        <button type="button" disabled={busy} onClick={() => answer(a, true)} className={`${btn} h-11`}>{t('Yes, start again')}</button>
      </div>
    </div>
  )
}
