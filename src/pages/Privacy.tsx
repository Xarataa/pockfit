import { privacyEn, privacyKa, privacyRu } from '../legal/privacy'
import LegalPage from './LegalPage'

// Public privacy policy (/privacy), linked from Log in, Sign up and Profile
export default function Privacy() {
  return <LegalPage en={privacyEn} ka={privacyKa} ru={privacyRu} />
}
