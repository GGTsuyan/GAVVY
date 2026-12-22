// Settings > Backup: how much of the storage is used, and every photo and shared video as zip files.
// A zip is made first and saved with a tap of its own, because making it takes longer than a tap counts for.
import { useEffect, useMemo, useRef, useState } from 'react'
import { useStore } from '../lib/store'
import { isCloud, signedIn } from '../lib/supabase'
import { listStored, photoBlob } from '../lib/photos'
import { FREE_BYTES, filesToSave, mb, splitParts, storedFiles } from '../lib/photoBackup'
import { useVideos } from '../lib/camvideos'
import { toISO } from '../lib/dates'
import { Icon, Sheet, useToast } from './ui'

export const backupFile = (items) => new Blob([JSON.stringify({ app: 'gavvy', version: 3, exportedAt: new Date().toISOString(), items }, null, 2)], { type: 'application/json' })
const count = (n, one, many) => `${n.toLocaleString()} ${n === 1 ? one : many}`

export function PhotoBackup() {
  const [stored, setStored] = useState(null) // { sizes, bytes }, or 'failed'
  const [open, setOpen] = useState(false)
  useEffect(() => {
    if (!isCloud) return
    let alive = true
    storedFiles(listStored).then((s) => alive && setStored(s), () => alive && setStored('failed'))
    return () => { alive = false }
  }, [])
  const used = stored?.bytes, pct = Math.min(100, used / FREE_BYTES * 100)
  return (
    <div className="pb">
      <h3 className="pb-title">Photos and videos</h3>
      {isCloud && (
        <>
          <div className="row small pb-used"><span className="grow">Storage used</span><b>{used === undefined ? (stored ? 'Couldn’t check' : 'Checking…') : `${mb(used)} of ${mb(FREE_BYTES)}`}</b></div>
          <div className="progress"><i style={{ width: `${pct || 0}%`, background: pct >= 80 ? 'var(--danger)' : undefined }} /></div>
          {pct >= 80 && <p className="small pb-warn" role="status">{pct >= 100 ? 'The storage is full, so new photos may not be sent.' : 'The storage is almost full.'} Download your photos and videos first, then delete ones you don’t need in Gavvy. Deleted ones leave after 30 days.</p>}
        </>
      )}
      <button type="button" className="btn soft sm pb-open" onClick={() => setOpen(true)}><Icon name="download" />Download photos and videos</button>
      {open && <Download sizes={stored?.sizes} onClose={() => setOpen(false)} />}
    </div>
  )
}

function Download({ sizes, onClose }) {
  const { items, meSlot } = useStore()
  const toast = useToast()
  const videos = useVideos(meSlot)
  // As it was when the sheet opened: a new photo in the meantime doesn't change the parts
  const [start] = useState(() => ({ items, files: filesToSave(items), day: toISO(new Date()) }))
  const all = useMemo(() => splitParts(start.files, sizes), [start, sizes])
  const total = all.reduce((n, p) => n + p.bytes, 0)
  const [parts, setParts] = useState([]) // set when it starts
  const [at, setAt] = useState(-1) // the part being made or saved; -1 = not started
  const [done, setDone] = useState(0) // files in this part
  const [zip, setZip] = useState(null)
  const [stuck, setStuck] = useState('') // why it stopped
  const [missed, setMissed] = useState([])
  const [saving, setSaving] = useState(false)
  const stop = useRef(null)
  const photos = start.files.filter((f) => !f.edits && !f.path.endsWith('.mp4')).length, clips = start.files.filter((f) => f.path.endsWith('.mp4')).length
  const mine = videos?.length || 0
  useEffect(() => () => stop.current?.abort(), [])

  const make = async (list, i) => {
    stop.current?.abort()
    const { signal } = stop.current = new AbortController()
    setParts(list); setAt(i); setDone(0); setZip(null); setStuck('')
    try {
      const { makeZip } = await import('../lib/makeZip')
      const made = await makeZip({ files: list[i].files, extra: i === 0 ? [[`gavvy-backup-${start.day}.json`, backupFile(start.items)]] : [], load: photoBlob, signedIn: isCloud ? signedIn : undefined, signal, onProgress: setDone })
      if (signal.aborted) return
      if (made.missed.length) setMissed((m) => [...m, ...made.missed])
      setZip(made.zip)
    } catch (e) { if (!signal.aborted) setStuck(e?.message || 'Something went wrong.') }
  }
  const finished = at >= 0 && at >= parts.length
  const next = () => { setZip(null); if (at + 1 < parts.length) make(parts, at + 1); else setAt(parts.length) }
  const save = async () => {
    setSaving(true)
    try {
      const { saveToPhone } = await import('../lib/retro')
      await saveToPhone(zip, new Date(), `gavvy-photos-${start.day}${parts.length > 1 ? `-part-${at + 1}-of-${parts.length}` : ''}.zip`)
      next()
    } catch (e) {
      if (e?.name !== 'AbortError') toast(e?.name === 'NotAllowedError' ? 'Tap Save again' : `Couldn't save: ${e?.message || e}`, 'err')
    } finally { setSaving(false) }
  }
  const retry = () => { const list = splitParts(missed, sizes); setMissed([]); make(list, 0) }
  const pct = at >= 0 && !finished ? Math.floor(done / parts[at].files.length * 100) : 0
  const nth = parts.length > 1 ? `Part ${at + 1} of ${parts.length}` : 'Your file'

  return (
    <Sheet title="Download photos and videos" onClose={onClose}>
      {!start.files.length ? <p className="small muted">There are no photos or videos in Gavvy yet.</p> : at < 0 ? (
        <>
          <p>{count(photos, 'photo', 'photos')}{clips ? ` and ${count(clips, 'shared video', 'shared videos')}` : ''}, about {mb(total)}{all.length > 1 ? `, in ${all.length} parts` : ''}.</p>
          <p className="small muted pb-gap">You get zip files to keep in Files, on a computer or in another cloud. Gavvy Cam photos are in there twice: finished, and the original. Your words and dates are in there too.</p>
          {mine > 0 && <p className="small pb-warn">{count(mine, 'video is', 'videos are')} only on this phone and not included. Save {mine === 1 ? 'it' : 'them'} from the Gavvy Cam gallery.</p>}
          <p className="small muted pb-gap">Best on Wi-Fi. Keep Gavvy open while it works.</p>
          <button type="button" className="btn block" onClick={() => make(all, 0)}><Icon name="download" />Start</button>
        </>
      ) : finished ? (
        <>
          <p>{missed.length ? 'Almost everything is saved.' : 'All done. Everything is saved.'}</p>
          {missed.length > 0 && (
            <>
              <p className="small pb-warn">{count(missed.length, 'file', 'files')} couldn’t be downloaded:</p>
              <ul className="pb-missed small muted">{missed.map((f) => <li key={f.name}>{f.name}</li>)}</ul>
              <button type="button" className="btn soft block" onClick={retry}><Icon name="reset" />Try {missed.length === 1 ? 'it' : 'those'} again</button>
            </>
          )}
          <button type="button" className="btn block" style={{ marginTop: 10 }} onClick={onClose}>Close</button>
        </>
      ) : (
        <div aria-live="polite">
          <p>{stuck ? `${nth} stopped. ${stuck}` : zip ? `${nth} is ready, ${mb(zip.size)}.` : `${nth}: ${done} of ${parts[at].files.length}`}</p>
          <div className="progress pb-bar" role="progressbar" aria-label={nth} aria-valuemin={0} aria-valuemax={100} aria-valuenow={zip ? 100 : pct}><i style={{ width: `${zip ? 100 : pct}%` }} /></div>
          {stuck ? <button type="button" className="btn block" onClick={() => make(parts, at)}><Icon name="reset" />Try again</button>
            : <button type="button" className="btn block" onClick={save} disabled={!zip || saving}><Icon name="download" />{zip ? 'Save' : 'Getting it ready…'}</button>}
          <button type="button" className="btn ghost block" style={{ marginTop: 10 }} onClick={onClose}>Cancel</button>
        </div>
      )}
    </Sheet>
  )
}
