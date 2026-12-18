// Share to story (Giorgi 2026-11-29, mock-up marketing/mockups/share-cards-2.png): pick a card, a style and
// a colour; "Share to story" opens the phone's share menu (Instagram, Facebook, WhatsApp...), or save the picture.
import { useEffect, useMemo, useRef, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { type BragData, type CardKind, loadBrag } from '../lib/brag'
import { type Accent, type CardStyle, buildCard, canvasBlob, drawCard, stylesFor } from '../lib/bragDraw'
import { localDate } from '../lib/date'
import { t } from '../lib/i18n'
import { btn, card, errorBox, hint, pillOff, pillOn } from '../styles'
import { Loading, Screen, Switch, TopBack } from '../ui'

const KINDS: { kind: CardKind; label: string }[] = [
  { kind: 'record', label: 'Record' },
  { kind: 'workout', label: 'Workout' },
  { kind: 'food', label: 'Food' },
  { kind: 'workouts', label: 'Workouts' },
  { kind: 'progress', label: 'Progress' },
]
const STYLE_LABEL: Record<CardStyle, string> = { glow: 'Glow', sticker: 'Sticker', light: 'Light', ring: 'Ring' }
const ACCENTS: { a: Accent; cls: string; label: string }[] = [
  { a: 'pri', cls: 'bg-pri', label: 'Main colour' },
  { a: 'sec', cls: 'bg-sec', label: 'Purple' },
  { a: 'ok', cls: 'bg-ok', label: 'Green' },
]
const WEEKS = [4, 8, 12, 0]

export default function Share() {
  const [params] = useSearchParams()
  // only our own screens: a link like ?back=https://… must not send people elsewhere
  const BACKS = ['/client', '/client/progress', '/client/nutrition', '/client/home']
  const back = BACKS.find((b) => b === params.get('back')) ?? '/client/progress'
  const [data, setData] = useState<BragData | null>(null)
  const [failed, setFailed] = useState(false)
  const [kind, setKind] = useState<CardKind | null>(null)
  const [style, setStyle] = useState<CardStyle>('glow')
  const [accent, setAccent] = useState<Accent>('pri')
  const [showCoach, setShowCoach] = useState(true)
  const [weeks, setWeeks] = useState(8)
  const [url, setUrl] = useState('')
  const [msg, setMsg] = useState('')
  const [busy, setBusy] = useState(false)
  const canvas = useRef<HTMLCanvasElement | null>(null)

  useEffect(() => {
    loadBrag().then(setData).catch(() => setFailed(true))
  }, [])

  // the cards this trainee has something for
  const kinds = useMemo(() => (data ? KINDS.filter((k) => buildCard(data, k.kind, 0)) : []), [data])

  // first card: the one asked for; after a workout, today's record comes first
  useEffect(() => {
    if (!data || kind) return
    const want = params.get('card') as CardKind | null
    const has = (k: CardKind) => kinds.some((x) => x.kind === k)
    let first: CardKind | undefined
    if (want === 'workout' && data.record?.day === localDate() && has('record')) first = 'record'
    else if (want && has(want)) first = want
    else first = kinds[0]?.kind
    if (first) setKind(first)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [data, kinds])

  // draw the picture again whenever something changes
  useEffect(() => {
    if (!data || !kind) return
    const c = (canvas.current ??= document.createElement('canvas'))
    let live = true
    const st = stylesFor(kind).includes(style) ? style : 'glow'
    drawCard(c, data, { kind, style: st, accent, showCoach, weeks }).then((ok) => {
      if (live && ok) setUrl(c.toDataURL('image/png'))
    })
    return () => { live = false }
  }, [data, kind, style, accent, showCoach, weeks])

  const file = async () => {
    const b = canvas.current ? await canvasBlob(canvas.current) : null
    return b ? new File([b], `pockfit-${kind}.png`, { type: 'image/png' }) : null
  }

  const save = async () => {
    const f = await file()
    if (!f) return setMsg(t('Could not make the picture. Try again.'))
    const a = document.createElement('a')
    a.href = URL.createObjectURL(f)
    a.download = f.name
    document.body.appendChild(a)
    a.click()
    a.remove()
    setTimeout(() => URL.revokeObjectURL(a.href), 10000)
  }

  const share = async () => {
    setMsg('')
    setBusy(true)
    try {
      const f = await file()
      if (!f) return setMsg(t('Could not make the picture. Try again.'))
      if (navigator.canShare?.({ files: [f] })) {
        try {
          await navigator.share({ files: [f] })
        } catch (e) {
          if ((e as Error)?.name !== 'AbortError') setMsg(t('Could not open sharing. Save the picture and add it to your story.'))
        }
      } else {
        await save()
        setMsg(t('Picture saved. Open Instagram and add it to your story.'))
      }
    } finally {
      setBusy(false)
    }
  }

  const top = <TopBack to={back} title={t('Share to story')} />
  if (failed) return <Screen top={top}><p className={errorBox}>{t('Could not load. Check net and try again.')}</p></Screen>
  if (!data) return <Screen top={top}><Loading /></Screen>
  if (kinds.length === 0 || !kind) {
    return (
      <Screen top={top}>
        <p className={`${card} text-sm text-mut`}>{t('Nothing to share yet. Finish a workout, write your food or add a measurement, and your cards show up here.')}</p>
      </Screen>
    )
  }

  const styles = stylesFor(kind)
  const st = styles.includes(style) ? style : 'glow'
  return (
    <Screen top={top}>
      <div className="-mx-4 flex gap-1.5 overflow-x-auto px-4" role="group" aria-label={t('Card')}>
        {kinds.map((k) => (
          <button key={k.kind} type="button" aria-pressed={kind === k.kind} onClick={() => setKind(k.kind)} className={`${kind === k.kind ? pillOn : pillOff} flex-none`}>
            {t(k.label)}
          </button>
        ))}
      </div>

      <div className="flex justify-center">
        {url
          ? <img src={url} alt={t('Your card')} className="aspect-[9/16] w-[62%] max-w-[280px] rounded-[18px] shadow-lg" />
          : <div className="aspect-[9/16] w-[62%] max-w-[280px] rounded-[18px] bg-field" />}
      </div>

      <div className={`${card} flex flex-col gap-3`}>
        <div>
          <p className="mb-1.5 text-sm font-bold">{t('Style')}</p>
          <div className="flex flex-wrap gap-1.5">
            {styles.map((s) => (
              <button key={s} type="button" aria-pressed={st === s} onClick={() => setStyle(s)} className={st === s ? pillOn : pillOff}>{t(STYLE_LABEL[s])}</button>
            ))}
          </div>
        </div>
        {(st === 'glow' || st === 'ring') && (
          <div>
            <p className="mb-1.5 text-sm font-bold">{t('Colour')}</p>
            <div className="flex gap-3">
              {ACCENTS.map((c) => (
                <button key={c.a} type="button" aria-label={t(c.label)} aria-pressed={accent === c.a} onClick={() => setAccent(c.a)}
                  className="flex h-11 w-11 items-center justify-center">
                  <span className={`h-9 w-9 rounded-full ${c.cls} ${accent === c.a ? 'ring-2 ring-ink ring-offset-2 ring-offset-card' : ''}`} />
                </button>
              ))}
            </div>
          </div>
        )}
        {kind === 'workouts' && (
          <div>
            <p className="mb-1.5 text-sm font-bold">{t('Period')}</p>
            <div className="flex flex-wrap gap-1.5">
              {WEEKS.map((w) => (
                <button key={w} type="button" aria-pressed={weeks === w} onClick={() => setWeeks(w)} className={weeks === w ? pillOn : pillOff}>
                  {w === 0 ? t('All') : t('{n} weeks', { n: w })}
                </button>
              ))}
            </div>
          </div>
        )}
        {data.coach && (
          <div className="flex items-center justify-between gap-3 border-t border-line pt-2">
            <span className="text-sm font-semibold">{t("Coach's name on the card")}</span>
            <Switch on={showCoach} onChange={setShowCoach} label={t("Coach's name on the card")} />
          </div>
        )}
      </div>

      {msg && <p className={errorBox}>{msg}</p>}
      <button type="button" onClick={share} disabled={busy || !url} className={btn}>{t('Share to story')}</button>
      <button type="button" onClick={save} disabled={!url} className="h-11 text-sm font-bold text-mut">{t('Save picture')}</button>
      <p className={hint}>{t('Only what you see on the card is shared. Photos and food lists never go on it.')}</p>
    </Screen>
  )
}
