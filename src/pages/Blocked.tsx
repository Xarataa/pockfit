import { useNavigate } from 'react-router-dom'
import { LEGAL } from '../lib/legal'
import { disablePush } from '../lib/push'
import { supabase } from '../lib/supabase'
import { btnSecondary } from '../styles'
import { AuthScreen } from '../ui'
import { t } from '../lib/i18n'

// Shown when the admin blocked this account (43_block_accounts.sql). The database also stops the next login.
export default function Blocked() {
  const nav = useNavigate()
  const logout = async () => {
    await disablePush()
    await supabase.auth.signOut()
    nav('/login')
  }
  return (
    <AuthScreen
      top={
        <div className="flex flex-col items-center gap-2 text-center">
        <p className="big text-[32px]">{t('This account is blocked')}</p>
        <p className="text-sm text-hero-mut">{t('If you think this is a mistake, write to us and we will look again.')}</p>
        <p className="text-sm text-hero-mut"><a href={`mailto:${LEGAL.email}`} className="font-bold underline">{LEGAL.email}</a></p>
      </div>
      }
    >
      <button type="button" onClick={logout} className={btnSecondary}>{t('Log out')}</button>
    </AuthScreen>
  )
}
