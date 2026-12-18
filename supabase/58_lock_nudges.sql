-- Lock /api/nudges (security check, 2026-11-04): until now anyone who knew the address could make
-- the app check for due nudges. Now the timer sends a secret, and api/nudges.js refuses calls
-- without it. This makes a new random secret and gives the timer job (same name, so it replaces
-- SQL 35) that secret in its request.
--
-- Run in a new query. The result shows one row: copy the value under "NUDGES_SECRET" into
-- Vercel -> coach-app -> Settings -> Environment Variables, name NUDGES_SECRET.
-- Running this again makes a NEW secret: then paste the new one into Vercel too.
-- To see the current secret later: select command from cron.job where jobname = 'send-nudges';

with s as (select encode(extensions.gen_random_bytes(24), 'hex') as secret)
select
  cron.schedule(
    'send-nudges',
    '* * * * *',
    format(
      $job$ select net.http_get('https://coach-app-seven-theta.vercel.app/api/nudges', headers := jsonb_build_object('Authorization', %L)) $job$,
      'Bearer ' || s.secret
    )
  ) as job_id,
  s.secret as "NUDGES_SECRET"
from s;
