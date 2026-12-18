import { input, label, pillOff, pillOn } from '../styles'
import { t } from '../lib/i18n'
import { type CoachAnswers, EXPERIENCE } from '../lib/coachApply'

// The questions form for a new coach (sign-up page and waiting screen); answers and checks are in lib/coachApply.ts.
// Shorter since 2026-11-22 (Giorgi): the link, the experience and an optional certificate. No phone number.
export default function CoachQuestions({ value, onChange }: { value: CoachAnswers; onChange: (a: CoachAnswers) => void }) {
  const set = (p: Partial<CoachAnswers>) => onChange({ ...value, ...p })
  return (
    <div className="flex flex-col gap-4">
      <div>
        <label htmlFor="cq-social" className={label}>{t('Instagram, Facebook or website')}</label>
        <input id="cq-social" className={input} maxLength={300} inputMode="url" autoCapitalize="none" value={value.social} onChange={(e) => set({ social: e.target.value })} placeholder={t('e.g. instagram.com/yourname')} />
      </div>
      <div>
        <p className={label}>{t('How long have you been coaching?')}</p>
        <div className="flex flex-wrap gap-2">
          {EXPERIENCE.map(([k, l]) => (
            <button key={k} type="button" aria-pressed={value.experience === k} onClick={() => set({ experience: k })} className={value.experience === k ? pillOn : pillOff}>{t(l)}</button>
          ))}
        </div>
      </div>
      <div>
        <label htmlFor="cq-cert" className={label}>{t('Certificate (optional)')}</label>
        <input id="cq-cert" className={input} maxLength={200} value={value.certificate} onChange={(e) => set({ certificate: e.target.value })} placeholder={t('e.g. ACE Personal Trainer')} />
      </div>
    </div>
  )
}
