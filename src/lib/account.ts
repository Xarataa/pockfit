import { localDate } from './date'
import { currentUser, supabase } from './supabase'
import { t } from './i18n'

// Every table the app uses. Access rules only return rows this person may see,
// so "everything visible" is exactly "my data" (a coach also gets their clients' records).
const TABLES = [
  'profiles', 'clients', 'exercises', 'programs', 'program_days', 'program_exercises', 'assignments',
  'workout_logs', 'set_logs', 'measurements', 'progress_photos', 'messages', 'nutrition_targets',
  'food_logs', 'automation_settings', 'sessions', 'session_packs', 'client_exercise_targets', 'client_goals', 'exercise_notes', 'app_ratings',
]

// download all my data as one JSON file (photos and videos are listed by name, not included)
export async function exportMyData(): Promise<void> {
  const u = { user: await currentUser() }
  const user = u.user
  if (!user) throw new Error(t('Please log in again.'))
  const out: Record<string, unknown> = {
    exported_at: new Date().toISOString(),
    account: { id: user.id, email: user.email },
    note: 'Progress photos and exercise videos are listed by file name only.',
  }
  for (const t of TABLES) {
    const { data, error } = await supabase.from(t).select('*').range(0, 9999)
    // starter exercises are shared by everyone, not yours
    out[t] = error ? { error: error.message } : t === 'exercises' ? (data ?? []).filter((r) => (r as { coach_id: string | null }).coach_id) : data ?? []
  }
  const blob = new Blob([JSON.stringify(out, null, 2)], { type: 'application/json' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = `pockfit-data-${localDate()}.json`
  document.body.appendChild(a)
  a.click()
  a.remove()
  URL.revokeObjectURL(url)
}

// delete my files first (the database can't delete storage files), then the account (21_delete_account.sql)
export async function deleteMyAccount(role: string): Promise<void> {
  const u = { user: await currentUser() }
  const uid = u.user?.id
  if (!uid) throw new Error(t('Please log in again.'))

  // progress photos: a client's own, or all of a coach's clients
  const { data: rows } = role === 'coach'
    ? await supabase.from('clients').select('id').eq('coach_id', uid)
    : await supabase.from('clients').select('id').eq('client_id', uid)
  const rowIds = ((rows as { id: string }[]) ?? []).map((r) => r.id)
  if (rowIds.length > 0) {
    const { data: photos } = await supabase.from('progress_photos').select('storage_path').in('client_row_id', rowIds)
    const paths = ((photos as { storage_path: string }[]) ?? []).map((p) => p.storage_path)
    if (paths.length > 0) await supabase.storage.from('progress-photos').remove(paths)
  }

  if (role === 'coach') {
    const { data: exs } = await supabase.from('exercises').select('video_path').eq('coach_id', uid).not('video_path', 'is', null)
    const videos = ((exs as { video_path: string }[]) ?? []).map((e) => e.video_path)
    if (videos.length > 0) await supabase.storage.from('exercise-videos').remove(videos)
    // before & after photos of the marketplace listing (72)
    const { data: res } = await supabase.from('coach_results').select('before_path, after_path').eq('coach_id', uid)
    const resPaths = ((res as { before_path: string; after_path: string }[]) ?? []).flatMap((r) => [r.before_path, r.after_path])
    if (resPaths.length > 0) await supabase.storage.from('coach-results').remove(resPaths)
  }
  // profile photo (coaches and clients)
  const { data: me } = await supabase.from('profiles').select('*').eq('id', uid).maybeSingle()
  const avatar = (me as { avatar_path?: string | null } | null)?.avatar_path
  if (avatar) await supabase.storage.from('avatars').remove([avatar])

  const { error } = await supabase.rpc('delete_my_account')
  if (error) throw new Error(error.message)
  await supabase.auth.signOut()
}
