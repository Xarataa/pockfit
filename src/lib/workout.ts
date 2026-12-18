// How long a workout stays on Today, counted from the client's first ticked set.
// After this the next workout appears, and an unfinished one counts as done (partial).
// Must match the interval in supabase/28_workout_window_12h.sql.
export const WINDOW_HOURS = 12
export const WINDOW_MS = WINDOW_HOURS * 60 * 60 * 1000
