import { useRef, useState } from 'react'
import { t } from '../lib/i18n'
import { errorBox } from '../styles'
import { Icon } from '../ui'
import { MAX_VIDEO_MB, MAX_VIDEO_SECONDS } from '../lib/video'

// length in seconds, read on the phone before anything is uploaded (null if the phone can't tell)
function videoSeconds(f: File): Promise<number | null> {
  return new Promise((resolve) => {
    const url = URL.createObjectURL(f)
    const v = document.createElement('video')
    let settled = false
    const done = (n: number | null) => {
      if (settled) return
      settled = true
      URL.revokeObjectURL(url)
      resolve(n)
    }
    v.preload = 'metadata'
    v.muted = true
    v.onloadedmetadata = () => done(Number.isFinite(v.duration) ? v.duration : null)
    v.onerror = () => done(null)
    setTimeout(() => done(null), 5000)
    v.src = url
  })
}

// Pick an exercise video: mp4 or iPhone .mov, up to 20 MB and 20 seconds, checked right away.
// The chosen video can be removed again before saving. `file` / `onChange` hold the choice.
export default function VideoPicker({ id, file, onChange, hint }: { id: string; file: File | null; onChange: (f: File | null) => void; hint?: string }) {
  const ref = useRef<HTMLInputElement>(null)
  const [err, setErr] = useState('')
  const [checking, setChecking] = useState(false)

  const clear = () => {
    if (ref.current) ref.current.value = ''
    onChange(null)
  }

  const pick = async (f: File | undefined) => {
    setErr('')
    if (!f) return clear()
    if (!f.type.startsWith('video/') && !/\.(mp4|mov)$/i.test(f.name)) {
      clear()
      return setErr(t('Choose a video file (mp4 or iPhone .mov).'))
    }
    if (f.size > MAX_VIDEO_MB * 1024 * 1024) {
      clear()
      return setErr(t('This video is {mb} MB, the limit is {max} MB. Trim it shorter first: in Photos tap Edit and drag the ends.', { mb: Math.round(f.size / 1024 / 1024), max: MAX_VIDEO_MB }))
    }
    setChecking(true)
    const secs = await videoSeconds(f)
    setChecking(false)
    if (secs != null && secs > MAX_VIDEO_SECONDS + 0.5) {
      clear()
      return setErr(t('This video is {s} seconds, the limit is {max}. Trim it first: in Photos tap Edit and drag the ends, then choose it again.', { s: Math.round(secs), max: MAX_VIDEO_SECONDS }))
    }
    onChange(f)
  }

  return (
    <div className="flex flex-col gap-2">
      <input ref={ref} id={id} type="file" accept="video/mp4,video/quicktime,.mp4,.mov" className="sr-only" onChange={(e) => pick(e.target.files?.[0])} />
      {file ? (
        <div className="flex items-center gap-2 rounded-[14px] border border-line bg-card p-2 pl-3">
          <Icon name="play" className="h-4 w-4 flex-none text-mut" />
          <span className="min-w-0 flex-1 truncate text-sm font-bold">{file.name}</span>
          <button type="button" onClick={clear} className="h-10 flex-none rounded-[11px] px-3 text-sm font-extrabold text-danger">{t('Remove')}</button>
        </div>
      ) : (
        <label htmlFor={id} className="flex h-11 cursor-pointer items-center justify-center gap-2 rounded-[14px] border border-line bg-card px-4 font-bold">
          <Icon name="plus" className="h-4 w-4" strokeWidth={2.5} />{checking ? t('Checking the video…') : t('Choose video')}
        </label>
      )}
      <p className="text-xs text-mut">{hint ?? t('mp4 or iPhone video, up to {s} seconds and {mb} MB.', { s: MAX_VIDEO_SECONDS, mb: MAX_VIDEO_MB })}</p>
      {err && <p className={errorBox}>{err}</p>}
    </div>
  )
}
