import { LEGAL } from './lib/legal'
import { lang, t } from './lib/i18n'

// VISA and Mastercard marks (Flitt / TBC require them on the site before payments go live, 2026-11-19).
// The card brands' own colours, drawn small and simple; not part of the app's palette.
export function CardLogos({ className = '' }: { className?: string }) {
  return (
    <span className={`inline-flex items-center gap-1.5 ${className}`} aria-label={t('We accept Visa and Mastercard')} role="img">
      <svg width="46" height="30" viewBox="0 0 46 30" aria-hidden="true">
        <rect x="0.5" y="0.5" width="45" height="29" rx="5" fill="#FFFFFF" stroke="#E2E2E2" />
        <text x="23" y="20" textAnchor="middle" fontFamily="Arial, Helvetica, sans-serif" fontSize="13" fontWeight="900" fontStyle="italic" fill="#1A1F71" letterSpacing="0.5">VISA</text>
      </svg>
      <svg width="46" height="30" viewBox="0 0 46 30" aria-hidden="true">
        <rect x="0.5" y="0.5" width="45" height="29" rx="5" fill="#FFFFFF" stroke="#E2E2E2" />
        <circle cx="18.5" cy="15" r="8" fill="#EB001B" />
        <circle cx="27.5" cy="15" r="8" fill="#F79E1B" />
        <path d="M23 8.4a8 8 0 0 1 0 13.2a8 8 0 0 1 0-13.2z" fill="#FF5F00" />
      </svg>
    </span>
  )
}

// who sells: name, ID code, address, phone, email (Georgian consumer law + Flitt), for footers
export function BusinessDetails({ className = '' }: { className?: string }) {
  const ka = lang === 'ka'
  return (
    <span className={className}>
      {ka ? LEGAL.ownerKa : LEGAL.ownerEn} · <span className="whitespace-nowrap">{t('ID code')} {LEGAL.idCode}</span><br />
      {ka ? LEGAL.addressKa : LEGAL.addressEn}<br />
      <a href={`tel:${LEGAL.phone.replace(/\s/g, '')}`} className="underline">{LEGAL.phone}</a> · <a href={`mailto:${LEGAL.email}`} className="underline">{LEGAL.email}</a>
    </span>
  )
}
