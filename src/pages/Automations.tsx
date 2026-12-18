import { useEffect } from 'react'
import { useKept } from '../lib/kept'
import { currentUser, supabase } from '../lib/supabase'
import { btn, card, textarea } from '../styles'
import { Screen, Switch, TopBack, TopTitle } from '../ui'
import { t } from '../lib/i18n'
import Nudges from './Nudges'

export default function Automations() {
  const [on, setOn] = useKept('Automations.Automations.on', true)
  const [text, setText] = useKept('Automations.Automations.text', t('Hi, welcome! Your first week is ready under Today. Tell me about any aches before you start.'))
  const [remOn, setRemOn] = useKept('Automations.Automations.remOn', true)
  const [days, setDays] = useKept('Automations.Automations.days', '5')
  const [msg, setMsg] = useKept('Automations.Automations.msg', t('Loading…'))

  useEffect(() => {
    const run = async () => {
      const u = { user: await currentUser() }
      const uid = u.user?.id
      if (!uid) return
      const { data } = await supabase.from('automation_settings').select('*').eq('coach_id', uid).single()
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      if (data) {
        setOn((data as any).welcome_on)
        setText((data as any).welcome_text)
        setRemOn((data as any).reminder_on)
        setDays(String((data as any).inactive_days))
        setMsg('')
      } else setMsg('')
    }
    run()
  }, [])

  const save = async () => {
    const u = { user: await currentUser() }
    const uid = u.user?.id
    if (!uid) return
    const { error } = await supabase.from('automation_settings').upsert({
      coach_id: uid,
      welcome_on: on,
      welcome_text: text,
      reminder_on: remOn,
      inactive_days: parseInt(days) || 5,
    })
    setMsg(error ? error.message : t('Saved.'))
  }

  const n = parseInt(days) || 5
  const step = (d: number) => setDays(String(Math.min(30, Math.max(1, n + d))))

  return (
    <Screen
      top={
        <>
          <TopBack to="/coach/inbox" />
          <TopTitle sub={t('Small helpers that run for you.')}>{t('Automations')}</TopTitle>
        </>
      }
    >
      <div className={`${card} flex flex-col gap-3`}>
        <div className="flex items-center justify-between gap-3">
          <p className="big text-[19px]">{t('Welcome message')}</p>
          <Switch on={on} onChange={setOn} label={t('Welcome message')} />
        </div>
        <p className="text-sm text-mut">{t('Sent to a client when they join with your invite link.')}</p>
        <label htmlFor="auto-welcome" className="sr-only">{t('Welcome message text')}</label>
        <textarea id="auto-welcome" className={textarea} rows={3} value={text} onChange={(e) => setText(e.target.value)} disabled={!on} />
      </div>
      <div className={`${card} flex flex-col gap-3`}>
        <div className="flex items-center justify-between gap-3">
          <p className="big text-[19px]">{t('Nudge if quiet')}</p>
          <Switch on={remOn} onChange={setRemOn} label={t('Nudge if quiet')} />
        </div>
        <p className="text-sm text-mut">{t('Shows "Check in" on a client who has not trained for:')}</p>
        <div className="flex items-center gap-2">
          <button type="button" aria-label={t('Fewer days')} onClick={() => step(-1)} disabled={!remOn} className="flex h-11 w-11 items-center justify-center rounded-[12px] bg-field text-lg font-extrabold disabled:opacity-40">−</button>
          <span className="min-w-[72px] text-center text-lg font-extrabold tabular-nums" aria-live="polite">{n} {n === 1 ? t('day') : t('days')}</span>
          <button type="button" aria-label={t('More days')} onClick={() => step(1)} disabled={!remOn} className="flex h-11 w-11 items-center justify-center rounded-[12px] bg-field text-lg font-extrabold disabled:opacity-40">+</button>
        </div>
      </div>
      <button type="button" onClick={save} className={btn}>{t('Save changes')}</button>
      {msg && <p className="text-center text-sm font-semibold text-mut">{msg}</p>}
      <Nudges />
    </Screen>
  )
}
