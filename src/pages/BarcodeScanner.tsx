import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { t } from '../lib/i18n'
import { Icon } from '../ui'

// Full-screen camera that reads a product barcode by itself (Giorgi, 2026-11-22; mock-up
// https://claude.ai/artifact/WP9gimPdRT1Ak7Y27xQEPd). Same code on the website and in the App Store /
// Google Play app (the camera works inside the app's web view; iOS needs NSCameraUsageDescription,
// Android the CAMERA permission). The phone's own barcode reader is used where it exists (Android
// Chrome); iPhone has none, so the ZXing library is loaded only then, only when the camera opens.
// onType = "Can't scan it? Type the number" (also offered when the camera can't open).

type Detector = { detect: (src: HTMLVideoElement) => Promise<{ rawValue: string }[]> }
type DetectorClass = { new (o: { formats: string[] }): Detector; getSupportedFormats?: () => Promise<string[]> }
const FORMATS = ['ean_13', 'ean_8', 'upc_a', 'upc_e']

// shop products use 8-14 digits; anything else is a misread
const goodCode = (v: string) => /^\d{8,14}$/.test(v)

export default function BarcodeScanner({ onCode, onType, onClose }: { onCode: (code: string) => void; onType: () => void; onClose: () => void }) {
  const video = useRef<HTMLVideoElement>(null)
  const [state, setState] = useState<'opening' | 'on' | 'failed'>('opening')
  const [torch, setTorch] = useState<null | boolean>(null) // null = this camera has no torch
  const track = useRef<MediaStreamTrack | null>(null)
  // the callbacks may change while the camera runs; read the newest
  const cb = useRef({ onCode })
  useEffect(() => { cb.current = { onCode } })

  useEffect(() => {
    let stopped = false
    let stream: MediaStream | null = null
    let stopZxing: (() => void) | null = null
    let timer = 0
    const done = (code: string) => {
      if (stopped || !goodCode(code)) return
      stopped = true
      navigator.vibrate?.(60)
      cb.current.onCode(code)
    }
    const run = async () => {
      try {
        stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: 'environment' }, width: { ideal: 1280 }, height: { ideal: 720 } }, audio: false })
        if (stopped) return stream.getTracks().forEach((x) => x.stop())
        const v = video.current!
        v.srcObject = stream
        await v.play().catch(() => {})
        const tr = stream.getVideoTracks()[0]
        track.current = tr
        const caps = (tr.getCapabilities?.() ?? {}) as { torch?: boolean }
        if (caps.torch) setTorch(false)
        setState('on')

        const Native = (window as unknown as { BarcodeDetector?: DetectorClass }).BarcodeDetector
        const supported = Native ? await Native.getSupportedFormats?.().catch(() => [] as string[]) : []
        if (Native && supported && FORMATS.some((f) => supported.includes(f))) {
          const det = new Native({ formats: FORMATS.filter((f) => supported.includes(f)) })
          const tick = async () => {
            if (stopped) return
            try {
              if (v.readyState >= 2) {
                const found = await det.detect(v)
                const hit = found.find((x) => goodCode(x.rawValue))
                if (hit) return done(hit.rawValue)
              }
            } catch { /* a frame that can't be read: try the next one */ }
            timer = window.setTimeout(tick, 150)
          }
          tick()
        } else {
          const [{ BrowserMultiFormatReader }, { BarcodeFormat, DecodeHintType }] = await Promise.all([import('@zxing/browser'), import('@zxing/library')])
          if (stopped) return
          const hints = new Map()
          hints.set(DecodeHintType.POSSIBLE_FORMATS, [BarcodeFormat.EAN_13, BarcodeFormat.EAN_8, BarcodeFormat.UPC_A, BarcodeFormat.UPC_E])
          const reader = new BrowserMultiFormatReader(hints, { delayBetweenScanAttempts: 150 })
          const controls = await reader.decodeFromStream(stream, v, (res) => { if (res) done(res.getText()) })
          stopZxing = () => controls.stop()
          if (stopped) stopZxing()
        }
      } catch {
        if (!stopped) setState('failed')
      }
    }
    run()
    return () => {
      stopped = true
      clearTimeout(timer)
      stopZxing?.()
      stream?.getTracks().forEach((x) => x.stop())
    }
  }, [])

  // Escape closes only the camera, not the food sheet under it
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return
      e.stopImmediatePropagation()
      onClose()
    }
    window.addEventListener('keydown', key, true)
    return () => window.removeEventListener('keydown', key, true)
  }, [onClose])

  const flip = async () => {
    if (torch === null || !track.current) return
    try {
      await track.current.applyConstraints({ advanced: [{ torch: !torch } as MediaTrackConstraintSet] })
      setTorch(!torch)
    } catch { setTorch(null) }
  }

  const round = 'flex h-11 w-11 items-center justify-center rounded-full bg-white/15 text-white'
  return createPortal(
    <div role="dialog" aria-modal="true" aria-label={t('Scan a barcode')} className="fixed inset-0 z-50 bg-hero text-white">
      <video ref={video} playsInline muted className="absolute inset-0 h-full w-full object-cover" />
      <div className="absolute inset-x-0 top-0 flex items-center justify-between px-4 pb-3" style={{ paddingTop: 'calc(env(safe-area-inset-top, 0px) + 14px)' }}>
        <button type="button" onClick={onClose} aria-label={t('Close')} className={round}><Icon name="x" className="h-5 w-5" /></button>
        <span className="text-[15px] font-extrabold drop-shadow">{t('Scan a barcode')}</span>
        {torch !== null ? (
          <button type="button" onClick={flip} aria-label={t('Torch')} aria-pressed={torch} className={torch ? 'flex h-11 w-11 items-center justify-center rounded-full bg-white text-ink' : round}><Icon name="bolt" className="h-5 w-5" /></button>
        ) : <span className="w-11" />}
      </div>

      {state !== 'failed' && (
        <div className="pointer-events-none absolute left-1/2 top-[42%] h-[160px] w-[min(78vw,300px)] -translate-x-1/2 -translate-y-1/2">
          <div className="absolute inset-0 rounded-[20px] border-[3px] border-white/90 shadow-[0_0_0_100vmax_rgba(30,22,51,0.45)]" />
          <div className="scan-line absolute inset-x-4 h-[2px] rounded bg-pri" />
        </div>
      )}
      <p className="absolute inset-x-6 top-[calc(42%+100px)] text-center text-sm font-semibold text-white drop-shadow">
        {state === 'opening' ? t('Opening the camera…') : state === 'on' ? t('Put the barcode inside the frame') : ''}
      </p>

      {state === 'failed' && (
        <div className="absolute inset-x-6 top-1/3 rounded-[18px] bg-white/10 p-4 text-center text-sm">
          {t("The camera didn't open. Allow the camera for PockFit in your phone's settings, or type the number.")}
        </div>
      )}

      <div className="absolute inset-x-4" style={{ bottom: 'calc(env(safe-area-inset-bottom, 0px) + 20px)' }}>
        <button type="button" onClick={onType} className="min-h-12 w-full rounded-[16px] bg-white/15 px-4 py-3 text-[15px] font-bold leading-snug text-white">
          {t("Can't scan it? Type the number")}
        </button>
      </div>
    </div>,
    document.body,
  )
}
