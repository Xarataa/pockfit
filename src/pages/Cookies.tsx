import { cookiesEn, cookiesKa, cookiesRu } from '../legal/cookies'
import LegalPage from './LegalPage'

// Public cookies and device storage notice (/cookies). No banner: the app keeps only what it needs to work.
export default function Cookies() {
  return <LegalPage en={cookiesEn} ka={cookiesKa} ru={cookiesRu} />
}
