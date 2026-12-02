import { useEffect, useState } from 'react'
import { useStore } from '../lib/store'
import { isCloud } from '../lib/supabase'
import { VAPID_PUBLIC, currentSubscription, generateVapidKeys, isIOS, isStandalone, pushSupported, subscribe } from '../lib/push'
import { Icon, useToast } from './ui'

const CATEGORIES = [
  { k: 'love', label: 'Letters, nudges, love jar, photos, answers' },
  { k: 'plans', label: 'New memories, events, bills and countdowns' },
  { k: 'cycle', label: 'Cycle reminders' },
  { k: 'daily', label: 'Morning question reminder' },
]

export default function Notifications() {
  const { list, add, update, remove, meSlot } = useStore()
  const toast = useToast()
  const [endpoint, setEndpoint] = useState(null)
  const [busy, setBusy] = useState(false)
  const [keys, setKeys] = useState(null)
  useEffect(() => { currentSubscription().then((s) => setEndpoint(s?.endpoint || null)).catch(() => {}) }, [])
  const mine = list('push-sub').find((s) => s.data.endpoint === endpoint)
  const prefs = mine?.data.prefs || { love: true, plans: true, cycle: true, daily: true }

  if (!isCloud) return <p className="small muted">Notifications work once the app is connected to your Supabase database.</p>
  if (isIOS() && !isStandalone()) return <p className="small">On iPhone, first add Gavvy to your Home Screen: tap <b>Share</b>, then <b>Add to Home Screen</b>. Open it from there and come back here.</p>
  if (!pushSupported()) return <p className="small muted">This browser can't receive notifications. Try Chrome on Android or Safari on iPhone (from the Home Screen).</p>

  if (!VAPID_PUBLIC) {
    return (
      <div>
        <p className="small" style={{ marginBottom: 10 }}>One-time setup: generate keys, then add them to Vercel as environment variables and redeploy. See the README for the full steps.</p>
        {!keys ? <button className="btn sm" onClick={async () => setKeys(await generateVapidKeys())}>Generate keys</button> : (
          <div className="keys">
            <label className="field"><span>VITE_VAPID_PUBLIC_KEY</span><textarea readOnly value={keys.publicKey} onFocus={(e) => e.target.select()} /></label>
            <label className="field"><span>VAPID_PRIVATE_KEY (keep secret, only put it in Vercel)</span><textarea readOnly value={keys.privateKey} onFocus={(e) => e.target.select()} /></label>
          </div>
        )}
      </div>
    )
  }

  const enable = async () => {
    setBusy(true)
    try {
      const sub = await subscribe()
      const json = sub.toJSON()
      const data = { slot: meSlot, endpoint: json.endpoint, sub: json, tz: Intl.DateTimeFormat().resolvedOptions().timeZone, device: navigator.userAgent.slice(0, 120), prefs }
      const existing = list('push-sub').find((s) => s.data.endpoint === json.endpoint)
      if (existing) await update(existing.id, data); else await add('push-sub', data)
      setEndpoint(json.endpoint)
      toast('Notifications are on for this phone')
    } catch (e) { toast(e.message, 'err') }
    setBusy(false)
  }
  const disable = async () => {
    const s = await currentSubscription()
    await s?.unsubscribe()
    if (mine) await remove(mine.id, { undo: false })
    setEndpoint(null)
    toast('Notifications are off for this phone')
  }
  const test = async () => {
    const row = await add('push-test', { to: meSlot })
    toast('Test sent. It should arrive in a few seconds.')
    setTimeout(() => row && remove(row.id, { undo: false }), 15000)
  }

  if (!mine) return <button className="btn" onClick={enable} disabled={busy}><Icon name="heart" />{busy ? 'Turning on…' : 'Turn on notifications'}</button>
  return (
    <div>
      <p className="small" style={{ marginBottom: 12, color: 'var(--ok)' }}>Notifications are on for this phone.</p>
      {CATEGORIES.map((c) => (
        <label key={c.k} className="row small" style={{ marginBottom: 10 }}>
          <input type="checkbox" checked={prefs[c.k] !== false} onChange={(e) => update(mine.id, { prefs: { ...prefs, [c.k]: e.target.checked } })} /> {c.label}
        </label>
      ))}
      <div className="row" style={{ marginTop: 6, flexWrap: 'wrap' }}>
        <button className="btn soft sm" onClick={test}>Send a test</button>
        <button className="btn ghost sm" onClick={disable}>Turn off</button>
      </div>
    </div>
  )
}
