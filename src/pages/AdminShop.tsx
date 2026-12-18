import { useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { t } from '../lib/i18n'
import { supabase } from '../lib/supabase'
import { btn, btnSecondary, btnSmall, card, errorBox, hint, input, label, pillOff, pillOn, textarea } from '../styles'
import { Chip, Icon } from '../ui'
import { CATEGORIES, COVERS, type Cover, LEVELS, gel } from '../lib/shop'
import ShopCover from './ShopCover'
import AdminShopSales from './AdminShopSales'
import AdminProgramReviews from './AdminProgramReviews'

// Admin → Programs (118, reworked in 126; mock-up marketing/mockups/shop-full.png screens 6-8): PockFit's own
// programs for sale, made from scratch here. "Create the workouts" opens the same program builder coaches use
// (/admin/program/:id). The author is typed in: the name is shown to trainees, the email never is (check-ins go
// to the account with that email). Nobody can buy yet; the 'program_shop' switch stays Off.

type Status = 'draft' | 'live' | 'hidden'
type Shop = {
  id: string; program_id: string; author_name: string; author_email: string; has_account: boolean
  days: number; exercises: number; title: string; subtitle: string; cover_text: string; cover: Cover; cover_photo: string | null
  category: string; level: string; weeks: number; days_per_week: number; checkins: number; price_tetri: number
  who_for: string; risks: string; about: string; nutrition: string; status: Status; sold: number; mine: boolean
}

const STATUS: [Status, string][] = [['draft', 'Draft'], ['live', 'In the shop'], ['hidden', 'Hidden']]

const EMPTY = {
  id: '', program_id: '', author_name: '', author_email: '', photo: '' as string, title: '', subtitle: '', cover_text: '',
  cover: 'pri' as Cover, category: 'strength', level: 'beginner', weeks: '8', days: '3', checkins: '0', price: '0',
  who_for: '', risks: '', about: '', nutrition: '', status: 'draft' as Status,
}
type Form = typeof EMPTY

export default function AdminShop() {
  const nav = useNavigate()
  const [rows, setRows] = useState<Shop[] | null>(null)
  const [f, setF] = useState<Form>(EMPTY)
  const [open, setOpen] = useState(false)
  const [usePhoto, setUsePhoto] = useState(false)
  const [newTitle, setNewTitle] = useState<string | null>(null)
  const [err, setErr] = useState('')
  const [msg, setMsg] = useState('')
  const [busy, setBusy] = useState(false)
  const [uploading, setUploading] = useState(false)
  const [tick, setTick] = useState(0)
  const fileRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    supabase.rpc('admin_shop_programs').then(({ data, error }) => {
      if (error) return setErr(error.message)
      setRows((data as Shop[]) ?? [])
    })
  }, [tick])

  const edit = (s: Shop) => {
    setF({
      id: s.id, program_id: s.program_id, author_name: s.author_name, author_email: s.author_email, photo: s.cover_photo ?? '',
      title: s.title, subtitle: s.subtitle, cover_text: s.cover_text, cover: s.cover, category: s.category, level: s.level,
      weeks: String(s.weeks), days: String(s.days_per_week), checkins: String(s.checkins), price: String(s.price_tetri / 100),
      who_for: s.who_for, risks: s.risks, about: s.about, nutrition: s.nutrition, status: s.status,
    })
    setUsePhoto(!!s.cover_photo)
    setOpen(true)
    setMsg('')
    setErr('')
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }

  // a new program from scratch: an empty program owned by PockFit + a draft shop row, then its details form
  const create = async () => {
    const title = (newTitle ?? '').trim()
    if (title.length < 2) return setErr(t('Fill in the title.'))
    setBusy(true)
    setErr('')
    const { data, error } = await supabase.rpc('admin_new_shop_program', { p_title: title })
    setBusy(false)
    if (error) return setErr(t(error.message))
    const d = data as { id: string; program_id: string }
    setNewTitle(null)
    setF({ ...EMPTY, id: d.id, program_id: d.program_id, title })
    setUsePhoto(false)
    setOpen(true)
    setTick((x) => x + 1)
  }

  // photo cover: uploaded at once to the public 'shop-covers' bucket, saved with the details
  const upload = async (file: File) => {
    if (!file.type.startsWith('image/')) return setErr(t('Pick a picture (JPG or PNG).'))
    if (file.size > 5 * 1024 * 1024) return setErr(t('The picture is too big (max 5 MB).'))
    setUploading(true)
    setErr('')
    const ext = (file.name.split('.').pop() || 'jpg').toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 5) || 'jpg'
    const path = `${f.id}/${Date.now()}.${ext}`
    const { error } = await supabase.storage.from('shop-covers').upload(path, file, { contentType: file.type, upsert: false })
    setUploading(false)
    if (error) return setErr(error.message)
    setF((x) => ({ ...x, photo: path }))
  }

  const save = async (e?: React.FormEvent, then?: () => void) => {
    e?.preventDefault()
    setErr('')
    setMsg('')
    if (f.title.trim().length < 2) return setErr(t('Fill in the title.'))
    const n = (v: string) => parseInt(v, 10) || 0
    setBusy(true)
    const { error } = await supabase.rpc('admin_save_shop', {
      shop: f.id, p_author_name: f.author_name, p_author_email: f.author_email, p_cover_photo: usePhoto ? f.photo : '',
      p_title: f.title, p_subtitle: f.subtitle, p_cover_text: f.cover_text, p_cover: f.cover, p_category: f.category,
      p_level: f.level, p_weeks: n(f.weeks), p_days: n(f.days), p_checkins: n(f.checkins),
      p_price_tetri: Math.round((parseFloat(f.price.replace(',', '.')) || 0) * 100),
      p_who_for: f.who_for, p_risks: f.risks, p_about: f.about, p_nutrition: f.nutrition, p_status: f.status,
    })
    setBusy(false)
    if (error) return setErr(t(error.message))
    setTick((x) => x + 1)
    if (then) return then()
    setMsg(t('Saved.'))
    setF(EMPTY)
    setOpen(false)
  }

  const field = (key: keyof Form, l: string, extra: Partial<React.InputHTMLAttributes<HTMLInputElement>> = {}, help?: string) => (
    <div>
      <label htmlFor={`sh-${key}`} className={label}>{t(l)}</label>
      <input id={`sh-${key}`} className={input} value={f[key]} onChange={(e) => setF({ ...f, [key]: e.target.value })} {...extra} />
      {help && <p className={`${hint} mt-1`}>{t(help)}</p>}
    </div>
  )
  const area = (key: keyof Form, l: string, about: string) => (
    <div>
      <label htmlFor={`sh-${key}`} className={label}>{t(l)}</label>
      <textarea id={`sh-${key}`} className={textarea} value={f[key]} onChange={(e) => setF({ ...f, [key]: e.target.value })} />
      <p className={`${hint} mt-1`}>{t(about)}</p>
    </div>
  )
  const pills = (key: 'category' | 'level' | 'status', items: [string, string][]) => (
    <div className="flex flex-wrap gap-2">
      {items.map(([k, l]) => (
        <button key={k} type="button" aria-pressed={f[key] === k} onClick={() => setF({ ...f, [key]: k })} className={`${f[key] === k ? pillOn : pillOff} px-3`}>{t(l)}</button>
      ))}
    </div>
  )
  const cur = rows?.find((r) => r.id === f.id)

  return (
    <>
      {!open ? (
        <div className={`${card} flex flex-col gap-2`}>
          <p className="font-extrabold">{t('Programs for sale')}</p>
          <p className={hint}>{t('Made from scratch here and owned by PockFit. Only accounts with the shop switch on can see and buy them.')}</p>
          {newTitle === null ? (
            <button type="button" className={`${btn} gap-2`} onClick={() => { setNewTitle(''); setErr(''); setMsg('') }}>
              <Icon name="plus" className="h-5 w-5" strokeWidth={2.5} />{t('New program (from scratch)')}
            </button>
          ) : (
            <div className="flex flex-col gap-2">
              <label htmlFor="sh-new" className={label}>{t('Title')}</label>
              <input id="sh-new" className={input} maxLength={60} value={newTitle} autoFocus onChange={(e) => setNewTitle(e.target.value)} placeholder={t('e.g. Strength 12 weeks')} />
              <div className="grid grid-cols-2 gap-2">
                <button type="button" className={btnSecondary} onClick={() => setNewTitle(null)}>{t('Cancel')}</button>
                <button type="button" className={btn} disabled={busy} onClick={create}>{t('Create')}</button>
              </div>
            </div>
          )}
        </div>
      ) : (
        <form onSubmit={save} className={`${card} flex flex-col gap-3`}>
          <p className="font-extrabold">{t('Edit program')}</p>

          {/* cover: colour or photo */}
          <div>
            <p className={label}>{t('Cover')}</p>
            <div role="group" aria-label={t('Cover')} className="grid grid-cols-2 gap-1 rounded-[12px] bg-field p-1">
              {([[false, t('Colour')], [true, t('Photo')]] as [boolean, string][]).map(([v, l]) => (
                <button key={l} type="button" aria-pressed={usePhoto === v} onClick={() => setUsePhoto(v)}
                  className={`h-11 min-h-0 rounded-[10px] text-sm font-bold transition-colors duration-150 ${usePhoto === v ? 'bg-card text-ink shadow-sm' : 'text-mut'}`}>{l}</button>
              ))}
            </div>
          </div>
          <ShopCover cover={f.cover} text={f.cover_text || f.title} photo={usePhoto ? f.photo : null} className="h-28">
            {usePhoto && (
              <button type="button" disabled={uploading} onClick={() => fileRef.current?.click()}
                className="absolute bottom-2 right-2 flex h-11 items-center gap-1.5 rounded-[12px] bg-card px-3 text-sm font-bold text-ink disabled:opacity-60">
                <Icon name="camera" className="h-4 w-4" />{uploading ? t('Uploading…') : f.photo ? t('Change photo') : t('Upload photo')}
              </button>
            )}
          </ShopCover>
          <input ref={fileRef} type="file" accept="image/*" className="hidden" onChange={(e) => { const file = e.target.files?.[0]; if (file) upload(file); e.target.value = '' }} />
          {usePhoto
            ? <p className={hint}>{t('A wide photo works best. The text sits on a dark fade at the bottom.')}</p>
            : (
              <div className="flex flex-wrap gap-2">
                {(Object.keys(COVERS) as Cover[]).map((c) => (
                  <button key={c} type="button" aria-label={c} aria-pressed={f.cover === c} onClick={() => setF({ ...f, cover: c })}
                    className={`h-11 min-h-0 w-11 rounded-full ${COVERS[c]} ${f.cover === c ? 'ring-2 ring-ink ring-offset-2' : ''}`} />
                ))}
              </div>
            )}
          {field('cover_text', 'Big text on the cover', { maxLength: 14, placeholder: t('e.g. MASS 8') })}
          {field('title', 'Title', { maxLength: 60 })}
          {field('subtitle', 'Short line under the title', { maxLength: 120 })}

          {/* author: name shown, email hidden */}
          <div className="grid grid-cols-2 gap-2">
            {field('author_name', 'Author name', { maxLength: 60 }, 'Shown to trainees.')}
            <div>
              <label htmlFor="sh-author_email" className={label}>{t('Author email')}</label>
              <div className="relative">
                <Icon name="lock" className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-mut" />
                <input id="sh-author_email" type="email" className={`${input} pl-9`} value={f.author_email} maxLength={200} onChange={(e) => setF({ ...f, author_email: e.target.value })} />
              </div>
              <p className={`${hint} mt-1`}>{t('Hidden. Check-ins go to this account.')}</p>
            </div>
          </div>
          {cur && f.author_email && !cur.has_account && cur.author_email === f.author_email.trim().toLowerCase() && (
            <p className="rounded-[12px] bg-field px-3 py-2 text-xs text-mut">{t('No PockFit account with this email yet. Check-ins work once the author signs up with it.')}</p>
          )}

          <div><p className={label}>{t('Category')}</p>{pills('category', CATEGORIES)}</div>
          <div><p className={label}>{t('Level')}</p>{pills('level', LEVELS)}</div>
          <div className="grid grid-cols-2 gap-2">
            {field('weeks', 'Weeks', { inputMode: 'numeric' })}
            {field('days', 'Days a week', { inputMode: 'numeric' })}
          </div>
          {field('checkins', 'Check-ins with the author', { inputMode: 'numeric' }, 'How many times the trainee can write to the author during the program (0-10). 0 = none. Needs the author email.')}
          {field('price', 'Price, ₾ (0 = free)', { inputMode: 'decimal' }, 'Any amount.')}
          {area('about', 'What you get', 'Shown on the program page.')}
          {area('who_for', 'Who it is for', 'E.g. healthy adults who know the basic gym exercises.')}
          {area('risks', 'Risks and injuries', 'When not to do this program (back, knees, heart...).')}
          {area('nutrition', 'Nutrition guide', 'General: protein and fat in g per kg, how big a deficit or surplus.')}

          {/* the workouts: the same builder coaches use */}
          <button type="button" disabled={busy || !cur?.mine} onClick={() => save(undefined, () => nav(`/admin/program/${f.program_id}`))}
            className="flex min-h-12 items-center justify-between gap-2 rounded-[14px] bg-sec-soft px-4 py-2 text-left font-extrabold text-sec-ink disabled:opacity-50">
            <span>
              {t('Create the workouts (builder)')}
              {cur && <span className="block text-xs font-semibold">{t('{d} workout days · {e} exercises', { d: cur.days, e: cur.exercises })}</span>}
            </span>
            <Icon name="next" className="h-5 w-5 flex-none" />
          </button>
          {cur && !cur.mine && <p className={hint}>{t('This older program was built in the author coach account: edit its workouts there.')}</p>}

          <div><p className={label}>{t('Status')}</p>{pills('status', STATUS)}</div>

          {err && <p className={errorBox}>{err}</p>}
          <div className="flex gap-2">
            <button type="button" className={`${btnSecondary} flex-1`} onClick={() => { setOpen(false); setErr('') }}>{t('Cancel')}</button>
            <button type="submit" className={`${btn} flex-1`} disabled={busy || uploading}>{t('Save')}</button>
          </div>
        </form>
      )}

      {msg && <p className="rounded-[14px] bg-ok-soft px-4 py-3 text-sm font-semibold text-ok-ink">{msg}</p>}
      {!open && err && <p className={errorBox}>{err}</p>}

      {rows && rows.length === 0 && <p className={`${card} ${hint}`}>{t('No programs in the shop yet.')}</p>}
      {rows?.map((s) => (
        <div key={s.id} className={`${card} flex items-center gap-3`}>
          <ShopCover cover={s.cover} text="" photo={s.cover_photo} className="h-14 w-14 flex-none p-0" />
          <div className="min-w-0 flex-1">
            <p className="truncate font-extrabold">{s.title}</p>
            <p className={`${hint} truncate`}>
              {s.author_name || t('No author yet')} · {s.price_tetri ? gel(s.price_tetri) : t('Free')} · {t('{n} sold', { n: s.sold })}
            </p>
            <p className={`${hint} truncate`}>{t('{d} workout days · {e} exercises', { d: s.days, e: s.exercises })}</p>
          </div>
          <div className="flex flex-none flex-col items-end gap-1.5">
            <Chip tone={s.status === 'live' ? 'ok' : s.status === 'hidden' ? 'warn' : 'neutral'}>{t(STATUS.find(([k]) => k === s.status)?.[1] ?? '')}</Chip>
            <button type="button" className={`${btnSmall} h-11`} onClick={() => edit(s)}>{t('Edit')}</button>
          </div>
        </div>
      ))}
      <AdminShopSales />
      <AdminProgramReviews />
    </>
  )
}
