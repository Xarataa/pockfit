import { useState } from 'react'
import { applySkin, type SkinId } from '../lib/skin'
import { board, boardMut, btn, btnDark, btnSecondary, btnSmall, card, hint, input, label, list, pillOff, pillOn, row } from '../styles'
import { Bar, CheckCircle, Chip, Icon, Screen, Segmented, TopBack } from '../ui'

// Only on the developer's computer (import.meta.env.DEV, App.tsx): the shared parts of the app with
// example data, to check every skin without logging in. Never in the real app.
export default function DevSkins() {
  const [skin, setSkinState] = useState<SkinId>('normal')
  const [seg, setSeg] = useState<'a' | 'b'>('a')
  const pick = (id: SkinId) => {
    applySkin(id)
    setSkinState(id)
  }
  return (
    <div className="mx-auto flex min-h-dvh max-w-md flex-col bg-page">
      <div className="flex gap-1 bg-field p-2">
        {(['normal', 'sticker', 'retro'] as SkinId[]).map((s) => (
          <button key={s} type="button" onClick={() => pick(s)} className={`flex-1 rounded-[8px] text-xs font-bold ${skin === s ? 'bg-ink text-white' : ''}`}>{s}</button>
        ))}
      </div>
      <main className="flex flex-1 flex-col px-4 pb-6 pt-5">
        <Screen
          top={
            <>
              <TopBack to="/dev/skins" right={<button type="button" className="flex h-11 w-11 items-center justify-center rounded-[14px] bg-white/10"><Icon name="dots" /></button>} />
              <p className="mt-3 truncate text-sm font-medium text-hero-mut">Day 2 · Push · Strength 3-day</p>
              <div className="mt-1 flex items-end justify-between gap-3">
                <h1 className="big text-[32px]">Today's workout</h1>
                <div className="flex-none text-right">
                  <p className="big text-[40px] leading-none">6<span className="text-[22px] text-hero-mut">/17</span></p>
                  <p className="mt-1 text-xs text-hero-mut">sets</p>
                </div>
              </div>
              <div className="mt-3.5"><Bar pct={35} tone="pri" onDark /></div>
              <div className="mt-3 flex items-center justify-between rounded-[14px] bg-white/10 px-3 py-2 text-sm">
                <span>Session pack</span><b>7 left · 5 of 12</b>
              </div>
            </>
          }
        >
          <div className="rounded-[16px] bg-card">
            <div className="flex w-full items-center gap-3 p-3.5">
              <CheckCircle done />
              <span className="min-w-0 flex-1"><b className="block text-mut">Barbell bench press</b><span className="text-sm text-mut">3 × 10 · done</span></span>
            </div>
          </div>
          <div className="rounded-[16px] bg-card p-3.5">
            <div className="flex items-center gap-3">
              <CheckCircle done={false} part={0.4} />
              <b className="flex-1 text-lg">Incline dumbbell press</b>
              <Chip tone="sec">Taken?</Chip>
            </div>
            <div className="mt-3 flex items-center gap-2">
              <input className={input} defaultValue="22.5" aria-label="kg" />
              <input className={input} defaultValue="10" aria-label="reps" />
              <button type="button" className="flex h-[50px] w-[50px] flex-none items-center justify-center rounded-full bg-pri text-on-pri"><Icon name="check" strokeWidth={3} /></button>
            </div>
          </div>
          <div className={`${card} flex flex-col gap-2.5`}>
            <p className="big text-[19px]">Your streaks</p>
            {['🍽 Food · 5 days', '💪 Workouts · 2 in a row', '💧 Water · 6 days'].map((s, i) => (
              <div key={s} className={`flex items-center justify-between ${i ? 'border-t border-line pt-2.5' : ''}`}>
                <b>{s}</b>
                <span className={`rounded-full px-2.5 py-1 text-xs font-extrabold ${i === 1 ? 'bg-field text-mut' : 'bg-ok-soft text-ok-ink'}`}>{i === 1 ? 'from 4th' : '+1 tonight'}</span>
              </div>
            ))}
          </div>
          <div className={board}>
            <p className={`text-sm ${boardMut}`}>Eaten today</p>
            <p className="big text-[34px]">1,240 <span className={`text-lg ${boardMut}`}>/ 2,100 kcal</span></p>
            <div className="mt-2"><Bar pct={59} tone="ok" onDark /></div>
          </div>
          <div className={list}>
            <div className={row}><span className="flex-1">Email</span><span className="text-sm text-mut">luka@mail.com</span></div>
            <div className={row}><span className="flex-1">My workouts</span><Icon name="next" className="h-5 w-5 text-mut" /></div>
            <div className={row}><span className="flex-1">🏋️ Plates and shop</span><Icon name="next" className="h-5 w-5 text-mut" /></div>
          </div>
          <div className={`${card} flex flex-col gap-3`}>
            <label className={label} htmlFor="dev-note">Note to your coach</label>
            <textarea id="dev-note" className="min-h-24 w-full rounded-[12px] border-[1.5px] border-line bg-card px-3.5 py-3" defaultValue="Knee felt fine today." />
            <Segmented options={[{ value: 'a', label: 'This week' }, { value: 'b', label: 'Last week' }]} value={seg} onChange={setSeg} />
            <div className="flex flex-wrap gap-2"><span className={pillOn}>All</span><span className={pillOff}>Active</span><span className={pillOff}>Invited</span></div>
            <div className="flex flex-wrap gap-2"><Chip tone="ok">On track</Chip><Chip tone="pri">Check in</Chip><Chip tone="warn">Paused</Chip><Chip>Invited</Chip></div>
            <p className={hint}>Use this after a session in the gym. Logging the weights is optional.</p>
            <div className="flex gap-2"><button type="button" className={btnSmall}>+ Add</button><button type="button" className={btnDark}>Give +1</button></div>
          </div>
          <button type="button" className={btnSecondary}>Log sets (optional)</button>
          <button type="button" className={btn}>Finish workout</button>
          <p className="big text-[22px]">ქართული: დღევანდელი ვარჯიში</p>
          <p>ტექსტი: სერიას 3 დასვენების დღემდე ინარჩუნებს.</p>
        </Screen>
      </main>
      <nav className="sk-tabs sticky bottom-0 z-10 flex justify-around border-t border-line bg-page px-2 pb-2.5 pt-2">
        {['Today', 'Nutrition', 'Progress', 'Chat'].map((l, i) => (
          <span key={l} className={`flex min-w-[72px] flex-col items-center gap-1 text-[11px] ${i === 0 ? 'font-bold text-ink' : 'font-medium text-mut'}`}>
            <span className={`flex h-[30px] w-14 items-center justify-center rounded-full ${i === 0 ? 'sk-tab-on bg-pri-soft' : ''}`}><Icon name="clipboard" className="h-5 w-5" /></span>
            {l}
          </span>
        ))}
      </nav>
    </div>
  )
}
