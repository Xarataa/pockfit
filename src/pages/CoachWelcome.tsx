import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { currentUser, supabase } from '../lib/supabase'
import { t } from '../lib/i18n'
import { btn } from '../styles'
import { AuthScreen, Icon } from '../ui'

// Shown once, the first time a coach opens the app after the admin approved them (Giorgi, 2026-11-19):
// a welcome and the 3 first steps. App.tsx shows it when this phone last saw the coach waiting.
export default function CoachWelcome({ onDone }: { onDone: () => void }) {
  const nav = useNavigate()
  const [name, setName] = useState('')
  const [trial, setTrial] = useState(false)
  useEffect(() => {
    const run = async () => {
      const uid = (await currentUser())?.id
      const [{ data: p }, { data: billing }] = await Promise.all([
        supabase.from('profiles').select('full_name').eq('id', uid ?? '').maybeSingle(),
        supabase.rpc('is_feature_on', { feature_key: 'billing' }),
      ])
      setName(((p as { full_name: string | null } | null)?.full_name ?? '').trim().split(' ')[0])
      setTrial(billing === true)
    }
    run()
  }, [])

  const go = (to: string) => {
    onDone()
    nav(to)
  }
  const steps = [
    { icon: '👤', bg: 'bg-pri-soft', title: t('Fill in your profile'), sub: t('A photo and a few words about you'), to: '/coach/settings' },
    { icon: '📋', bg: 'bg-sec-soft', title: t('Build your first program'), sub: t('With the ready starter exercises'), to: '/coach/programs' },
    { icon: '👥', bg: 'bg-ok-soft', title: t('Invite a client'), sub: t('Send them the link'), to: '/coach' },
  ]

  return (
    <AuthScreen
      top={
        <div className="flex flex-col gap-3">
          <div aria-hidden="true" className="flex h-14 w-14 items-center justify-center rounded-[18px] bg-white/10 text-[28px]">✅</div>
          <h1 className="big text-[30px] leading-tight">{name ? t('Approved, {name}!', { name }) : t('Approved!')}</h1>
          <p className="text-[15px] text-hero-mut">{t('Your coach account is ready. 3 steps and your first client is with you.')}</p>
        </div>
      }
    >
      <div className="flex flex-1 flex-col gap-3">
        {steps.map((s) => (
          <button key={s.to} type="button" onClick={() => go(s.to)} className="sk-card flex items-center gap-3 rounded-[16px] bg-card p-4 text-left">
            <span aria-hidden="true" className={`flex h-10 w-10 flex-none items-center justify-center rounded-[12px] text-lg ${s.bg}`}>{s.icon}</span>
            <span className="min-w-0 flex-1"><b className="block">{s.title}</b><span className="text-sm text-mut">{s.sub}</span></span>
            <Icon name="next" className="h-4 w-4 flex-none text-mut" />
          </button>
        ))}
        {trial && <p className="rounded-[14px] bg-field p-3 text-sm">🎁 <b>{t('14 days free')}</b> {t('start today. No card needed.')}</p>}
        <button type="button" onClick={() => go('/coach')} className={`${btn} mt-auto`}>{t("Let's start")}</button>
      </div>
    </AuthScreen>
  )
}
