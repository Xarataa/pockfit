import { t } from './i18n'

// The password rule, the same as Supabase → Authentication → Passwords (Giorgi, 2026-11-19):
// at least 8 characters, with letters (a-z or A-Z) and at least one number. null = OK.
export function passwordProblem(p: string): string | null {
  if (p.length < 8 || !/[A-Za-z]/.test(p) || !/[0-9]/.test(p)) return t('The password needs at least 8 characters, with English letters and at least one number (like pockfit25).')
  return null
}

// Supabase's own "weak password" answer, in our words (e.g. a password found in leaks, once Pro is on)
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function isWeakPasswordError(err: any): boolean {
  return err?.code === 'weak_password' || /password/i.test(String(err?.message ?? '')) && /weak|should|contain|characters/i.test(String(err?.message ?? ''))
}
export const weakPasswordText = () => t('This password is too easy to guess. Choose another one: at least 8 characters, with letters and a number.')
