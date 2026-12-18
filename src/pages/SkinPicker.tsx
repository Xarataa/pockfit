import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { supabase } from '../lib/supabase'
import { t } from '../lib/i18n'
import { SKINS, type SkinId, getSkin, setSkin, skinOfItem } from '../lib/skin'
import { errorBox, hint } from '../styles'

// Profile → Skin (70_plates.sql): Normal + the skins this person has (coaches: every skin, free;
// clients: the ones bought with Plates). Each choice shows a small sample of that look.

const SAMPLE: Record<SkinId, { bg: string; top: string; ink: string; acc: string; border: string; font: string }> = {
  normal: { bg: '#FFF6F1', top: '#1E1633', ink: '#FFFFFF', acc: '#FF5A3C', border: 'transparent', font: 'inherit' },
  sticker: { bg: '#F6F0E2', top: '#C9B8FF', ink: '#111111', acc: '#FF5A3C', border: '#111111', font: 'inherit' },
  retro: { bg: '#F4E8D3', top: '#F4E8D3', ink: '#3B2316', acc: '#D9622B', border: 'transparent', font: 'inherit' },
}

export default function SkinPicker({ isCoach, onChange }: { isCoach: boolean; onChange?: (id: SkinId) => void }) {
  const [owned, setOwned] = useState<SkinId[] | null>(null)
  const [current, setCurrent] = useState<SkinId>(getSkin())
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState('')

  useEffect(() => {
    supabase.rpc('shop_list').then(({ data }) => {
      const rows = (data as { key: string; kind: string; owned: boolean }[] | null) ?? []
      setOwned(rows.filter((r) => r.kind === 'skin' && r.owned).map((r) => skinOfItem(r.key)))
    })
  }, [])

  const pick = async (id: SkinId) => {
    if (id === current) return
    setBusy(true)
    setMsg('')
    const item = SKINS.find((s) => s.id === id)?.item ?? null
    const { error } = await supabase.rpc('set_my_skin', { item })
    setBusy(false)
    if (error) return setMsg(t(error.message))
    await setSkin(id)
    setCurrent(id)
    onChange?.(id)
  }

  if (!owned) return null
  const choices = SKINS.filter((s) => s.id === 'normal' || owned.includes(s.id))
  return (
    <div className="flex flex-col gap-2">
      <div className="grid grid-cols-3 gap-2" role="group" aria-label={t('Skin')}>
        {choices.map((s) => {
          const c = SAMPLE[s.id]
          const on = current === s.id
          return (
            <button key={s.id} type="button" aria-pressed={on} disabled={busy} onClick={() => pick(s.id)} className="flex flex-col items-center gap-1.5 text-xs font-bold">
              <span
                aria-hidden="true"
                className={`block h-16 w-full overflow-hidden rounded-[12px] ${on ? 'ring-2 ring-ink ring-offset-2 ring-offset-card' : 'border border-line'}`}
                style={{ background: c.bg }}
              >
                <span className="m-1 block h-6 rounded-[7px]" style={{ background: c.top, border: `2px solid ${c.border}`, boxShadow: c.border !== 'transparent' ? `2px 2px 0 ${c.border}` : undefined }}>
                  {s.id === 'retro' && <span className="block h-1.5" style={{ background: 'linear-gradient(#D9622B 0 2px, #E5A93A 2px 4px, #7A8B3A 4px 6px)' }} />}
                </span>
                <span className="mx-1 mt-1.5 block h-3 w-1/2 rounded-full" style={{ background: c.acc, border: `1.5px solid ${c.border}` }} />
              </span>
              <span className={on ? 'text-ink' : 'text-mut'}>{t(s.name)}</span>
            </button>
          )
        })}
      </div>
      {isCoach ? (
        <p className={hint}>{t('Every skin is free for coaches.')}</p>
      ) : (
        choices.length < SKINS.length && (
          <p className={hint}>
            {t('More skins in')} <Link to="/client/plates" className="font-bold text-pri-ink">{t('Plates and shop')}</Link>
          </p>
        )
      )}
      {msg && <p className={errorBox}>{msg}</p>}
    </div>
  )
}
