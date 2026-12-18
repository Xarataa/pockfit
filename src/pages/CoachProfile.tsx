import { useEffect, useState } from 'react'
import { useKept } from '../lib/kept'
import { Link, useSearchParams } from 'react-router-dom'
import { type CoachInfo, getMyCoach, useMyProfile } from '../lib/coach'
import { useFeature } from '../lib/features'
import { RateCoach, ReviewsBlock, StarRow } from './Reviews'
import { type Review, average } from '../lib/reviews'
import type { Listing, Result } from '../lib/market'
import { ListingInfo, ResultsStrip } from './MarketCards'
import { avatarUrl, currentUser, supabase } from '../lib/supabase'
import { btn, card, hint } from '../styles'
import { Avatar, Icon, Loading, Screen, TopBack } from '../ui'
import { t } from '../lib/i18n'

// What a client sees when tapping their coach's name.
// The coach opens the same screen as a preview from their Profile (preview = true).
export default function CoachProfile({ preview = false }: { preview?: boolean }) {
  const [coach, setCoach] = useKept<CoachInfo | null>(`CoachProfile.CoachProfile.coach.${preview}`, null)
  const [msg, setMsg] = useKept(`CoachProfile.CoachProfile.msg.${preview}`, t('Loading…'))
  const [params] = useSearchParams()

  useEffect(() => {
    const load = async () => {
      if (preview) {
        const u = { user: await currentUser() }
        const { data: p } = await supabase.from('profiles').select('*').eq('id', u.user?.id ?? '').maybeSingle()
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        const pr = p as any
        if (!pr) return setMsg(t('Could not load your profile.'))
        setCoach({ coach_name: pr.full_name ?? '', headline: pr.headline ?? '', bio: pr.bio ?? '', certificates: pr.certificates ?? [], avatar_path: pr.avatar_path ?? null })
        return setMsg('')
      }
      const c = await getMyCoach()
      if (!c) return setMsg(t('No coach yet. Open your invite link first.'))
      setCoach(c)
      setMsg('')
    }
    load()
  }, [preview])

  // reviews (69): the coach sees all of theirs, a client only from 3 reviews on
  const reviewsOn = useFeature('reviews')
  const me = useMyProfile()
  const [reviews, setReviews] = useState<Review[]>([])
  const [rTick, setRTick] = useState(0)
  useEffect(() => {
    if (!reviewsOn) return
    supabase.rpc(preview ? 'my_reviews' : 'my_coach_reviews').then(({ data }) => setReviews((data as Review[] | null) ?? []))
  }, [reviewsOn, preview, rTick])
  const reload = () => setRTick((n) => n + 1)

  // marketplace (Update 3 part 1): the coach's own listing and before & afters on the preview
  const marketOn = useFeature('marketplace')
  const [listing, setListing] = useState<Listing | null>(null)
  const [results, setResults] = useState<Result[]>([])
  useEffect(() => {
    if (!marketOn || !preview) return
    currentUser().then(async (u) => {
      const [{ data: l }, { data: r }] = await Promise.all([
        supabase.from('coach_listings').select('*').eq('coach_id', u?.id ?? '').maybeSingle(),
        supabase.from('coach_results').select('*').eq('coach_id', u?.id ?? '').order('created_at', { ascending: false }),
      ])
      setListing(l as Listing | null)
      setResults((r as Result[] | null) ?? [])
    })
  }, [marketOn, preview])

  const back = preview ? '/coach/settings' : params.get('from') === 'today' ? '/client' : '/client/chat'

  if (!coach) {
    return (
      <Screen top={<TopBack to={back} title={t('Your coach')} />}>
        <Loading text={msg} />
      </Screen>
    )
  }

  const name = coach.coach_name || t('Your coach')
  const empty = !coach.headline && !coach.bio && coach.certificates.length === 0

  return (
    <Screen
      top={
        <>
          <TopBack to={back} title={preview ? t('How clients see you') : undefined} />
          <div className="mt-3 flex flex-col items-center pb-2 text-center">
            <Avatar name={name} size={100} src={avatarUrl(coach.avatar_path)} />
            {!preview && <p className="mt-3 text-[13px] font-semibold text-hero-mut">{t('Your coach')}</p>}
            <h1 className={`big text-[28px] ${preview ? 'mt-4' : 'mt-1'}`}>{name}</h1>
            {coach.headline && <p className="mt-1.5 text-[15px] text-hero-mut">{coach.headline}</p>}
            {reviewsOn && reviews.length >= 3 && (
              <p className="mt-2.5 inline-flex items-center gap-1.5 rounded-full bg-white/10 px-3 py-1 text-sm font-bold">
                <StarRow n={1} size="h-4 w-4" /> {average(reviews).toFixed(1)}
                <span className="font-semibold text-hero-mut">· {t('{n} reviews', { n: reviews.length })}</span>
              </p>
            )}
          </div>
        </>
      }
    >

      {coach.bio && (
        <div className={card}>
          <p className="big mb-2 text-[19px]">{t('About')}</p>
          <p className="whitespace-pre-wrap break-words text-[15px] leading-relaxed">{coach.bio}</p>
        </div>
      )}

      {coach.certificates.length > 0 && (
        <div className={card}>
          <p className="big mb-2 text-[19px]">{t('Certificates')}</p>
          <ul className="flex flex-col gap-2">
            {coach.certificates.map((c) => (
              <li key={c} className="flex items-start gap-2.5">
                <span className="mt-0.5 flex h-6 w-6 flex-none items-center justify-center rounded-full bg-ok text-white">
                  <Icon name="check" className="h-3.5 w-3.5" strokeWidth={3} />
                </span>
                <span className="break-words text-[15px] font-semibold">{c}</span>
              </li>
            ))}
          </ul>
        </div>
      )}

      {marketOn && preview && listing && <ListingInfo l={listing} />}
      {marketOn && preview && <ResultsStrip results={results} coachFirst={name.split(' ')[0]} />}
      {reviewsOn && !preview && <RateCoach coachName={name} myName={me.name} onSaved={reload} />}
      {reviewsOn && (preview || reviews.length >= 3) && <ReviewsBlock rows={reviews} coachName={name} coach={preview} onReplied={reload} />}

      {empty && (
        <p className={`${card} text-center ${hint}`}>
          {preview ? t('Add a headline, bio and certificates on your Profile.') : t('{name} has not written a profile yet.', { name })}
        </p>
      )}

      {preview ? (
        <Link to="/coach/settings" className={btn}>{t('Edit profile')}</Link>
      ) : (
        <Link to="/client/chat" className={btn}>
          <Icon name="message" className="h-5 w-5" />
          {t('Message {name}', { name: name.split(' ')[0] })}
        </Link>
      )}
    </Screen>
  )
}
