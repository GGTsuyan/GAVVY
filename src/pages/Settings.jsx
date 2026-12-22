import { useEffect, useRef, useState } from 'react'
import { useStore, useSync } from '../lib/store'
import { supabase, isCloud } from '../lib/supabase'
import { DateInput, Field, Help, Icon, PageHead, Photo, useToast } from '../components/ui'
import { currentSpot, isHomeScreenApp, locationError, locationPermission, noteLocation, pageStuck, retryAfterReload } from '../lib/geo'
import { recordLocationPing } from '../lib/where'
import { Link } from 'react-router-dom'
import Notifications from '../components/Notifications'
import { SOURCES } from '../components/Search'

export default function Settings() {
  const { settings, saveSettings, me, meSlot, signOut, items, importItems, refresh } = useStore()
  const { syncing } = useSync()
  const toast = useToast()
  const [names, setNames] = useState({ name1: settings.name1, name2: settings.name2, startDate: settings.startDate, tz1: settings.tz1 || '', tz2: settings.tz2 || '', nextMeet: settings.nextMeet || '', currency: settings.currency || '₱' })
  const zones = Intl.supportedValuesOf ? Intl.supportedValuesOf('timeZone') : []
  const [pin, setPin] = useState('')
  const file = useRef(null)
  useEffect(() => { if (window.location.hash) document.querySelector(window.location.hash)?.scrollIntoView({ block: 'start' }) }, [])

  const saveNames = async () => {
    if (!names.name1.trim() || !names.name2.trim()) return toast('Both names are needed', 'err')
    await saveSettings({ ...names, name1: names.name1.trim(), name2: names.name2.trim() })
    toast('Settings saved')
  }
  const changePin = async () => {
    if (!/^\d{6}$/.test(pin)) return toast('The PIN must be 6 digits', 'err')
    const { error } = await supabase.auth.updateUser({ password: pin })
    if (error) return toast(`PIN not changed: ${error.message}`, 'err')
    setPin(''); toast('PIN changed. Use the new one on both phones.')
  }
  const exportData = () => {
    const blob = new Blob([JSON.stringify({ app: 'gavvy', version: 3, exportedAt: new Date().toISOString(), items }, null, 2)], { type: 'application/json' })
    const a = document.createElement('a')
    a.href = URL.createObjectURL(blob)
    a.download = `gavvy-backup-${new Date().toISOString().slice(0, 10)}.json`
    a.click()
    URL.revokeObjectURL(a.href)
  }
  const importData = async (e) => {
    const f = e.target.files?.[0]
    if (!f) return
    try {
      const json = JSON.parse(await f.text())
      const rows = (json.items || []).filter((r) => r.id && r.kind && r.data)
      if (!rows.length) throw new Error('No items found in that file')
      await importItems(rows)
      toast(`Restored ${rows.length} items`)
    } catch (err) { toast(`Restore failed: ${err.message}`, 'err') }
    e.target.value = ''
  }

  return (
    <>
      <PageHead title="Settings" />
      <div className="panel">
        <div className="two">
          <Field label="First name"><input value={names.name1} onChange={(e) => setNames({ ...names, name1: e.target.value })} /></Field>
          <Field label="Second name"><input value={names.name2} onChange={(e) => setNames({ ...names, name2: e.target.value })} /></Field>
        </div>
        <Field label="The day we got together" help="Used for the days-together counter, monthsaries and anniversaries."><DateInput type="date" value={names.startDate || ''} onChange={(e) => setNames({ ...names, startDate: e.target.value })} /></Field>
        <Field label="Currency symbol" help="Used for money everywhere in the app: goals, savings jars, split bills and trip budgets."><input value={names.currency} maxLength={3} style={{ width: 80 }} onChange={(e) => setNames({ ...names, currency: e.target.value })} /></Field>
        <hr className="sep" />
        <p className="small muted" style={{ marginBottom: 12 }}>Long distance? Set where each of you is, and Home shows both clocks and a countdown to your next meet-up. If you're in the same place, leave these as they are.</p>
        <div className="two">
          {['tz1', 'tz2'].map((k, i) => (
            <Field key={k} label={`${i ? names.name2 : names.name1}'s time zone`}>
              <select value={names[k]} onChange={(e) => setNames({ ...names, [k]: e.target.value })}>
                <option value="">Not set</option>
                {zones.map((z) => <option key={z} value={z}>{z.replace(/_/g, ' ')}</option>)}
              </select>
            </Field>
          ))}
        </div>
        <Field label="Next time we see each other" help="Home counts down the days to this date. Only shown when your time zones are different."><DateInput type="date" value={names.nextMeet} onChange={(e) => setNames({ ...names, nextMeet: e.target.value })} /></Field>
        <button className="btn" onClick={saveNames}>Save changes</button>
      </div>

      <LocationSettings />

      <section className="section">
        <div className="section-head"><h2>Notifications</h2></div>
        <div className="panel"><Notifications /></div>
      </section>

      <section className="section">
        <div className="section-head"><h2>This phone</h2></div>
        <div className="panel">
          <p className="small" style={{ marginBottom: 12 }}>Signed in as <b className={`p${meSlot}`} style={{ color: 'var(--p)' }}>{me}</b></p>
          <div className="row" style={{ flexWrap: 'wrap' }}>
            <button className="btn ghost sm" onClick={() => refresh({ full: true })} disabled={!isCloud || syncing}>{syncing ? 'Syncing…' : 'Sync now'}</button>
            <button className="btn danger sm" onClick={signOut}><Icon name="logout" />Lock</button>
          </div>
          <p className="tiny muted" style={{ marginTop: 10 }}>Wrong person? Lock, then enter the PIN and pick the right name.</p>
        </div>
      </section>

      {isCloud && (
        <section className="section">
          <div className="section-head"><h2>Change PIN</h2></div>
          <div className="panel row">
            <input className="input grow" inputMode="numeric" maxLength={6} value={pin} onChange={(e) => setPin(e.target.value.replace(/\D/g, ''))} placeholder="New 6-digit PIN" aria-label="New PIN" />
            <button className="btn" onClick={changePin} disabled={pin.length !== 6}>Change</button>
          </div>
        </section>
      )}

      <section className="section">
        <div className="section-head"><h2>Backup</h2></div>
        <div className="panel">
          <p className="small muted" style={{ marginBottom: 12 }}>Download everything as a file, or restore from one. Photos stay in the cloud and are not included.</p>
          <div className="row" style={{ flexWrap: 'wrap' }}>
            <button className="btn soft sm" onClick={exportData}><Icon name="download" />Download backup</button>
            <button className="btn soft sm" onClick={() => file.current.click()}><Icon name="upload" />Restore backup</button>
            <input ref={file} type="file" accept="application/json" hidden onChange={importData} />
          </div>
          <p className="tiny muted" style={{ marginTop: 10 }}>{items.length} items stored</p>
          {isCloud && <CloudBackups />}
        </div>
      </section>

      <RecentlyDeleted />
    </>
  )
}

function LocationSettings() {
  const { settings, saveSettings, meSlot, partner, list, add, remove } = useStore()
  const toast = useToast()
  const key = `shareLoc${meSlot}`
  const on = !!settings[key]
  const toggle = async () => {
    if (on) { await saveSettings({ [key]: false }); return toast('Location sharing is off') }
    const spot = await currentSpot()
    const perm = spot.error === 'denied' ? await locationPermission() : undefined
    noteLocation(spot, perm)
    if (spot.error === 'denied') return toast(locationError(spot.error, perm), 'err')
    await saveSettings({ [key]: true })
    if (spot.error) return toast("Location sharing is on. Gavvy will try again next time you open it.")
    await recordLocationPing(spot, { list, add, remove, meSlot })
    toast('Location updated')
  }
  return (
    <section className="section" id="location">
      <div className="section-head"><h2>Location</h2></div>
      <div className="panel">
        <label className="row" style={{ justifyContent: 'space-between' }}>
          <span><b>Share my location with {partner}</b><Help label="How location sharing works">Your spot updates each time you open Gavvy, at most every 10 minutes. It does not update while the app is closed. Only the two of you can see it, and only the last 30 spots are kept.</Help></span>
          <input type="checkbox" checked={on} onChange={toggle} />
        </label>
        <p className="small muted" style={{ marginTop: 10 }}>Add places like home or the studio on the <Link to="/places">Places</Link> page to see "at Home" instead of just a distance.</p>
        <LocationCheck />
      </div>
    </section>
  )
}

// Opens a page of Gavvy in Safari, even from the Home Screen app (iOS 17+)
const safariLink = (path) => `x-safari-https://${location.host}${path}`

function LocationCheck() {
  const { settings, list, add, remove, meSlot } = useStore()
  const sharing = !!settings[`shareLoc${meSlot}`]
  const locationAccess = useRef(null)
  locationAccess.current = { sharing, list, add, remove, meSlot }
  const [res, setRes] = useState(null)
  const [reloaded] = useState(() => { try { const v = sessionStorage.getItem('gavvy-loc-retry'); sessionStorage.removeItem('gavvy-loc-retry'); return !!v } catch { return false } })
  const [busy, setBusy] = useState(false)
  const [placeId, setPlaceId] = useState('')
  const [manualSaved, setManualSaved] = useState(false)
  const places = list('place').filter(({ data }) => Number.isFinite(data.lat) && Number.isFinite(data.lng))
  const sharePlace = async () => {
    const place = places.find((p) => p.id === placeId)
    const access = locationAccess.current
    if (!place || !access.sharing || access.meSlot !== meSlot) return
    const { lat, lng, name } = place.data
    setBusy(true)
    try {
      await recordLocationPing({ lat, lng, manual: true, placeName: name }, access)
      setManualSaved(true)
    } finally {
      setBusy(false)
    }
  }
  const test = async () => {
    setBusy(true)
    setManualSaved(false)
    try {
      // Request location directly from the tap before checking permission status.
      const spot = await currentSpot({ fresh: true })
      const perm = await locationPermission()
      noteLocation(spot, perm)
      const access = locationAccess.current
      const shared = !spot.error && sharing && access.sharing && access.meSlot === meSlot
      if (shared) await recordLocationPing(spot, access)
      setRes({ perm, shared, ...spot })
    } catch (error) {
      setRes({ error: 'unavailable', detail: error.message, perm: 'unknown' })
    } finally {
      setBusy(false)
    }
  }
  const failed = res?.error
  const stuck = pageStuck(res, res?.perm)
  const homeApp = isHomeScreenApp()
  const reload = () => { history.replaceState(history.state, '', '/settings#location'); retryAfterReload() }
  return (
    <div className="loc-check">
      {reloaded && !res && <p className="small">Reloaded. Tap Test now, and Allow if the iPhone asks.</p>}
      <button className={`btn ${reloaded && !res ? '' : 'ghost'} sm`} onClick={test} disabled={busy}><Icon name="pin" />{busy ? 'Checking…' : sharing ? 'Test & share my location' : 'Test my location'}</button>
      {res && !failed && <p className="small" style={{ color: 'var(--ok, #7fc79a)' }}>{res.shared ? 'Location updated.' : 'Location test passed.'} Found you within about {res.acc} m.</p>}
      {failed && (
        <div className="loc-fix">
          <p className="small"><b>{stuck && homeApp ? 'The Home Screen app is blocked from location.' : stuck ? 'Safari blocked location for this visit.' : res.error === 'denied' ? 'The iPhone refused location.' : "Couldn't get a location fix."}</b> <span className="muted">({res.detail || res.error}{res.perm !== 'unknown' ? `, permission: ${res.perm}` : ''})</span></p>
          {res.error === 'denied' && homeApp ? (
            <>
              <p className="small">iOS refused this request. Close Gavvy from the app switcher and reopen it, or open it in Safari to share a GPS reading.</p>
              <button className="btn ghost sm" onClick={reload}>Reload &amp; try again</button>{' '}
              <a className="btn sm" href={safariLink('/settings#location')}><Icon name="pin" />Open Gavvy in Safari</a>
              <p className="tiny muted">In Safari, sign in as yourself if asked, then tap Test &amp; share my location. This uses the location sharing setting above.</p>
              {sharing && (places.length ? (
                <div className="row" style={{ flexWrap: 'wrap', marginTop: 8 }}>
                  <select aria-label="Saved place" value={placeId} onChange={(e) => { setPlaceId(e.target.value); setManualSaved(false) }}>
                    <option value="">Choose a saved place</option>
                    {places.map((p) => <option key={p.id} value={p.id}>{p.data.name}</option>)}
                  </select>
                  <button className="btn ghost sm" onClick={sharePlace} disabled={!placeId || busy}>Share this place</button>
                  {manualSaved && <span className="small" role="status">Place shared manually.</span>}
                </div>
              ) : <p className="tiny muted"><Link to="/places">Add a saved place</Link> to share it manually from the Home Screen app.</p>)}
              <details className="small" style={{ marginTop: 8 }}>
                <summary>Other things to try</summary>
                <ol>
                  <li><b>Settings → Privacy & Security → Location Services → Safari Websites</b>: set to <b>While Using the App</b> and turn <b>Precise Location</b> on.</li>
                  <li><b>Settings → General → Transfer or Reset iPhone → Reset → Reset Location & Privacy</b>, then open the Home Screen app and tap Test. (This also resets other apps' location choices.)</li>
                </ol>
              </details>
            </>
          ) : stuck ? (
            <>
              <p className="small">Safari refused the request even though it reported permission as granted. Reload and try again.</p>
              <button className="btn sm" onClick={reload}>Reload &amp; try again</button>
            </>
          ) : res.error === 'denied' ? (
            <ol className="small">
              <li><b>Settings → Apps → Safari</b>, scroll down to <b>Location</b> (under “Settings for Websites”). Set it to <b>Ask</b> or <b>Allow</b>. If Gavvy is listed below it as Deny, change that too.</li>
              <li>If you open Gavvy from the Home Screen: open the Gavvy website in <b>Safari</b>, tap the <b>aA</b> or page-menu button → <b>Website Settings</b> → <b>Location</b> → <b>Allow</b>.</li>
              <li><b>Settings → Privacy & Security → Location Services</b> is on, and <b>Safari Websites</b> is “While Using the App”.</li>
              <li>Close Gavvy fully (swipe it away), open it again, and tap Test. If the iPhone asks, tap <b>Allow</b>.</li>
            </ol>
          ) : <p className="small muted">Try again near a window, or check that Wi-Fi is on (it helps find you indoors).</p>}
        </div>
      )}
    </div>
  )
}

// Weekly copies saved automatically by the morning job (api/daily.js).
// Restoring only brings back what's missing now; nothing newer is replaced.
function CloudBackups() {
  const { items, importItems, partner } = useStore()
  const toast = useToast()
  const [list, setList] = useState(null)
  const [busy, setBusy] = useState('')
  const [asking, setAsking] = useState(null) // { name, missing: rows }
  const load = async () => {
    const { data, error } = await supabase.storage.from('photos').list('backups', { limit: 100, sortBy: { column: 'name', order: 'desc' } })
    setList(error ? [] : (data || []).filter((f) => f.name.endsWith('.json')).sort((a, b) => b.name.localeCompare(a.name)))
  }
  useEffect(() => { load() }, [])
  const read = async (name) => {
    const { data, error } = await supabase.storage.from('photos').download(`backups/${name}`)
    if (error) throw error
    return (JSON.parse(await data.text()).items || []).filter((r) => r.id && r.kind && r.data)
  }
  const check = async (name) => {
    setBusy(name)
    try {
      const have = new Set(items.map((x) => x.id))
      const missing = (await read(name)).filter((r) => !have.has(r.id) && r.kind !== 'push-sub' && r.kind !== 'trash')
      if (!missing.length) toast('Nothing is missing compared to that backup')
      else setAsking({ name, missing })
    } catch (e) { toast(`Could not open that backup: ${e.message}`, 'err') }
    setBusy('')
  }
  const restore = async () => {
    setBusy(asking.name)
    try {
      await importItems(asking.missing)
      toast(`Brought back ${asking.missing.length} item${asking.missing.length === 1 ? '' : 's'}`)
      setAsking(null)
    } catch (error) {
      toast(`Restore failed: ${error.message}`, 'err')
    } finally {
      setBusy('')
    }
  }
  const backupNow = async () => {
    setBusy('now')
    const day = new Date().toLocaleDateString('en-CA')
    const body = JSON.stringify({ app: 'gavvy', version: 3, exportedAt: new Date().toISOString(), items: items.filter((x) => x.kind !== 'push-sub') })
    const { error } = await supabase.storage.from('photos').upload(`backups/${day}.json`, new Blob([body], { type: 'application/json' }), { contentType: 'application/json' })
    if (error && !/exist|duplicate/i.test(error.message)) toast(`Backup failed: ${error.message}`, 'err')
    else { toast(error ? 'Already backed up today' : 'Backed up'); load() }
    setBusy('')
  }
  const label = (name) => new Date(`${name.slice(0, 10)}T12:00:00`).toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' })
  return (
    <div className="backups">
      <hr className="sep" />
      <p className="small muted" style={{ marginBottom: 10 }}>A copy is also saved automatically once a week, for both you and {partner || 'your partner'}. The last 8 weeks are kept. Restoring only brings back things that are missing now; nothing newer is replaced.</p>
      {list === null ? <p className="tiny muted">Loading backups…</p>
        : !list.length ? <p className="tiny muted">No weekly backups yet. The first one is saved tomorrow morning.</p>
        : (
          <div className="rows">
            {list.map((f) => (
              <div key={f.name} className="rowi">
                <span className="grow" style={{ minWidth: 0 }}>
                  <span className="t">{label(f.name)}</span>
                  {f.metadata?.size ? <span className="s">{Math.max(1, Math.round(f.metadata.size / 1024))} KB</span> : null}
                </span>
                {asking?.name === f.name
                  ? <button className="btn sm" onClick={restore} disabled={!!busy}>Bring back {asking.missing.length}</button>
                  : <button className="btn ghost sm" onClick={() => check(f.name)} disabled={!!busy}>{busy === f.name ? 'Checking…' : 'Restore'}</button>}
              </div>
            ))}
          </div>
        )}
      <button className="btn soft sm" style={{ marginTop: 10 }} onClick={backupNow} disabled={!!busy}><Icon name="upload" />{busy === 'now' ? 'Backing up…' : 'Back up now'}</button>
    </div>
  )
}

// Things deleted in the last 30 days, grouped by the delete that removed
// them (a jar and its entries come back together).
const KIND_LABEL = { cam: 'Gavvy Cam photo', campreset: 'Gavvy Cam preset', jar: 'Jar', 'jar-entry': 'Jar entry', locket: 'Locket photo', doodle: 'Doodle', question: 'Answer', budget: 'Expense', expense: 'Expense', cycle: 'Cycle log', mood: 'Mood' }
const describe = (row) => {
  const src = SOURCES.find((s) => s.kind === row.kind)
  const d = row.data || {}
  const title = (src && src.title(d)) || d.title || d.text || d.name || d.body || ''
  return { label: src?.label || (d.video && 'Gavvy Cam video') || KIND_LABEL[row.kind] || row.kind.replace(/[-_]/g, ' ').replace(/^./, (c) => c.toUpperCase()), title: String(title).slice(0, 80) }
}
function RecentlyDeleted() {
  const { list, putBack, purge, nameOf } = useStore()
  const toast = useToast()
  const [all, setAll] = useState(false)
  const groups = {}
  for (const t of list('trash')) (groups[t.data.group] ||= []).push(t)
  const rows = Object.entries(groups)
    .map(([group, ts]) => ({ group, at: ts[0].data.at, by: ts[0].data.by, rows: ts.map((t) => t.data.row).filter(Boolean) }))
    .filter((g) => g.rows.length)
    .sort((a, b) => b.at.localeCompare(a.at))
  if (!rows.length) return null
  const daysLeft = (at) => Math.max(1, 30 - Math.floor((Date.now() - Date.parse(at)) / 864e5))
  const shown = all ? rows : rows.slice(0, 5)
  return (
    <section className="section" id="deleted">
      <div className="section-head">
        <h2>Recently deleted</h2>
        <button className="btn danger sm" onClick={() => {
          if (!window.confirm(`Delete all ${rows.length} for good? Photos included. This can't be undone.`)) return
          const n = purge(rows.map((g) => g.group)); toast(`Deleted ${n} for good`)
        }}>Delete all</button>
      </div>
      <p className="small muted" style={{ marginBottom: 12 }}>Kept for 30 days, photos included, then cleared for good.</p>
      <div className="rows">
        {shown.map((g) => {
          const main = g.rows.find((r) => r.data?.photo) || g.rows[0]
          const { label, title } = describe(main)
          const photo = main.data?.photo || (main.data?.video && main.data.view)
          return (
            <div key={g.group} className="rowi">
              {photo && <Photo path={photo} thumb className="trash-thumb" />}
              <span className="grow" style={{ minWidth: 0 }}>
                <span className="t" style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{title || label}{g.rows.length > 1 ? ` + ${g.rows.length - 1} more` : ''}</span>
                <span className="s">{label} · {g.by ? `by ${nameOf(g.by)} · ` : ''}{daysLeft(g.at)} day{daysLeft(g.at) === 1 ? '' : 's'} left</span>
              </span>
              <button className="btn ghost sm" onClick={() => { const n = putBack(g.group); toast(n ? 'Put back' : 'Already back') }}>Put back</button>
              <button className="icon-btn trash-del" aria-label={`Delete ${title || label} for good`} onClick={() => {
                if (!window.confirm(`Delete "${title || label}" for good? This can't be undone.`)) return
                purge([g.group]); toast('Deleted for good')
              }}><Icon name="trash" /></button>
            </div>
          )
        })}
      </div>
      {rows.length > 5 && <button className="btn ghost sm" style={{ marginTop: 10 }} onClick={() => setAll(!all)}>{all ? 'Show less' : `Show all ${rows.length}`}</button>}
    </section>
  )
}
