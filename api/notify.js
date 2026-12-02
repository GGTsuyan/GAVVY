// Called by the Supabase database trigger whenever an item is added or changed.
// Sends an instant notification to the right person.
import { envMissing, getSettings, nameOf, other, sendTo } from './_lib.js'

const fmt = (d) => new Date(`${d}T00:00:00`).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })

export function messageFor(type, row, old, s) {
  const d = row.data || {}
  const from = nameOf(s, row.created_by)
  const partner = other(row.created_by)
  if (type === 'INSERT') {
    switch (row.kind) {
      case 'nudge': return { to: d.to, cat: 'love', title: `${d.e || '💗'} ${from}`, body: `${from} ${d.t || 'is thinking of you'}`, url: '/', tag: 'nudge' }
      case 'letter': return d.unlockAt && d.unlockAt > new Date().toISOString().slice(0, 10)
        ? { to: d.to, cat: 'love', title: '🔒 A time capsule for you', body: `${from} sealed a letter for you. It opens on ${fmt(d.unlockAt)}.`, url: '/letters' }
        : { to: d.to, cat: 'love', title: '💌 A letter for you', body: `${from} wrote you a letter${d.openWhen ? `: open when ${d.openWhen}` : ''}.`, url: '/letters' }
      case 'jar-note': return { to: d.to, cat: 'love', title: '🫙 Love jar', body: `${from} dropped a note in your jar.`, url: '/jar' }
      case 'daily-photo': return { to: partner, cat: 'love', title: '📷 Photo of the day', body: `${from} posted today's photo. Post yours to see it.`, url: '/daily', tag: 'daily' }
      case 'answer': return { to: partner, cat: 'love', title: "💬 Today's question", body: `${from} answered. Answer to see what they said.`, url: '/' }
      case 'mood': return { to: partner, cat: 'love', title: `${d.e || ''} ${from} is feeling ${String(d.k || 'something').toLowerCase()}`.trim(), body: d.note || 'Tap to see how they are doing.', url: '/', tag: 'mood' }
      case 'memory': return { to: partner, cat: 'plans', title: '📸 New memory', body: `${from} added "${d.title || 'a memory'}".`, url: '/memories' }
      case 'event': return { to: partner, cat: 'plans', title: `${d.emoji || '📅'} ${d.title}`, body: `${from} added this for ${d.date ? fmt(d.date) : 'later'}${d.time ? ` at ${d.time}` : ''}.`, url: '/calendar' }
      case 'song': return { to: partner, cat: 'love', title: '🎵 New song on our playlist', body: `${from} added ${d.title}${d.artist ? ` by ${d.artist}` : ''}.`, url: '/music' }
      case 'bill': return d.settle ? { to: partner, cat: 'plans', title: '🤝 Settled up', body: `${from} marked the bills as settled.`, url: '/money' }
        : { to: partner, cat: 'plans', title: '🧾 New bill', body: `${from} added ${d.label || 'a bill'}.`, url: '/money' }
      case 'checkin': {
        const where = d.place ? ` at ${d.place}` : ''
        if (d.type === 'home-safe') return { to: partner, cat: 'love', title: `🏠 ${from} is home safe`, body: `${from} checked in${where}.`, url: '/', tag: 'checkin' }
        if (d.type === 'on-my-way') return { to: partner, cat: 'love', title: `🚗 ${from} is on the way`, body: `${d.place ? `Leaving ${d.place}. ` : ''}${d.eta ? `There in about ${d.eta} minutes.` : `${from} is heading your way.`}`, url: '/', tag: 'checkin' }
        return { to: partner, cat: 'love', title: `📍 ${from} shared where they are`, body: d.place ? `${from} is at ${d.place}.` : 'Tap to see on the map.', url: '/', tag: 'checkin' }
      }
      case 'tattoo': return d.status === 'for-you'
        ? { to: partner, cat: 'love', title: '🖋️ A design for you', body: `${from} drew "${d.title || 'something'}" for you. Claim it?`, url: '/tattoos' }
        : { to: partner, cat: 'love', title: '🖋️ New design', body: `${from} posted "${d.title || 'a new design'}".`, url: '/tattoos' }
      case 'snap': return d.replyTo
        ? { to: partner, cat: 'love', title: `✏️ ${from} drew on your photo`, body: 'Tap to see it.', url: '/locket', tag: 'snap' }
        : { to: partner, cat: 'love', title: `📸 ${from}`, body: d.caption || 'sent you a photo', url: '/locket', tag: 'snap' }
      case 'doodle': return { to: d.to || partner, cat: 'love', title: `✏️ ${from} drew you something`, body: 'Tap to see it.', url: '/', tag: 'doodle' }
      case 'push-test': return { to: d.to, cat: null, title: 'Gavvy ✦', body: 'Notifications are working on this phone.', url: '/settings' }
    }
  }
  if (type === 'UPDATE' && row.kind === 'tattoo' && d.status === 'claimed' && old?.data?.status !== 'claimed') {
    return { to: row.created_by, cat: 'love', title: '🖋️ Design claimed', body: `${nameOf(s, d.claimedBy)} claimed "${d.title || 'your design'}".`, url: '/tattoos' }
  }
  if (type === 'UPDATE' && row.kind === 'snap' && (d.replies || []).length > (old?.data?.replies || []).length) {
    const r = d.replies[d.replies.length - 1]
    return { to: other(r.by), cat: 'love', title: `💬 ${nameOf(s, r.by)} replied to a photo`, body: r.text, url: '/locket', tag: 'snap-reply' }
  }
  if (type === 'UPDATE' && row.kind === 'letter' && d.read && !old?.data?.read) {
    return { to: row.created_by, cat: 'love', title: '💌 Letter opened', body: `${nameOf(s, d.to)} just opened your letter.`, url: '/letters' }
  }
  return null
}

export default async function handler(req, res) {
  if (req.method !== 'POST') return res.status(405).end()
  if (!process.env.WEBHOOK_SECRET || req.headers['x-webhook-secret'] !== process.env.WEBHOOK_SECRET) return res.status(401).json({ error: 'bad secret' })
  const missing = envMissing()
  if (missing.length) return res.status(500).json({ error: `missing env: ${missing.join(', ')}` })
  const { type, record, old_record } = typeof req.body === 'string' ? JSON.parse(req.body) : req.body
  if (!record) return res.status(200).json({ skipped: true })
  const s = await getSettings()
  const m = messageFor(type, record, old_record, s)
  if (!m || !m.to) return res.status(200).json({ skipped: true })
  const sent = await sendTo(m.to, { title: m.title, body: m.body, url: m.url, tag: m.tag }, m.cat)
  return res.status(200).json({ sent })
}
