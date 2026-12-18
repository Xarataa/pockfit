import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { currentUser, supabase } from '../lib/supabase'
import { t } from '../lib/i18n'
import { useFeature } from '../lib/features'
import { LANGUAGES, type Listing, MODES, type Mode, type Result, SPECIALTIES, resultUrl, shrinkPhoto } from '../lib/market'
import { btn, btnSecondary, btnSmall, card, errorBox, hint, input, label } from '../styles'
import { BottomSheet, Checkbox, Loading, Screen, Segmented, Switch, TopBack } from '../ui'

// Coach Profile → Marketplace (Update 3 part 1, 72_coach_listing.sql): "Show me in Find a coach", the
// listing details, and before & after results of any client (permission agreed in person; one tick).

type Pick = { blob: Blob; url: string }
type ClientRow = { id: string; display_name: string }
type Photo = { id: string; storage_path: string; taken_on: string; url?: string }

const EMPTY = { listed: false, city: '', mode: 'both' as Mode, specialties: [] as string[], languages: ['ka'] as string[], price: '', priceFrom: '', gender: '' as '' | 'woman' | 'man', phone: '', link: '' }

export default function MarketListing() {
  const on = useFeature('marketplace')
  const [uid, setUid] = useState('')
  const [f, setF] = useState(EMPTY)
  const [loaded, setLoaded] = useState(false)
  const [saving, setSaving] = useState(false)
  const [msg, setMsg] = useState('')
  const [saved, setSaved] = useState(false)
  const [results, setResults] = useState<Result[]>([])
  const [tick, setTick] = useState(0)

  useEffect(() => {
    const run = async () => {
      const u = await currentUser()
      if (!u) return
      setUid(u.id)
      const [{ data: l }, { data: r }] = await Promise.all([
        supabase.from('coach_listings').select('*').eq('coach_id', u.id).maybeSingle(),
        supabase.from('coach_results').select('*').eq('coach_id', u.id).order('created_at', { ascending: false }),
      ])
      const row = l as Listing | null
      if (row) setF({ listed: row.listed, city: row.city ?? '', mode: row.mode ?? 'both', specialties: row.specialties, languages: row.languages, price: row.price ?? '', priceFrom: row.price_from ? String(row.price_from) : '', gender: row.gender ?? '', phone: row.phone ?? '', link: row.link ?? '' })
      setResults((r as Result[] | null) ?? [])
      setLoaded(true)
    }
    run()
  }, [tick])

  const toggle = (key: 'specialties' | 'languages', v: string) =>
    setF((p) => ({ ...p, [key]: p[key].includes(v) ? p[key].filter((x) => x !== v) : p[key].length >= 8 ? p[key] : [...p[key], v] }))

  const save = async () => {
    setSaving(true)
    setMsg('')
    setSaved(false)
    const row = {
      coach_id: uid, listed: f.listed, city: f.city.trim() || null, mode: f.mode, specialties: f.specialties, languages: f.languages,
      price: f.price.trim() || null, phone: f.phone.trim() || null, link: f.link.trim() || null,
      price_from: Number(f.priceFrom) > 0 ? Math.min(10000, Math.round(Number(f.priceFrom))) : null, gender: f.gender || null,
    }
    const { error } = await supabase.from('coach_listings').upsert(row)
    setSaving(false)
    if (error) return setMsg(t(error.message))
    setSaved(true)
  }

  const top = (
    <>
      <TopBack to="/coach/settings" />
      <h1 className="big mt-2 text-[28px]">{t('Marketplace')}</h1>
      <p className="mt-1 text-sm text-hero-mut">{t('How new clients find you')}</p>
    </>
  )
  if (!loaded) return <Screen top={top}><Loading /></Screen>
  if (!on) return <Screen top={top}><p className={`${card} ${hint}`}>{t('The marketplace is not open yet.')}</p></Screen>

  return (
    <Screen top={top}>
      <div className={`${card} flex items-center gap-3`}>
        <div className="min-w-0 flex-1">
          <b className="block">{t('Show me in Find a coach')}</b>
          <span className={hint}>{t('Needs a profile photo and a bio. Clients without a coach can then find you and send you a message.')}</span>
        </div>
        <Switch on={f.listed} onChange={(v) => setF((p) => ({ ...p, listed: v }))} label={t('Show me in Find a coach')} />
      </div>

      <div className={`${card} flex flex-col gap-3.5`}>
        <div>
          <label htmlFor="ml-city" className={label}>{t('City')}</label>
          <input id="ml-city" className={input} maxLength={60} value={f.city} onChange={(e) => setF((p) => ({ ...p, city: e.target.value }))} placeholder={t('e.g. Tbilisi, Vake')} />
        </div>
        <div>
          <p className={label}>{t('How you train')}</p>
          <Segmented options={MODES.map((m) => ({ value: m.value, label: t(m.label) }))} value={f.mode} onChange={(v) => setF((p) => ({ ...p, mode: v }))} />
        </div>
        <div>
          <p className={label}>{t('Specialties')}</p>
          <div className="flex flex-wrap gap-2">
            {SPECIALTIES.map((s) => {
              const sel = f.specialties.includes(s.key)
              return <button key={s.key} type="button" aria-pressed={sel} onClick={() => toggle('specialties', s.key)} className={`min-h-0 rounded-full px-3 py-2 text-sm font-bold ${sel ? 'bg-pri-soft text-pri-ink' : 'bg-field text-mut'}`}>{t(s.label)}</button>
            })}
          </div>
        </div>
        <div>
          <p className={label}>{t('Languages')}</p>
          <div className="flex flex-wrap gap-2">
            {LANGUAGES.map((s) => {
              const sel = f.languages.includes(s.key)
              return <button key={s.key} type="button" aria-pressed={sel} onClick={() => toggle('languages', s.key)} className={`min-h-0 rounded-full px-3 py-2 text-sm font-bold ${sel ? 'bg-sec-soft text-sec-ink' : 'bg-field text-mut'}`}>{t(s.label)}</button>
            })}
          </div>
        </div>
        <div>
          <label htmlFor="ml-from" className={label}>{t('Price: from, GEL per month')}</label>
          <input id="ml-from" className={input} type="number" inputMode="numeric" min={1} max={10000} value={f.priceFrom} onChange={(e) => setF((p) => ({ ...p, priceFrom: e.target.value }))} placeholder="80" />
          <p className={`mt-1 ${hint}`}>{t('Clients filter and sort coaches by this number.')}</p>
        </div>
        <div>
          <label htmlFor="ml-price" className={label}>{t('Price note (optional)')}</label>
          <input id="ml-price" className={input} maxLength={80} value={f.price} onChange={(e) => setF((p) => ({ ...p, price: e.target.value }))} placeholder={t('e.g. or 15 GEL a session')} />
        </div>
        <div>
          <p className={label}>{t('I am')}</p>
          <Segmented
            options={[{ value: 'woman', label: t('Woman') }, { value: 'man', label: t('Man') }, { value: '', label: t('Not shown') }]}
            value={f.gender}
            onChange={(v) => setF((p) => ({ ...p, gender: v }))}
          />
          <p className={`mt-1 ${hint}`}>{t('Some clients look for a woman or a man coach. "Not shown" leaves you out of that filter.')}</p>
        </div>
        <div>
          <label htmlFor="ml-phone" className={label}>{t('Phone (optional)')}</label>
          <input id="ml-phone" className={input} type="tel" maxLength={30} value={f.phone} onChange={(e) => setF((p) => ({ ...p, phone: e.target.value }))} placeholder="+995 5XX XXX XXX" />
          <p className={`mt-1 ${hint}`}>{t('Shown to a client only after you accept their message.')}</p>
        </div>
        <div>
          <label htmlFor="ml-link" className={label}>{t('Instagram or other link (optional)')}</label>
          <input id="ml-link" className={input} maxLength={200} value={f.link} onChange={(e) => setF((p) => ({ ...p, link: e.target.value }))} placeholder="instagram.com/..." />
        </div>
        {msg && <p className={errorBox}>{msg}{/photo|bio/i.test(msg) && <> <Link to="/coach/settings" className="underline">{t('Open Profile')}</Link></>}</p>}
        {saved && <p className="rounded-[14px] bg-ok-soft px-4 py-3 text-sm font-semibold text-ok-ink">{t('Saved ✓')}</p>}
        <button type="button" className={btn} disabled={saving} onClick={save}>{saving ? t('Saving…') : t('Save')}</button>
      </div>

      <Results uid={uid} results={results} onChange={() => setTick((n) => n + 1)} />
    </Screen>
  )
}

function Results({ uid, results, onChange }: { uid: string; results: Result[]; onChange: () => void }) {
  const [adding, setAdding] = useState(false)
  return (
    <div className={`${card} flex flex-col gap-3`}>
      <div>
        <p className="big text-[19px]">{t('Before & after')}</p>
        <p className={hint}>{t('Results of any client, also from before PockFit. They show on your page in Find a coach.')}</p>
      </div>
      {results.map((r, i) => <ResultRow key={r.id} r={r} divider={i > 0} onChange={onChange} />)}
      {adding ? (
        <AddResult uid={uid} onDone={() => { setAdding(false); onChange() }} onCancel={() => setAdding(false)} />
      ) : results.length < 12 ? (
        <button type="button" className={btnSecondary} onClick={() => setAdding(true)}>+ {t('Add before & after')}</button>
      ) : (
        <p className={hint}>{t('You can show up to 12 before & afters. Remove one first.')}</p>
      )}
    </div>
  )
}

function Pair({ before, after, small = false }: { before: string; after: string; small?: boolean }) {
  return (
    <div className={`grid grid-cols-2 gap-1.5 ${small ? 'w-[84px] flex-none' : ''}`}>
      {[[before, 'Before'], [after, 'After']].map(([src, l]) => (
        <span key={l} className="relative block aspect-[3/4] overflow-hidden rounded-[10px] bg-field">
          <img src={src} alt={t(l)} className="h-full w-full object-cover" />
          {!small && <span className="absolute left-1.5 top-1.5 rounded-full bg-hero/75 px-2 py-0.5 text-[11px] font-extrabold text-white">{t(l)}</span>}
        </span>
      ))}
    </div>
  )
}

function ResultRow({ r, divider, onChange }: { r: Result; divider: boolean; onChange: () => void }) {
  const [edit, setEdit] = useState(false)
  const [caption, setCaption] = useState(r.caption)
  const [name, setName] = useState(r.client_name ?? '')
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState('')
  const [sure, setSure] = useState(false)
  const save = async () => {
    if (!caption.trim()) return setMsg(t('Write a short caption.'))
    setBusy(true)
    const { error } = await supabase.from('coach_results').update({ caption: caption.trim(), client_name: name.trim() || null }).eq('id', r.id)
    setBusy(false)
    if (error) return setMsg(t(error.message))
    setEdit(false)
    onChange()
  }
  const remove = async () => {
    setBusy(true)
    const { error } = await supabase.from('coach_results').delete().eq('id', r.id)
    if (!error) await supabase.storage.from('coach-results').remove([r.before_path, r.after_path])
    setBusy(false)
    if (error) return setMsg(t(error.message))
    onChange()
  }
  return (
    <div className={`flex flex-col gap-2 ${divider ? 'border-t border-line pt-3' : ''}`}>
      <div className="flex items-center gap-3">
        <Pair before={resultUrl(r.before_path)} after={resultUrl(r.after_path)} small />
        <div className="min-w-0 flex-1">
          <b className="block break-words">{r.caption}</b>
          <span className="text-sm text-mut">{r.client_name || t('Client')}</span>
          {r.hidden && <span className="block text-xs font-bold text-danger">{t('Hidden by PockFit')}</span>}
        </div>
        {!edit && <button type="button" className={btnSmall} onClick={() => setEdit(true)}>{t('Edit')}</button>}
      </div>
      {edit && (
        <div className="flex flex-col gap-2 rounded-[14px] bg-field p-3">
          <label htmlFor={`cap-${r.id}`} className={label}>{t('Caption')}</label>
          <input id={`cap-${r.id}`} className={input} maxLength={80} value={caption} onChange={(e) => setCaption(e.target.value)} />
          <label htmlFor={`nm-${r.id}`} className={label}>{t('Client name (optional)')}</label>
          <input id={`nm-${r.id}`} className={input} maxLength={40} value={name} onChange={(e) => setName(e.target.value)} placeholder={t('Empty shows "Client"')} />
          {msg && <p className={errorBox}>{msg}</p>}
          <div className="flex flex-wrap gap-2">
            <button type="button" className={`${btn} w-auto flex-1`} disabled={busy} onClick={save}>{t('Save')}</button>
            <button type="button" className={btnSmall} onClick={() => setEdit(false)}>{t('Cancel')}</button>
          </div>
          {sure ? (
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-sm font-bold">{t('Remove this before & after?')}</span>
              <button type="button" className={`${btnSmall} text-danger`} disabled={busy} onClick={remove}>{t('Yes, remove')}</button>
              <button type="button" className={btnSmall} onClick={() => setSure(false)}>{t('No')}</button>
            </div>
          ) : (
            <button type="button" className="h-10 self-start text-sm font-bold text-danger" onClick={() => setSure(true)}>{t('Remove')}</button>
          )}
        </div>
      )}
    </div>
  )
}

function AddResult({ uid, onDone, onCancel }: { uid: string; onDone: () => void; onCancel: () => void }) {
  const [before, setBefore] = useState<Pick | null>(null)
  const [after, setAfter] = useState<Pick | null>(null)
  const [caption, setCaption] = useState('')
  const [name, setName] = useState('')
  const [ok, setOk] = useState(false)
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState('')
  const [fromClient, setFromClient] = useState<'before' | 'after' | null>(null)

  const fromFile = async (which: 'before' | 'after', file: File | undefined) => {
    if (!file) return
    setMsg('')
    try {
      const blob = await shrinkPhoto(file)
      const p = { blob, url: URL.createObjectURL(blob) }
      if (which === 'before') setBefore(p)
      else setAfter(p)
    } catch {
      setMsg(t('Could not read this photo.'))
    }
  }

  const add = async () => {
    if (!before || !after) return setMsg(t('Add a before and an after photo.'))
    if (!caption.trim()) return setMsg(t('Write a short caption.'))
    if (!ok) return setMsg(t('Tick that you have the client\'s permission.'))
    setBusy(true)
    setMsg('')
    const id = crypto.randomUUID()
    const bp = `${uid}/${id}-before.jpg`
    const ap = `${uid}/${id}-after.jpg`
    const up = await Promise.all([
      supabase.storage.from('coach-results').upload(bp, before.blob, { contentType: 'image/jpeg' }),
      supabase.storage.from('coach-results').upload(ap, after.blob, { contentType: 'image/jpeg' }),
    ])
    const upErr = up.find((x) => x.error)?.error
    if (!upErr) {
      const { error } = await supabase.from('coach_results').insert({ coach_id: uid, before_path: bp, after_path: ap, caption: caption.trim(), client_name: name.trim() || null, permission: true })
      if (!error) {
        setBusy(false)
        return onDone()
      }
      setMsg(t(error.message))
    } else {
      setMsg(t('Could not upload the photos. Check your internet and try again.'))
    }
    await supabase.storage.from('coach-results').remove([bp, ap])
    setBusy(false)
  }

  const slot = (which: 'before' | 'after', p: Pick | null) => (
    <div className="flex flex-col gap-1.5">
      <label className="relative flex aspect-[3/4] cursor-pointer items-center justify-center overflow-hidden rounded-[12px] border-2 border-dashed border-line2 bg-card text-center text-sm font-bold text-mut">
        {p ? <img src={p.url} alt="" className="absolute inset-0 h-full w-full object-cover" /> : <span className="px-2">+ {which === 'before' ? t('Before photo') : t('After photo')}</span>}
        <input type="file" accept="image/*" className="sr-only" onChange={(e) => fromFile(which, e.target.files?.[0])} />
      </label>
      <button type="button" className="min-h-0 py-1 text-xs font-bold text-pri-ink" onClick={() => setFromClient(which)}>{t('From a client\'s photos')}</button>
    </div>
  )

  return (
    <div className="flex flex-col gap-3 rounded-[14px] bg-field p-3">
      <b>{t('Add before & after')}</b>
      <div className="grid grid-cols-2 gap-2">{slot('before', before)}{slot('after', after)}</div>
      <div>
        <label htmlFor="ar-cap" className={label}>{t('Caption')}</label>
        <input id="ar-cap" className={input} maxLength={80} value={caption} onChange={(e) => setCaption(e.target.value)} placeholder={t('e.g. −8 kg in 12 weeks')} />
      </div>
      <div>
        <label htmlFor="ar-name" className={label}>{t('Client name (optional)')}</label>
        <input id="ar-name" className={input} maxLength={40} value={name} onChange={(e) => setName(e.target.value)} placeholder={t('Empty shows "Client"')} />
      </div>
      <Checkbox checked={ok} onChange={setOk}>{t('I have this client\'s permission to show these photos.')}</Checkbox>
      {msg && <p className={errorBox}>{msg}</p>}
      <div className="flex gap-2">
        <button type="button" className={`${btn} flex-1`} disabled={busy} onClick={add}>{busy ? t('Uploading…') : t('Add')}</button>
        <button type="button" className={btnSmall} onClick={onCancel}>{t('Cancel')}</button>
      </div>
      {fromClient && (
        <ClientPhotoPicker
          onClose={() => setFromClient(null)}
          onPick={(p) => {
            if (fromClient === 'before') setBefore(p)
            else setAfter(p)
            setFromClient(null)
          }}
        />
      )}
    </div>
  )
}

// a client's progress photos (the coach can see them), copied into the coach's results when picked
function ClientPhotoPicker({ onClose, onPick }: { onClose: () => void; onPick: (p: Pick) => void }) {
  const [clients, setClients] = useState<ClientRow[] | null>(null)
  const [client, setClient] = useState<ClientRow | null>(null)
  const [photos, setPhotos] = useState<Photo[] | null>(null)
  const [msg, setMsg] = useState('')

  useEffect(() => {
    currentUser().then(async (u) => {
      const { data } = await supabase.from('clients').select('id, display_name').eq('coach_id', u?.id ?? '').in('status', ['active', 'paused', 'ended']).order('display_name')
      setClients((data as ClientRow[] | null) ?? [])
    })
  }, [])

  const open = async (c: ClientRow) => {
    setClient(c)
    setPhotos(null)
    const { data } = await supabase.from('progress_photos').select('id, storage_path, taken_on').eq('client_row_id', c.id).order('taken_on')
    const list = (data as Photo[] | null) ?? []
    if (list.length) {
      const { data: signed } = await supabase.storage.from('progress-photos').createSignedUrls(list.map((p) => p.storage_path), 600)
      list.forEach((p, i) => (p.url = signed?.[i]?.signedUrl ?? undefined))
    }
    setPhotos(list)
  }

  const pick = async (p: Photo) => {
    if (!p.url) return
    setMsg('')
    try {
      const blob = await shrinkPhoto(await (await fetch(p.url)).blob())
      onPick({ blob, url: URL.createObjectURL(blob) })
    } catch {
      setMsg(t('Could not read this photo.'))
    }
  }

  return (
    <BottomSheet title={client ? client.display_name : t('Pick a client')} sub={client ? t('Tap a photo') : undefined} onClose={onClose}>
      {!client ? (
        clients === null ? <Loading /> : clients.length === 0 ? <p className={hint}>{t('No clients yet.')}</p> : (
          <div className="flex flex-col">
            {clients.map((c) => (
              <button key={c.id} type="button" onClick={() => open(c)} className="border-b border-line py-3 text-left font-bold last:border-b-0">{c.display_name}</button>
            ))}
          </div>
        )
      ) : photos === null ? <Loading /> : photos.length === 0 ? (
        <p className={hint}>{t('This client has no progress photos.')}</p>
      ) : (
        <div className="grid grid-cols-3 gap-2">
          {photos.map((p) => (
            <button key={p.id} type="button" onClick={() => pick(p)} className="flex flex-col gap-1 text-xs text-mut">
              <span className="block aspect-[3/4] w-full overflow-hidden rounded-[10px] bg-field">{p.url && <img src={p.url} alt="" className="h-full w-full object-cover" />}</span>
              {p.taken_on}
            </button>
          ))}
        </div>
      )}
      {client && <button type="button" className={`${btnSmall} mt-3`} onClick={() => setClient(null)}>{t('Other client')}</button>}
      {msg && <p className={`mt-2 ${errorBox}`}>{msg}</p>}
    </BottomSheet>
  )
}
