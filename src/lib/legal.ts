// Business details for the legal pages (Terms, Privacy, Refund, Cookies, Prices). Every legal page reads
// them from here, so nothing else needs changing. Georgian consumer law asks the seller to show who they
// are before a payment. Flitt (TBC) also requires the ID code, address and phone on the site before going
// live; Giorgi agreed to show them (2026-11-19, replaces his 2026-11-12 "name and email only").
export const LEGAL = {
  appName: 'PockFit',
  domain: 'www.pockfit.ge',
  email: 'info@pockfit.ge',
  ownerEn: 'Giorgi Kharatishvili, Individual Entrepreneur',
  ownerKa: 'გიორგი ხარატიშვილი, ინდივიდუალური მეწარმე',
  idCode: '<ID code>',
  phone: '<phone>',
  addressEn: '<business address>',
  addressKa: '<business address>',
  minAge: 16,
  trialDays: 14,
  refundDays: 14,
  updated: '2026-12-05',
}

export type LegalSection = { title: string; text: string[] }
export type LegalDoc = { title: string; intro: string; sections: LegalSection[] }

// coach prices in lari by number of active clients (docs/BILLING_PLAN.md section 2a); yearly = 10 months.
// Founding prices are not shown publicly (Giorgi, 2026-11-12).
export const PRICE_LEVELS = [
  { level: 1, clients: '1-10', monthly: 19.99, yearly: 199.9 },
  { level: 2, clients: '11-30', monthly: 34.99, yearly: 349.9 },
  { level: 3, clients: '31-50', monthly: 49.99, yearly: 499.9 },
  { level: 4, clients: '51+', monthly: 89.99, yearly: 899.9 },
]
