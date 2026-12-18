import { useEffect, useState } from 'react'
import { t } from '../lib/i18n'
import { supabase } from '../lib/supabase'
import { btn, btnSecondary, card, errorBox, hint, input } from '../styles'
import { BottomSheet, Chip } from '../ui'
import { fmtDate } from '../lib/date'

// Admin → Waitlist (90_waitlist.sql): everyone who joined on the landing page, newest first. Tap the phone
// to call, the link to open it. "Signed up" = a coach account with that email exists already.

type Row = { id: number; full_name: string; email: string; phone: string; clients: string; link: string | null; lang: string; created_at: string; signed_up: boolean; invited_at: string | null }

const day = (iso: string) => fmtDate(new Date(iso), { day: 'numeric', month: 'short', year: 'numeric' })
const href = (l: string) => (/^https?:\/\//i.test(l) ? l : `https://${l}`)

export default function AdminWaitlist() {
  const [rows, setRows] = useState<Row[] | null>(null)
  const [err, setErr] = useState('')
  const [q, setQ] = useState('')
  const [copied, setCopied] = useState(false)
  const [tick, setTick] = useState(0)
  // invites (107_waitlist_invites.sql, api/invite.js): personal email + link, approved at once, 20% for life
  const [busy, setBusy] = useState(false)
  const [note, setNote] = useState('')
  const [preview, setPreview] = useState<string | null>(null)
  const callInvite = async (step: 'send' | 'preview', ids?: number[]) => {
    const { data } = await supabase.auth.getSession()
    const r = await fetch(`/api/invite?do=${step}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${data.session?.access_token ?? ''}` },
      body: JSON.stringify({ ids }),
    })
    return { ok: r.ok, j: (await r.json().catch(() => ({}))) as { error?: string; invited?: number; sent?: number; html?: string } }
  }
  const send = async (ids?: number[], who?: string) => {
    const n = ids ? 1 : notInvited
    if (!window.confirm(who ? t('Send the invite to {name}?', { name: who }) : t('Send {n} invites now?', { n }))) return
    setBusy(true)
    setNote('')
    setErr('')
    const { ok, j } = await callInvite('send', ids)
    setBusy(false)
    if (!ok) return setErr(t(j.error ?? 'Could not send.'))
    setNote(t('Sent {sent} of {n}.', { sent: j.sent ?? 0, n: j.invited ?? 0 }))
    setTick((x) => x + 1)
  }
  const showPreview = async () => {
    const { ok, j } = await callInvite('preview')
    if (!ok || !j.html) return setErr(t(j.error ?? 'Could not load the email.'))
    setPreview(j.html)
  }

  useEffect(() => {
    supabase.rpc('admin_waitlist').then(({ data, error }) => {
      if (error) return setErr(error.message)
      setErr('')
      setRows((data as Row[]) ?? [])
    })
  }, [tick])

  const all = rows ?? []
  const notInvited = all.filter((r) => !r.signed_up && !r.invited_at).length
  const s = q.trim().toLowerCase()
  const shown = all.filter((r) => !s || r.full_name.toLowerCase().includes(s) || r.email.includes(s) || r.phone.replace(/\s/g, '').includes(s.replace(/\s/g, '')))

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(shown.map((r) => r.email).join(', '))
      setCopied(true)
      setTimeout(() => setCopied(false), 2000)
    } catch {
      setErr(t('Could not copy.'))
    }
  }
  const remove = async (r: Row) => {
    if (!window.confirm(t('Remove {name} from the waitlist?', { name: r.full_name }))) return
    const { error } = await supabase.rpc('admin_delete_waitlist', { row_id: r.id })
    if (error) return setErr(error.message)
    setTick((n) => n + 1)
  }
  const tile = (n: number, l: string) => (
    <div className="rounded-[14px] bg-field p-3">
      <p className="text-[22px] font-extrabold leading-none tabular-nums">{n}</p>
      <p className="mt-1 text-[12px] font-semibold text-mut">{l}</p>
    </div>
  )

  return (
    <div className={`${card} flex flex-col gap-3`}>
      <div>
        <p className="font-extrabold">{t('Waitlist')}</p>
        <p className={hint}>{t('People who joined on the landing page. Newest first.')}</p>
      </div>
      {err && <p className={errorBox}>{err}</p>}
      <div className="grid grid-cols-3 gap-2">
        {tile(all.length, t('joined'))}
        {tile(all.filter((r) => r.invited_at).length, t('invited'))}
        {tile(all.filter((r) => r.signed_up).length, t('signed up'))}
      </div>
      <div className="flex flex-col gap-2 rounded-[14px] bg-sec-soft p-3">
        <p className="font-extrabold text-sec-ink">{t('Send invites')}</p>
        <p className="text-[13px]">{notInvited > 0
          ? t('{n} people have no invite yet. Each gets their own email and link: instant approval, 20% off for life + {days} days free.', { n: notInvited, days: 14 })
          : t('Everyone has an invite already.')}</p>
        {notInvited > 0 && <button type="button" disabled={busy} onClick={() => send()} className={btn}>{busy ? t('Sending…') : t('Send {n} invites', { n: notInvited })}</button>}
        <button type="button" onClick={showPreview} className="h-9 text-[13px] font-bold text-sec-ink underline">{t('See the email')}</button>
        {note && <p role="status" className="text-sm font-semibold text-ok-ink">{note}</p>}
      </div>
      <input aria-label={t('Search by name, email or phone')} className={input} value={q} onChange={(e) => setQ(e.target.value)} placeholder={t('Search by name, email or phone')} />
      {!rows && !err && <p className="text-sm text-mut">{t('Loading…')}</p>}
      {rows && shown.length === 0 && <p className="text-sm text-mut">{t('Nobody here yet.')}</p>}
      {shown.map((r) => (
        <div key={r.id} className="flex flex-col gap-1 border-t border-line pt-3">
          <div className="flex items-start justify-between gap-2">
            <span className="min-w-0">
              <b className="block truncate">{r.full_name}</b>
              <a href={`mailto:${r.email}`} className="block truncate text-[13px] text-mut underline">{r.email}</a>
            </span>
            {r.signed_up ? <Chip tone="ok">{t('Signed up')}</Chip> : r.invited_at ? <Chip tone="sec">{t('Invited {date}', { date: day(r.invited_at) })}</Chip> : <Chip>{t('Waiting')}</Chip>}
          </div>
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[13px] tabular-nums">
            <a href={`tel:${r.phone.replace(/\s/g, '')}`} className="font-bold text-pri-ink underline">{r.phone}</a>
            <span>{t('{n} clients', { n: r.clients.replace('-', '–') })}</span>
            <span className="text-mut">{day(r.created_at)}</span>
          </div>
          {r.link && <a href={href(r.link)} target="_blank" rel="noopener noreferrer" className="truncate text-[13px] font-bold text-pri-ink underline">{r.link}</a>}
          <div className="flex flex-wrap gap-x-4">
            {!r.signed_up && (
              <button type="button" disabled={busy} onClick={() => send([r.id], r.full_name)} className="h-9 text-[13px] font-bold text-pri-ink">
                {r.invited_at ? t('Send again') : t('Send the invite only to them')}
              </button>
            )}
            <button type="button" onClick={() => remove(r)} className="h-9 text-[13px] font-bold text-mut">{t('Remove')}</button>
          </div>
        </div>
      ))}
      {shown.length > 0 && <button type="button" onClick={copy} className={btnSecondary}>{copied ? t('Copied') : t('Copy all emails')}</button>}
      {preview && (
        <BottomSheet title={t('The invite email (example)')} onClose={() => setPreview(null)}>
          <iframe title={t('The invite email (example)')} srcDoc={preview} sandbox="" className="h-[70dvh] w-full rounded-[12px] border border-line bg-page" />
        </BottomSheet>
      )}
    </div>
  )
}
