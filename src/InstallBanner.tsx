import { themeIcon } from './lib/theme'
import { useEffect, useState } from 'react'
import { APP_STORE_URL, bannerHidden, hideBanner, installMode, onInstallChange, promptInstall } from './lib/install'
import { t } from './lib/i18n'
import { btnSmall } from './styles'
import { Icon } from './ui'

// top of every coach / client screen in the browser: Install (Android) or App Store (iPhone); "Not now" hides it for 14 days
export default function InstallBanner() {
  const [mode, setMode] = useState(installMode)
  const [hidden, setHidden] = useState(bannerHidden)

  useEffect(() => onInstallChange(() => setMode(installMode())), [])

  if (!mode || hidden) return null

  const notNow = () => {
    hideBanner()
    setHidden(true)
  }

  return (
    <div className="mb-4 flex flex-col gap-2 rounded-[18px] bg-card p-3.5">
      <div className="flex items-center gap-3">
        <img src={themeIcon()} alt="" className="h-11 w-11 flex-none rounded-[12px]" />
        <div className="min-w-0 flex-1">
          <p className="font-extrabold">{t('Install the app')}</p>
          <p className="text-sm text-mut">{t('Opens faster, full screen, and gets notifications.')}</p>
        </div>
        <button type="button" aria-label={t('Not now')} onClick={notNow} className="flex h-9 min-h-0 w-9 flex-none items-center justify-center rounded-full text-mut"><Icon name="x" /></button>
      </div>
      {mode === 'prompt' ? (
        <button type="button" onClick={() => promptInstall()} className={`${btnSmall} h-11`}>{t('Install')}</button>
      ) : (
        <a href={APP_STORE_URL} target="_blank" rel="noopener" className={`${btnSmall} flex h-11 items-center justify-center`}>{t('Get it on the App Store')}</a>
      )}
    </div>
  )
}
