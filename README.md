# PockFit — whole fitness in your pocket

PockFit is a live fitness app for personal trainers and their clients. Coaches build training programs, assign them and follow every client's workouts, food, water, steps and progress. Clients log everything in one place and chat with their coach.

**Live:** [www.pockfit.ge](https://www.pockfit.ge) · Georgian, English and Russian · web + iPhone/Android app

<p>
  <img src="public/landing/today-en.png" width="200" alt="Today screen: the client's workout for the day">
  <img src="public/landing/program-en.png" width="200" alt="Program builder">
  <img src="public/landing/food-en.png" width="200" alt="Food log with calories and macros">
  <img src="public/landing/progress-en.png" width="200" alt="Progress charts">
</p>
<p>
  <img src="public/landing/clients-en.png" width="200" alt="Coach's client list">
  <img src="public/landing/client-en.png" width="200" alt="One client's details">
  <img src="public/landing/calendar-en.png" width="200" alt="Calendar">
  <img src="public/landing/inbox-en.png" width="200" alt="Coach inbox">
</p>

## What it does

**For coaches**
- Program builder: weeks, days, supersets, drop sets, timed sets, rest days
- Client list with each client's workouts, food, weight, measurements and goals
- Inbox and chat, check-ins, automatic reminders
- Program shop: sell ready-made programs (paid or free)
- Subscription billing by number of active clients

**For clients (trainees)**
- Today screen: the day's workout with set timer and plate calculator
- Food log with calories and macros, food search and **barcode scanner**
- Water, steps (Apple Health), habits and activities
- Progress charts and shareable story cards
- Customisable home screen widgets and colour themes

## Tech stack

| Part | Tools |
|---|---|
| Frontend | React 19, TypeScript, Vite, Tailwind CSS 4, React Router |
| Backend | Supabase (Postgres, Auth, Storage, Edge Functions), row-level security on every table |
| Server functions | Vercel serverless (Node) — payments, emails, push notifications, invites |
| Payments | Flitt (Georgian payment gateway), signed callbacks checked with constant-time compare |
| Mobile apps | Capacitor 8 (iOS + Android), native push (APNs / FCM), Apple Health steps |
| Email | Resend, custom HTML templates |
| Other | Web push (VAPID), PWA, ZXing barcode reader, 3 languages (ka / en / ru) |

## How it fits together

```
  Phone / browser (React app)
        │  reads and writes directly, protected by row-level security
        ▼
  Supabase (Postgres + Auth + Storage)
        ▲
        │  service key, only on the server
  Vercel functions (/api) ──► Flitt payments · Resend email · APNs / FCM / Web push
```

The app talks to the database directly; every table has row-level security, so each user only sees their own data. Anything that needs a secret key (payments, emails, push) runs in the `/api` serverless functions.

## Project layout

- `src/pages/` — one file per screen (about 90 screens: coach, client, shop, admin, legal)
- `src/lib/` — Supabase client, translations, dates, billing, health, share cards
- `api/` — Vercel serverless functions
- `supabase/` — numbered SQL files (schema, security policies, functions) and email templates
- `android/`, `ios/` — Capacitor native projects

## Run it locally

1. Copy `.env.local.example` to `.env.local` and add your own Supabase URL and anon key.
2. Run the SQL files in `supabase/` in number order in the Supabase SQL editor.
3. Start:
   ```
   npm install
   npm run dev
   ```

`npm run build` type-checks and builds; `npm run lint` runs oxlint.

## About

Built by Giorgi Kharatishvili, a fitness coach who turned his own coaching work into a product, developed with AI-assisted programming (Claude Code).

This is a showcase copy of the production code. See [LICENSE](LICENSE): you may read it, not reuse it.
