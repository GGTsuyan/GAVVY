// Runs once a day (see vercel.json). Keeps the free Supabase project awake and
// sends morning reminders: cycle, countdowns, time capsules, daily question,
// memories from this day in earlier years, and last month's recap on the 1st.
import { envMissing, getSettings, itemsOf, nameOf, other, purgeTrash, sb, sendTo, weeklyBackup } from './_lib.js'

export default async function handler(req, res) {
  if (req.method !== 'GET') return res.status(405).end()
  if (!process.env.CRON_SECRET || req.headers.authorization !== `Bearer ${process.env.CRON_SECRET}`) return res.status(401).end()
  // Keepalive: any query counts as activity
  if (process.env.VITE_SUPABASE_URL && process.env.VITE_SUPABASE_ANON_KEY) {
    await fetch(`${process.env.VITE_SUPABASE_URL}/rest/v1/items?select=id&limit=1`, { headers: { apikey: process.env.VITE_SUPABASE_ANON_KEY } }).catch(() => {})
  }
  // Weekly backup (needs only the database keys, not the notification ones)
  let backup = null
  if (process.env.VITE_SUPABASE_URL && process.env.SUPABASE_SERVICE_ROLE_KEY) {
    const local = new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Manila' })
    backup = await weeklyBackup(local).catch((e) => ({ error: e.message }))
    backup.trash = await purgeTrash().catch((e) => ({ error: e.message }))
  }
  const missing = envMissing()
  if (missing.length) return res.status(200).json({ keepalive: true, backup, notifications: `off, missing env: ${missing.join(', ')}` })

  const [settings, subs] = await Promise.all([getSettings(), itemsOf('push-sub')])
  if (!subs.length) return res.status(200).json({ keepalive: true, backup, notifications: 'no phones subscribed' })
  // Work in your local time zone so "today" matches your phones
  process.env.TZ = settings.tz1 || subs[0]?.data.tz || 'Asia/Manila'
  const { todayISO, daysBetween } = await import('../src/lib/dates.js')
  const { cycleStats } = await import('../src/lib/period.js')
  const { upcoming } = await import('../src/lib/events.js')
  const { QUESTIONS } = await import('../src/lib/content.js')
  const today = todayISO()
  const out = []
  const send = async (slot, msg, cat) => { const n = await sendTo(slot, msg, cat, subs); out.push({ slot, title: msg.title, n }) }

  // Daily question
  const q = QUESTIONS[Math.abs(daysBetween('2025-01-01', today)) % QUESTIONS.length]
  for (const slot of ['1', '2']) await send(slot, { title: "💬 Today's question", body: q, url: '/', tag: 'question' }, 'daily')

  // Countdowns (both of you)
  for (const e of upcoming(settings, await itemsOf('event'), 20)) {
    if (![0, 1, 7].includes(e.days)) continue
    const when = e.days === 0 ? 'is today' : e.days === 1 ? 'is tomorrow' : 'is in a week'
    for (const slot of ['1', '2']) await send(slot, { title: `${e.emoji || '📅'} ${e.title}`, body: `${e.title} ${when}.`, url: '/calendar' }, 'plans')
  }

  // On this day: memories from today's date in earlier years
  const md = today.slice(5)
  const past = (await itemsOf('memory'))
    .filter((m) => m.data.date && m.data.date.slice(5) === md && m.data.date < today)
    .sort((a, b) => a.data.date.localeCompare(b.data.date))
  if (past.length) {
    const m = past[0]
    const years = Number(today.slice(0, 4)) - Number(m.data.date.slice(0, 4))
    const more = past.length > 1 ? ` and ${past.length - 1} more` : ''
    const body = `${years} year${years === 1 ? '' : 's'} ago today: ${m.data.title || 'a memory'}${m.data.location ? ` in ${m.data.location}` : ''}${more}.`
    for (const slot of ['1', '2']) await send(slot, { title: '📸 On this day', body, url: '/memories', tag: 'onthisday' }, 'love')
  }

  // Last month's recap, on the 1st
  if (today.endsWith('-01')) {
    const { monthRange, monthToShow, recapOf, recapText } = await import('../src/lib/recap.js')
    const month = monthToShow(today, settings.startDate)
    if (month) {
      const { from, to } = monthRange(month)
      const since = new Date(new Date(`${from}T00:00:00`) - 864e5).toISOString() // recapOf looks at the exact days
      const recap = recapOf((await Promise.all([
        sb(`items?select=*&kind=eq.memory&data->>date=gte.${from}&data->>date=lte.${to}`),
        sb(`items?select=*&kind=in.(snap,daily-photo,cam,mood,answer)&created_at=gte.${since}`),
        sb(`items?select=*&kind=eq.list&updated_at=gte.${since}`),
      ])).flat(), { from, to })
      const name = new Date(`${from}T00:00:00`).toLocaleDateString('en-US', { month: 'long' })
      if (recap.any) for (const slot of ['1', '2']) await send(slot, { title: `💗 Our ${name}`, body: `${recapText(recap)}. Look back together.`, url: `/review?month=${month}`, tag: 'recap' }, 'love')
    }
  }

  // Time capsules opening today
  for (const l of await itemsOf('letter')) {
    if (l.data.unlockAt === today && !l.data.read) await send(l.data.to, { title: '🔓 Your time capsule is open', body: `A letter from ${nameOf(settings, l.created_by)} can be opened today.`, url: '/letters' }, 'love')
  }

  // Cycle reminders
  const days = (await itemsOf('cycle-day')).map((d) => d.data)
  const stats = cycleStats(days, settings)
  if (stats.last) {
    const tracker = settings.trackerSlot || '2'
    const name = nameOf(settings, tracker)
    const until = daysBetween(today, stats.nextStart)
    const log = days.find((d) => d.date === today)
    if (!stats.ongoing && !stats.late && until === 2) {
      await send(tracker, { title: '🌸 Period coming soon', body: 'Your period may start in 2 days. Pack pads or a cup.', url: '/period' }, 'cycle')
      await send(other(tracker), { title: `🌸 ${name}'s period may start in 2 days`, body: 'A good time to stock up on comfort food.', url: '/period' }, 'cycle')
    }
    if (!stats.ongoing && until === 0) await send(tracker, { title: '🌸 Period expected today', body: 'Log it when it starts.', url: '/period' }, 'cycle')
    if ([1, 3, 7].includes(stats.late)) await send(tracker, { title: '🌸 Period is late', body: `Your period is ${stats.late} day${stats.late === 1 ? '' : 's'} late. Log it when it starts.`, url: '/period' }, 'cycle')
    if (stats.ongoing && stats.periodDay > 1 && !log?.flow) await send(tracker, { title: "🩸 Log today's flow", body: `Period day ${stats.periodDay}. How is it today?`, url: '/period' }, 'cycle')
    if (!stats.ongoing && !stats.late && today === stats.pmsStart) await send(other(tracker), { title: `🌙 ${name}'s PMS days may start today`, body: 'Extra patience, snacks and cuddles go a long way this week.', url: '/period' }, 'cycle')
    if (!stats.ongoing && today === stats.fertileStart) await send(tracker, { title: '🌱 Fertile window starts today', body: 'Higher chance of pregnancy for the next few days.', url: '/period' }, 'cycle')
    if (settings.trackPill && !log?.pill) await send(tracker, { title: '💊 Pill reminder', body: "Don't forget today's pill.", url: '/period' }, 'cycle')
  }

  return res.status(200).json({ ok: true, today, tz: process.env.TZ, backup, sent: out })
}
