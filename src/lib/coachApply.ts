import { t } from './i18n'

// Questions a new coach answers (sign-up page, or the waiting screen), so the admin can decide
// whether to approve the account (41_approve_coaches.sql → coach_applications).
// since 2026-11-22 (Giorgi): no phone number, and the certificate is one optional field (has_certificate = it was typed)
export type CoachAnswers = { experience: string; certificate: string; social: string }
export const emptyAnswers: CoachAnswers = { experience: '', certificate: '', social: '' }
export const hasCertificate = (a: CoachAnswers) => a.certificate.trim().length >= 2

export const EXPERIENCE: [string, string][] = [['lt1', 'Less than 1 year'], ['1-3', '1–3 years'], ['3-5', '3–5 years'], ['5+', '5+ years']]
export const experienceLabel = (v: string | null | undefined) => {
  const l = EXPERIENCE.find(([k]) => k === v)?.[1]
  return l ? t(l) : '—'
}

// first missing answer, as a message; null when everything needed is there
export function answersError(a: CoachAnswers): string | null {
  if (!a.experience) return t('Choose how long you have been coaching.')
  // required since 2026-11-13 (Giorgi): the admin checks it before approving
  if (a.social.trim().length < 4) return t('Add your Instagram, Facebook or website link.')
  return null
}
