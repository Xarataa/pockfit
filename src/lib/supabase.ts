import { createClient } from '@supabase/supabase-js'

const url = import.meta.env.VITE_SUPABASE_URL as string | undefined
const anon = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined

if (!url || !anon) {
  console.warn('Missing VITE_SUPABASE_URL / VITE_SUPABASE_ANON_KEY — copy .env.local.example to .env.local')
}

// "Remember me" on Log in (on by default): keep the login on this phone, or forget it when the browser closes
const REMEMBER = 'remember-login'
const remembered = () => { try { return localStorage.getItem(REMEMBER) !== '0' } catch { return true } }
export function setRememberLogin(on: boolean) {
  try { localStorage.setItem(REMEMBER, on ? '1' : '0') } catch { /* private mode: the default (remember) stays */ }
}
const authStorage = {
  getItem: (k: string) => (remembered() ? localStorage : sessionStorage).getItem(k),
  setItem: (k: string, v: string) => {
    const [keep, drop] = remembered() ? [localStorage, sessionStorage] : [sessionStorage, localStorage]
    keep.setItem(k, v)
    drop.removeItem(k)
  },
  removeItem: (k: string) => { localStorage.removeItem(k); sessionStorage.removeItem(k) },
}

export const supabase = createClient(url ?? '', anon ?? '', { auth: { storage: authStorage } })

// profile photos live in the public "avatars" bucket (16_coach_profile.sql)
export function avatarUrl(path: string | null | undefined) {
  return path ? supabase.storage.from('avatars').getPublicUrl(path).data.publicUrl : null
}

// the signed-in user from the phone's saved session: no trip to the server
// (the database still checks every request, so this is only for knowing who is using the app)
export async function currentUser() {
  const { data } = await supabase.auth.getSession()
  return data.session?.user ?? null
}
