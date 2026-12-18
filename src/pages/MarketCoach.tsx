import { useEffect, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { supabase, avatarUrl } from '../lib/supabase'
import { t } from '../lib/i18n'
import type { Listing, Result } from '../lib/market'
import type { Review } from '../lib/reviews'
import { average } from '../lib/reviews'
import { btn, card, errorBox, hint, label, textarea } from '../styles'
import { type MarketChat, myMarketChats, notifyMarket } from '../lib/marketChat'
import { Avatar, Icon, Loading, Screen, TopBack } from '../ui'
import { ListingInfo, ResultsStrip } from './MarketCards'
import { ReviewsBlock, StarRow } from './Reviews'

// A coach's page from Find a coach (Update 3 part 2, market_coach in 73_find_a_coach.sql): profile,
// listing, before & afters and reviews. The message request comes in part 3.

type Page = {
  coach: Listing & { full_name: string; headline: string; bio: string; certificates: string[]; avatar_path: string | null }
  results: Result[]
  reviews: Review[]
}

const linkHref = (v: string) => (/^https?:\/\//i.test(v) ? v : `https://${v}`)

export default function MarketCoach() {
  const { id } = useParams()
  const [page, setPage] = useState<Page | null | undefined>(undefined)

  useEffect(() => {
    supabase.rpc('market_coach', { coach: id }).then(({ data }) => setPage((data as Page | null) ?? null))
  }, [id])

  if (page === undefined) return <Screen top={<TopBack to="/client/find" />}><Loading /></Screen>
  if (page === null) return <Screen top={<TopBack to="/client/find" />}><p className={`${card} ${hint}`}>{t('This coach is not in Find a coach right now.')}</p></Screen>

  const c = page.coach
  const name = c.full_name || t('Coach')
  const first = name.split(' ')[0]
  return (
    <Screen
      top={
        <>
          <TopBack to="/client/find" />
          <div className="mt-3 flex flex-col items-center pb-2 text-center">
            <Avatar name={name} size={100} src={avatarUrl(c.avatar_path)} />
            <h1 className="big mt-4 text-[28px]">{name}</h1>
            {c.headline && <p className="mt-1.5 text-[15px] text-hero-mut">{c.headline}</p>}
            {page.reviews.length >= 3 && (
              <p className="mt-2.5 inline-flex items-center gap-1.5 rounded-full bg-white/10 px-3 py-1 text-sm font-bold">
                <StarRow n={1} /> {average(page.reviews).toFixed(1)}
                <span className="font-semibold text-hero-mut">· {t('{n} reviews', { n: page.reviews.length })}</span>
              </p>
            )}
          </div>
        </>
      }
    >
      <ListingInfo l={c} />
      <ResultsStrip results={page.results} coachFirst={first} />
      {c.bio && (
        <div className={card}>
          <p className="big mb-2 text-[19px]">{t('About')}</p>
          <p className="whitespace-pre-wrap break-words text-[15px] leading-relaxed">{c.bio}</p>
        </div>
      )}
      {c.certificates?.length > 0 && (
        <div className={card}>
          <p className="big mb-2 text-[19px]">{t('Certificates')}</p>
          <ul className="flex flex-col gap-2">
            {c.certificates.map((x) => (
              <li key={x} className="flex items-start gap-2.5">
                <span className="mt-0.5 flex h-6 w-6 flex-none items-center justify-center rounded-full bg-ok text-white"><Icon name="check" className="h-3.5 w-3.5" strokeWidth={3} /></span>
                <span className="break-words text-[15px] font-semibold">{x}</span>
              </li>
            ))}
          </ul>
        </div>
      )}
      {page.reviews.length >= 3 && <ReviewsBlock rows={page.reviews} coachName={name} max={5} />}
      {c.link && (
        <a href={linkHref(c.link)} target="_blank" rel="noopener noreferrer" className={`${card} flex items-center gap-3 font-bold`}>
          <Icon name="link" className="h-5 w-5 text-sec" />
          <span className="min-w-0 flex-1 truncate">{c.link}</span>
          <Icon name="next" className="h-5 w-5 text-mut" />
        </a>
      )}
      <RequestBox coachId={c.coach_id} first={first} />
    </Screen>
  )
}

// the message request (part 3): one open chat per coach, 3 new requests a day
function RequestBox({ coachId, first }: { coachId: string; first: string }) {
  const nav = useNavigate()
  const [chat, setChat] = useState<MarketChat | null | undefined>(undefined)
  const [open, setOpen] = useState(false)
  const [note, setNote] = useState('')
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState('')

  useEffect(() => {
    myMarketChats().then((all) => setChat(all.find((c) => c.other_id === coachId && (c.status === 'pending' || c.status === 'accepted')) ?? null))
  }, [coachId])

  if (chat === undefined) return null
  if (chat) return <Link to={`/client/market/${chat.id}`} className={btn}>{chat.status === 'pending' ? t('Request sent · open chat') : t('Open chat with {name}', { name: first })}</Link>
  if (!open) return <button type="button" className={btn} onClick={() => setOpen(true)}>{t('Message {name}', { name: first })}</button>

  const send = async () => {
    setBusy(true)
    setMsg('')
    const { data, error } = await supabase.rpc('send_market_request', { coach: coachId, note })
    if (error) {
      setBusy(false)
      return setMsg(t(error.message))
    }
    notifyMarket(data as string)
    const all = await myMarketChats()
    const made = all.find((c) => c.other_id === coachId && c.status === 'pending')
    setBusy(false)
    if (made) nav(`/client/market/${made.id}`)
  }

  return (
    <div className={`${card} flex flex-col gap-2.5`}>
      <label htmlFor="mr-note" className={label}>{t('Message request')}</label>
      <textarea id="mr-note" className={textarea} maxLength={500} value={note} onChange={(e) => setNote(e.target.value)} placeholder={t('Your goal, how often you can train, online or in person…')} />
      <p className={hint}>{t('You can send 3 new requests a day. Your phone and email stay hidden.')}</p>
      {msg && <p className={errorBox}>{msg}</p>}
      <button type="button" className={btn} disabled={busy || !note.trim()} onClick={send}>{busy ? t('Sending…') : t('Send request')}</button>
    </div>
  )
}
