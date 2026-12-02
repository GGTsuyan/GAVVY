# Gavvy

A private little home on the internet for Gab & Avi.

- **Home**: days together, little nudges ("thinking of you"), moods, a daily question you both answer, countdowns and "on this day" memories
- **Memories**: a photo album with categories
- **Calendar**: events (one-off, yearly, monthly), anniversaries, monthsaries and cycle days in one view
- **Lists**: date ideas (with a random picker), bucket list, watch list, food, places, gift ideas
- **Letters & notes**: sealed love letters, "open when…" letters and shared notes
- **Trips**: budget and expenses, packing list, day-by-day plan
- **Cycle**: period log, predictions, fertile window, symptoms and care tips
- **Goals**: shared goals with progress, plus your history of answers
- **Settings**: names, start date, change PIN, backup and restore

Built with React + Vite. Data lives in Supabase (free tier) and syncs live between both phones. Hosted on Vercel (free).

---

## 1. Create the database (Supabase, free)

1. Sign in at [supabase.com](https://supabase.com) and create a **new project**.
2. Open **SQL Editor**, paste in everything from [`supabase/schema.sql`](supabase/schema.sql) and click **Run**.
3. Go to **Authentication → Sign In / Providers** and turn **off** "Allow new users to sign up".
   Only the account you create in the next step will be able to log in.
4. Go to **Authentication → Users → Add user → Create new user**:
   - Email: `us@gavvy.app` (any email works, it never receives mail)
   - Password: your shared **6-digit PIN**, e.g. `090725`
   - Tick **Auto Confirm User**
5. Go to **Project Settings → API** and copy the **Project URL** and the **anon public** key.

## 2. Deploy (Vercel, free)

1. Sign in at [vercel.com](https://vercel.com) with GitHub and click **Add New → Project**.
2. Import the `GAVVY` repository. Vercel detects Vite automatically.
3. Under **Environment Variables** add:

   | Name | Value |
   | --- | --- |
   | `VITE_SUPABASE_URL` | your Project URL |
   | `VITE_SUPABASE_ANON_KEY` | your anon public key |
   | `VITE_COUPLE_EMAIL` | `us@gavvy.app` (the email from step 1.4) |

4. Click **Deploy**.
5. Optional: **Settings → Domains** to add `gabvy.com` / `www.gabvy.com`, then update your domain's DNS records as Vercel shows.

A daily job (`/api/keepalive`, set up in `vercel.json`) pings the database so the free Supabase project never gets paused for inactivity.

## 3. Put it on your phones

Open the site, enter the PIN, pick who you are. Then:
- **iPhone**: Share → Add to Home Screen
- **Android**: menu → Install app / Add to Home screen

## Run it locally

```bash
npm install
```

```bash
npm run dev
```

Without a `.env.local` file the app runs in **local mode**: any 6-digit PIN works and data stays in that browser only. Copy `.env.example` to `.env.local` and fill it in to use your real database.

## Privacy notes

- Row Level Security is on: only the signed-in couple account can read or write data.
- Photos are in a private storage bucket and are shown via short-lived signed links.
- The page is marked `noindex` so search engines skip it.
- Use **Settings → Download backup** now and then to keep a copy of everything.
