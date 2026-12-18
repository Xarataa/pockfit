-- Custom nudges (Giorgi, 2026-10-28): the timer checks every minute instead of every 5 minutes,
-- so a nudge arrives within about a minute of its time. Same job name, so this replaces the old
-- schedule (SQL 34). ~1,440 calls a day to /api/nudges, well inside Vercel's free plan.
-- Run in a new query. Safe to run again.

select cron.schedule(
  'send-nudges',
  '* * * * *',
  $job$ select net.http_get('https://coach-app-seven-theta.vercel.app/api/nudges') $job$
);
