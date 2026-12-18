import { useEffect, useState } from 'react'
import { currentUser, supabase } from './supabase'

export type CoachInfo = { coach_name: string; headline: string; bio: string; certificates: string[]; avatar_path: string | null }

// the signed-in client's coach (public parts only, see 17_get_my_coach.sql)
export async function getMyCoach(): Promise<CoachInfo | null> {
  const { data, error } = await supabase.rpc('get_my_coach')
  if (error) return null
  return ((data as CoachInfo[]) ?? [])[0] ?? null
}

export function useMyCoach() {
  const [coach, setCoach] = useState<CoachInfo | null>(null)
  const [loaded, setLoaded] = useState(false)
  useEffect(() => {
    getMyCoach().then((c) => {
      setCoach(c)
      setLoaded(true)
    })
  }, [])
  return { coach, loaded }
}

export type MyClientRow = { id: string; status: string }

// the signed-in client's link to their coach: the current one first, an ended one only if there is no other
export async function getMyClientRow(): Promise<MyClientRow | null> {
  const u = { user: await currentUser() }
  const uid = u.user?.id
  if (!uid) return null
  const { data } = await supabase.from('clients').select('id,status,created_at').eq('client_id', uid).order('created_at', { ascending: false })
  const rows = (data as (MyClientRow & { created_at: string })[]) ?? []
  // a coach's restart ('invited') waits until I open their link again (55)
  const row = rows.find((r) => r.status === 'active' || r.status === 'paused' || r.status === 'solo')
  if (row) return { id: row.id, status: row.status }
  // no current coach: my own "no coach" row, made if needed (52_solo_clients.sql)
  const { data: solo } = await supabase.rpc('my_solo_row')
  if (solo) return { id: solo as string, status: 'solo' }
  return rows[0] ? { id: rows[0].id, status: rows[0].status } : null
}

// my own name and photo (for the profile button on Today); email too, for the letter when no name was
// typed (the button showed "?", Giorgi 2026-11-22)
export function useMyProfile() {
  const [me, setMe] = useState<{ name: string; avatar_path: string | null; email: string }>({ name: '', avatar_path: null, email: '' })
  useEffect(() => {
    const run = async () => {
      const user = await currentUser()
      if (!user) return
      const { data } = await supabase.from('profiles').select('*').eq('id', user.id).maybeSingle()
      const p = data as { full_name?: string; avatar_path?: string | null } | null
      setMe({ name: p?.full_name ?? '', avatar_path: p?.avatar_path ?? null, email: user.email ?? '' })
    }
    run()
  }, [])
  return me
}

// a coach's clients' photos, by client row (31_client_photos.sql)
export function useClientAvatars() {
  const [map, setMap] = useState<Record<string, string>>({})
  useEffect(() => {
    supabase.rpc('get_client_avatars').then(({ data }) => {
      const m: Record<string, string> = {}
      for (const r of (data as { client_row_id: string; avatar_path: string }[]) ?? []) m[r.client_row_id] = r.avatar_path
      setMap(m)
    })
  }, [])
  return map
}
