// Which program a client follows (38_unassign_program.sql): a program is current from its start date
// until the coach ends it (ended_on). Assigning a new one ends the old one; "Unassign" ends it today.
// Ended programs stay in the database, so the workout history stays.
import { localDate } from './date'
import { supabase } from './supabase'

export type Asg = { id: string; program_id: string; start_date: string; ended_on: string | null }

export const isCurrent = (a: { start_date: string; ended_on: string | null }, today = localDate()) =>
  a.start_date <= today && (!a.ended_on || a.ended_on > today)

// for queries: .or(notEnded()) keeps programs that have not ended
export const notEnded = (today = localDate()) => `ended_on.is.null,ended_on.gt.${today}`

// assign a program; the client's other programs end on its start date
export async function assignProgram(clientRowId: string, programId: string, startDate: string) {
  const { data, error } = await supabase
    .from('assignments')
    .insert({ client_row_id: clientRowId, program_id: programId, start_date: startDate })
    .select('id')
    .single()
  if (error || !data) return error
  const { error: endErr } = await supabase
    .from('assignments')
    .update({ ended_on: startDate })
    .eq('client_row_id', clientRowId)
    .neq('id', (data as { id: string }).id)
    .is('ended_on', null)
    .lte('start_date', startDate)
  return endErr
}

// "Unassign": the program ends today; the client sees no program until a new one is assigned
export async function unassignProgram(asgId: string) {
  const { error } = await supabase.from('assignments').update({ ended_on: localDate() }).eq('id', asgId)
  return error
}

// cancel a program planned for a later date (nothing was trained in it yet)
export async function cancelPlanned(asgId: string) {
  const { error } = await supabase.from('assignments').delete().eq('id', asgId)
  return error
}
