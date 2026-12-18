import { useEffect, useState } from 'react'
import { useKept } from '../lib/kept'
import { fmtDate, parseLocalDate } from '../lib/date'
import { changeText, DEFAULT_TRACKED, labelOf, type MRow, partSummary, unitOf } from '../lib/measure'
import { supabase } from '../lib/supabase'
import { card, hint } from '../styles'
import { Chip, MeasurePicker } from '../ui'
import { t } from '../lib/i18n'
import { changeTone } from '../lib/goal'
import BodyShape from './BodyShape'

// Client detail → "Measurements": what this client tracks, latest values and change; the coach can change the list
export default function ClientMeasurements({ clientId, goal }: { clientId: string; goal?: string | null }) {
  const [tracked, setTracked] = useKept<string[]>(`ClientMeasurements.ClientMeasurements.tracked.${clientId}`, DEFAULT_TRACKED)
  const [rows, setRows] = useKept<MRow[]>(`ClientMeasurements.ClientMeasurements.rows.${clientId}`, [])
  const [editing, setEditing] = useState(false)

  useEffect(() => {
    const run = async () => {
      const { data: c } = await supabase.from('clients').select('*').eq('id', clientId).maybeSingle()
      setTracked((c as { tracked_measurements?: string[] } | null)?.tracked_measurements ?? DEFAULT_TRACKED)
      const { data: m } = await supabase.from('measurements').select('*').eq('client_row_id', clientId).order('measured_on', { ascending: false }).order('created_at', { ascending: false }).limit(60)
      setRows((m as MRow[]) ?? [])
    }
    run()
  }, [clientId])

  const save = async (list: string[]) => {
    const { error } = await supabase.from('clients').update({ tracked_measurements: list }).eq('id', clientId)
    if (error) return error.message
    setTracked(list)
    setEditing(false)
    return null
  }

  const lastCheckIn = rows[0]?.measured_on

  return (
    <div className={`${card} flex flex-col gap-3`}>
      <div className="flex items-center justify-between">
        <p className="big text-[19px]">{t('Measurements')}</p>
        {!editing && (
          <button type="button" onClick={() => setEditing(true)} className="px-1 font-extrabold text-pri-ink">{t('Edit')}</button>
        )}
      </div>
      {editing ? (
        <MeasurePicker value={tracked} onSave={save} onCancel={() => setEditing(false)} />
      ) : (
        <>
          {tracked.length === 0 ? (
            <p className={hint}>{t('Only weight. Tap Edit to choose body measurements for this client.')}</p>
          ) : (
            <div className="grid grid-cols-3 gap-2">
              {tracked.map((k) => {
                const { latest, change } = partSummary(rows, k)
                const c = changeText(change, unitOf(k))
                return (
                  <div key={k} className="min-w-0 rounded-[14px] bg-field p-2.5">
                    <p className="truncate text-xs text-mut">{labelOf(k)}</p>
                    <p className="font-extrabold tabular-nums">{latest != null ? `${latest} ${unitOf(k)}` : '—'}</p>
                    {c && <span className="mt-1 inline-block"><Chip tone={changeTone(goal, k, change)}>{c}</Chip></span>}
                  </div>
                )
              })}
            </div>
          )}
          <BodyShape rows={rows} goal={goal} />
          <p className={hint}>
            {lastCheckIn ? t('Last check-in {date}.', { date: fmtDate(parseLocalDate(lastCheckIn), { month: 'short', day: 'numeric' }) }) : t('No check-ins yet.')} {t('The client can also change this list.')}
          </p>
        </>
      )}
    </div>
  )
}
