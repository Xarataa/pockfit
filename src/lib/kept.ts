import { useCallback, useState, type Dispatch, type SetStateAction } from 'react'
import { supabase } from './supabase'

// Page memory: what a screen last showed, kept while the app is open, so going back to a page shows it
// at once instead of "Loading…"; the page still loads fresh data and swaps it in a moment later.
// Only in memory (gone when the app is closed or reloaded). Emptied when someone logs out or another
// account logs in, so one person never sees another's screen on a shared phone.
const mem = new Map<string, unknown>()
let owner: string | null | undefined
// goes up every time the memory is emptied: a screen opened before that (a load still running when
// someone logged out) can't write the old account's data back in
let gen = 0
const clear = () => {
  mem.clear()
  gen++
}

supabase.auth.onAuthStateChange((event, session) => {
  const id = session?.user?.id ?? null
  if (event === 'SIGNED_OUT' || (owner !== undefined && id !== owner)) clear()
  owner = id
})

const read = <T,>(key: string, initial: T): T => (mem.has(key) ? (mem.get(key) as T) : initial)

// like useState, but the value is remembered under `key` for the next time the page opens. The key can
// name one client or program (`ClientDetail.name.${id}`): opening another one shows that one's memory.
export function useKept<T>(key: string, initial: T): [T, Dispatch<SetStateAction<T>>] {
  const [st, setSt] = useState(() => ({ key, v: read(key, initial), gen }))
  let value = st.v
  if (st.key !== key) {
    // another client / program / week on the same screen: switch to its memory right away
    value = read(key, initial)
    setSt({ key, v: value, gen })
  }
  const set = useCallback<Dispatch<SetStateAction<T>>>(
    (next) => {
      setSt((prev) => {
        const base = prev.key === key ? prev.v : read(key, initial)
        const v = typeof next === 'function' ? (next as (p: T) => T)(base) : next
        // only remembered if nobody logged out / switched account since this screen opened
        if (prev.gen === gen) mem.set(key, v)
        return { key, v, gen: prev.gen }
      })
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [key],
  )
  return [value, set]
}

export function forgetKept() {
  clear()
}
