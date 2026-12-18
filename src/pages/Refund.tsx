import { refundEn, refundKa, refundRu } from '../legal/refund'
import LegalPage from './LegalPage'

// Public trial, cancel and refund policy (/refund), linked from Log in and the coach's Profile
export default function Refund() {
  return <LegalPage en={refundEn} ka={refundKa} ru={refundRu} />
}
