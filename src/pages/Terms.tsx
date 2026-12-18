import { termsEn, termsKa, termsRu } from '../legal/terms'
import LegalPage from './LegalPage'

// Public terms of use (/terms), linked from Log in, Sign up and Profile
export default function Terms() {
  return <LegalPage en={termsEn} ka={termsKa} ru={termsRu} />
}
