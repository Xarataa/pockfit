# notify-message — email bell

Simple words: if new chat is not read in 5 min, send 1 mail. Max 1 mail per chat per hour.

## Do once (15 min):

0. Run `supabase/11_notify_log.sql` in SQL Editor (the function remembers sent mails there).
1. Make free account at Resend.com. Copy API key. Change sender `noreply@your-domain.com` to your domain in `index.ts`.
2. Install Supabase CLI, login:
```
npm i -g supabase
supabase login
supabase link --project-ref YOUR_REF
```
3. Save secrets (never in code):
```
supabase secrets set RESEND_API_KEY=your_key APP_URL=https://your-site.vercel.app
```
4. Deploy:
```
supabase functions deploy notify-message
```
5. Run every 10 min: Supabase → Database → Cron or Edge Function schedule → call `notify-message` with service key.

## Test:
Coach sends message → wait 6 min, do not open → client gets mail "sent you a message" + Open app button.
Wait 10 more min, still do not open → no second mail. Coach sends another after 1 hour → 1 new mail.
