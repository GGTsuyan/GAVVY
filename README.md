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
- **Daily**: photo of the day (unlocks when you both post) and a check-in streak
- **Love jar**, **shared playlist**, **wishlists** with secret claims, **quizzes** about each other
- **Money**: savings jars and split bills with a running balance
- **Map** of your memories, **year in review**, **time capsule** letters
- **Wellness**: sleep and water side by side
- **Locket**: quick photos to each other from a live camera
- **Gavvy Cam**: film looks, photo and video, a full editor (light, color, grading, curves, effects, crop, your own presets) and a shared gallery
- **Notifications** on both phones for nudges, letters, plans, the daily question and cycle reminders
- **Settings**: names, start date, time zones, change PIN, backup and restore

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

The daily job runs at 8:17 AM Manila time. It pings Supabase and handles scheduled backups, cleanup, and reminders. Set `CRON_SECRET` to a long random value in the Vercel production environment before deploying. Vercel attaches this secret to scheduled requests. The job requires it even if notifications are disabled.

## 2b. Turn on phone notifications (optional, free)

1. Open the site, go to **Settings → Notifications → Generate keys**. Copy both keys.
2. In Supabase, **Project Settings → API**, copy the **service_role** key (keep it secret).
3. Make up a long random password for the webhook, e.g. from a password manager.
4. In Vercel, **Settings → Environment Variables**, add:

   | Name | Value |
   | --- | --- |
   | `VITE_VAPID_PUBLIC_KEY` | public key from step 1 |
   | `VAPID_PRIVATE_KEY` | private key from step 1 |
   | `SUPABASE_SERVICE_ROLE_KEY` | service_role key from step 2 |
   | `WEBHOOK_SECRET` | the password from step 3 |

   Then **Deployments → Redeploy**.
5. Open [`supabase/notifications.sql`](supabase/notifications.sql), put in your Vercel URL and the `WEBHOOK_SECRET`, and run it in the Supabase **SQL Editor**.
   Already set up notifications before December 2026? Run [`supabase/notifications-update.sql`](supabase/notifications-update.sql) once (paste as-is) to turn on Locket photo, reply, doodle, tattoo and check-in notifications.
6. On each phone: open the app from the Home Screen, go to **Settings → Notifications → Turn on**, then **Send a test**.

iPhone needs iOS 16.4 or newer, and the app must be added to the Home Screen first (Safari tabs can't get notifications).

## 3. Put it on your phones

Open the site, enter the PIN, pick who you are. Then:
- **iPhone**: Share → Add to Home Screen
- **Android**: menu → Install app / Add to Home screen

## Gavvy Cam: good to know

- ISO, shutter speed and white balance: iPhones don't let websites set these in the camera. ISO and white balance are done in the picture, and a slow shutter (1/15 to 2 seconds) adds up real camera frames, for photos and videos. Faster shutter speeds need a phone that allows it.
- Looks were redone from film data sheets and real camera photos. Photos and videos saved before that keep the look they had.
- Photos you take go to the shared gallery. **Videos stay on the phone they were made on** until you tap Share; then a smaller copy (up to 720p, 3 minutes) goes to the same private storage. Sharing sends no notification.
- Videos you haven't shared aren't in any backup, and one you delete from your phone can't be brought back. Save the ones you want to keep to your phone's Photos.
- Editing never changes the original photo or video.
- Gavvy is a web app, and Safari on iPhone doesn't give web apps everything the Camera app has:
  - **Focus**: the iPhone focuses by itself. A tap sets the brightness for that spot, not the focus.
  - **Brightness**: changed in the picture itself (what you see is what's saved), not in the camera sensor.
  - **Zoom**: 0.5× and 1× use the real lenses where Safari offers them (iOS 17 or newer); beyond that it's digital.
  - **Saving videos with their look** needs iOS 16.4 or newer.
- Supabase's free plan has 1 GB of storage for all photos and shared videos together.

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
- Photos and shared videos are in a private storage bucket and are shown via short-lived signed links.
- The page is marked `noindex` so search engines skip it.
- Use **Settings → Backup** now and then: **Download backup** keeps your words and dates, **Download photos and videos** keeps the pictures (zip files). The weekly automatic backup has words and dates only.
