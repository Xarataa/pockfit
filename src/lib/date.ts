import { lang, loc, t } from './i18n'
// Dates in the user's own time zone.
// toISOString() is UTC, so in Georgia (UTC+4) it gives yesterday between 00:00 and 04:00.

// Day and month names written by the app itself in Georgian: some browsers have no Georgian date names and
// fall back to English ("Sunday, Nov 15"). English uses the browser's own names.
const KA_MONTHS = ['იანვარი', 'თებერვალი', 'მარტი', 'აპრილი', 'მაისი', 'ივნისი', 'ივლისი', 'აგვისტო', 'სექტემბერი', 'ოქტომბერი', 'ნოემბერი', 'დეკემბერი']
const KA_MONTHS_SHORT = ['იან', 'თებ', 'მარ', 'აპრ', 'მაი', 'ივნ', 'ივლ', 'აგვ', 'სექ', 'ოქტ', 'ნოე', 'დეკ']
const KA_DAYS = ['კვირა', 'ორშაბათი', 'სამშაბათი', 'ოთხშაბათი', 'ხუთშაბათი', 'პარასკევი', 'შაბათი']
const KA_DAYS_SHORT = ['კვი', 'ორშ', 'სამ', 'ოთხ', 'ხუთ', 'პარ', 'შაბ']
const KA_DAYS_NARROW = ['კ', 'ო', 'ს', 'ო', 'ხ', 'პ', 'შ']
const two = (n: number) => String(n).padStart(2, '0')

// a date (and time, when hour is asked) in the app's language, e.g. "კვირა, 15 ნოემბერი" / "Sunday, November 15"
export function fmtDate(d: Date, o: Intl.DateTimeFormatOptions): string {
  if (lang !== 'ka') return d.toLocaleString(loc, o)
  const wd = o.weekday === 'long' ? KA_DAYS[d.getDay()] : o.weekday === 'short' ? KA_DAYS_SHORT[d.getDay()] : o.weekday === 'narrow' ? KA_DAYS_NARROW[d.getDay()] : ''
  const mon = o.month === 'long' ? KA_MONTHS[d.getMonth()] : o.month ? KA_MONTHS_SHORT[d.getMonth()] : ''
  const date = [o.day ? String(d.getDate()) : '', mon, o.year ? String(d.getFullYear()) : ''].filter(Boolean).join(' ')
  let out = wd && date ? `${wd}, ${date}` : wd || date
  if (o.hour) out += `${out ? ', ' : ''}${two(d.getHours())}:${two(d.getMinutes())}`
  return out
}

// Date -> 'YYYY-MM-DD' in local time
export function localDate(d: Date = new Date()): string {
  const y = d.getFullYear()
  const m = String(d.getMonth() + 1).padStart(2, '0')
  const day = String(d.getDate()).padStart(2, '0')
  return `${y}-${m}-${day}`
}

// short "when" label for message lists: 14:05 today, Yesterday, Mon, or Oct 3
export function shortWhen(iso: string): string {
  const d = new Date(iso)
  const today = localDate()
  const day = localDate(d)
  if (day === today) return d.toLocaleTimeString(loc, { hour: '2-digit', minute: '2-digit', hour12: false })
  const y = new Date()
  y.setDate(y.getDate() - 1)
  if (day === localDate(y)) return t('Yesterday')
  const ageDays = (Date.now() - d.getTime()) / 86400000
  if (ageDays < 7) return fmtDate(d, { weekday: 'short' })
  return fmtDate(d, { month: 'short', day: 'numeric' })
}

// 'YYYY-MM-DD' from the database -> local midnight Date
export function parseLocalDate(s: string): Date {
  const [y, m, d] = s.split('-').map(Number)
  return new Date(y, m - 1, d)
}

// 'YYYY-MM-DD' moved by n days
export function addDays(ymd: string, n: number): string {
  const d = parseLocalDate(ymd)
  d.setDate(d.getDate() + n)
  return localDate(d)
}

// Monday of the week that 'YYYY-MM-DD' is in
export function mondayOf(ymd: string): string {
  return addDays(ymd, -((parseLocalDate(ymd).getDay() + 6) % 7))
}
