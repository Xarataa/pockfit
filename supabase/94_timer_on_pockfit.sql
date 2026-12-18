-- The every-minute reminder timer (pg_cron job "send-nudges", 34/35/58) now calls the new address
-- https://www.pockfit.ge/api/nudges instead of the old https://coach-app-seven-theta.vercel.app (Giorgi, 2026-11-13).
-- Only the address changes: the secret (58) and the schedule stay exactly as they are. Both addresses are the
-- same Vercel app, so nothing else changes; the old address keeps working for installed apps.
-- Check afterwards: the last line shows the job's command with the new address.
-- Needs 58. Run in a new query. Safe to run again.

select cron.alter_job(j.jobid, command := replace(j.command, 'https://coach-app-seven-theta.vercel.app/', 'https://www.pockfit.ge/'))
from cron.job j where j.jobname = 'send-nudges';

-- shows the address only (the secret stays hidden)
select jobname, schedule, substring(command from 'https://[^'']*') as calls from cron.job where jobname = 'send-nudges';
