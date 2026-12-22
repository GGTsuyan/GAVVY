// The photos of a memory while it's being edited: a strip to put them in order, and choosing some from Gavvy Cam.
import { useEffect, useRef, useState } from 'react'
import { MOST, moveEntry } from '../lib/album'
import { sourceOf, useSharedVideos, useShots } from '../lib/camshots'
import { fmt, toISO } from '../lib/dates'
import { compressImage, usePhoto } from '../lib/photos'
import { renderFinal } from '../lib/retro'
import { timeText } from '../lib/videoTrack'
import { Icon, Photo, useBackClose, useToast } from './ui'

// A new photo: the file itself goes up when the memory is saved, a smaller copy is for looking at.
// (Showing 20 photos straight from an iPhone's camera at once would take more memory than Safari allows.)
let made = 0
export async function newEntry(file) {
  const small = await compressImage(file, 1200, 0.85)
  return { key: `new${++made}`, file, preview: URL.createObjectURL(small) }
}
export const savedEntry = (e) => ({ ...e, key: e.photo || e.video })

// A picture to show for it: useEntryUrl for one, EntryThumb in a list
export function useEntryUrl(entry, thumb) {
  const url = usePhoto(entry?.preview ? null : entry?.photo || entry?.view, thumb)
  return entry?.preview || url
}
function EntryThumb({ entry }) {
  const url = useEntryUrl(entry, true)
  return (
    <>
      {url ? <img src={url} alt="" draggable={false} /> : <span className="al-wait" />}
      {entry.video && <span className="rc-tile-time" aria-hidden="true"><Icon name="play" />{timeText(entry.dur)}</span>}
    </>
  )
}
const what = (e, i) => `${e.video ? 'Video' : 'Photo'} ${i + 1}`

export function AlbumStrip({ entries, onChange, onAdd, onGallery }) {
  const [at, setAt] = useState(null) // key of the chosen one
  const i = entries.findIndex((e) => e.key === at), e = entries[i]
  const full = entries.length >= MOST
  const cover = entries.findIndex((x) => !x.video)
  const move = (to) => onChange(moveEntry(entries, i, to))
  return (
    <div className="al">
      {entries.length > 1 && (
        <div className="al-strip" role="group" aria-label="Photos in this memory" data-no-drag>
          {entries.map((x, n) => (
            <button key={x.key} type="button" className={x.key === at ? 'on' : ''} aria-pressed={x.key === at} aria-label={`${what(x, n)}${n === Math.max(0, cover) ? ', cover' : ''}`} onClick={() => setAt(x.key === at ? null : x.key)}>
              <EntryThumb entry={x} />
              {n === Math.max(0, cover) && <span className="al-cover">Cover</span>}
            </button>
          ))}
        </div>
      )}
      {e && entries.length > 1 && (
        <div className="al-tools">
          <button type="button" className="icon-btn" onClick={() => move(i - 1)} disabled={i === 0} aria-label={`Move ${what(e, i)} earlier`}><Icon name="left" /></button>
          <button type="button" className="icon-btn" onClick={() => move(i + 1)} disabled={i === entries.length - 1} aria-label={`Move ${what(e, i)} later`}><Icon name="right" /></button>
          <button type="button" className="link" onClick={() => move(0)} disabled={Boolean(e.video) || i === cover}>Make cover</button>
          <button type="button" className="link al-remove" onClick={() => { setAt(null); onChange(entries.filter((x) => x !== e)) }}>Remove</button>
        </div>
      )}
      <div className="al-add">
        <button type="button" className="btn soft sm" onClick={onAdd} disabled={full}><Icon name="img-add" />{entries.length ? 'Add more' : 'Photos'}</button>
        <button type="button" className="btn soft sm" onClick={onGallery} disabled={full}><Icon name="camera" />From Gavvy Cam</button>
        {entries.length === 1 && <button type="button" className="link al-remove" onClick={() => onChange([])}>Remove</button>}
      </div>
      {entries.length > 1 && <p className="small muted">{full ? `That’s the most one memory can hold (${MOST}).` : 'Tap one to move or remove it.'}</p>}
    </div>
  )
}

// Choosing from the shared gallery. Photos are added with their look, as a new photo of the memory's own;
// videos are the copy that's already shared.
export function CamPicker({ have, onPick, onClose }) {
  const shots = useShots(), videos = useSharedVideos()
  const toast = useToast()
  const [chosen, setChosen] = useState([]) // ids
  const [busy, setBusy] = useState('')
  const root = useRef(null), gone = useRef(false)
  const close = useRef(onClose)
  close.current = onClose
  useBackClose(() => close.current())
  useEffect(() => {
    // Escape goes back to the memory, it doesn't close that too
    const key = (e) => { if (e.key === 'Escape') { e.stopImmediatePropagation(); close.current() } }
    window.addEventListener('keydown', key, true)
    root.current?.focus({ preventScroll: true })
    return () => { gone.current = true; window.removeEventListener('keydown', key, true) }
  }, [])
  const used = new Set(have.map((e) => e.video).filter(Boolean))
  const all = [...shots, ...videos.filter((v) => !used.has(v.video))].sort((a, b) => b.at - a.at)
  const room = MOST - have.length - chosen.length
  const toggle = (id) => setChosen((c) => (c.includes(id) ? c.filter((x) => x !== id) : room > 0 ? [...c, id] : c))
  const add = async () => {
    const got = []
    let lost = 0
    for (const [n, id] of chosen.entries()) {
      setBusy(chosen.length > 1 ? `Getting ${n + 1} of ${chosen.length} ready…` : 'Getting it ready…')
      const it = all.find((x) => x.id === id)
      if (!it) continue
      if (it.video) { got.push(savedEntry({ video: it.video, view: it.view, dur: it.dur, w: it.w, h: it.h })); continue }
      try {
        const date = new Date(it.date)
        got.push(await newEntry(new File([await renderFinal(await sourceOf(it), it.edits, date)], 'gavvy-cam.jpg', { type: 'image/jpeg' })))
      } catch { lost++ }
      if (gone.current) return
    }
    if (lost) toast(`${lost === 1 ? 'One photo' : `${lost} photos`} couldn’t be opened. Check your internet`, 'err')
    if (got.length) onPick(got); else setBusy('')
  }
  return (
    <div className="al-pick" ref={root} tabIndex={-1} aria-label="Choose from Gavvy Cam" role="group">
      <button type="button" className="link al-back" onClick={onClose}><Icon name="left" />Back to the memory</button>
      {all.length ? (
        <div className="al-scroll"><div className="rc-grid al-grid">
          {all.map((s) => {
            const n = chosen.indexOf(s.id)
            return (
              <button key={s.id} type="button" className={n < 0 ? '' : 'on'} aria-pressed={n >= 0} disabled={Boolean(busy) || (n < 0 && room <= 0)} onClick={() => toggle(s.id)} aria-label={`${s.video ? 'Video' : 'Photo'} from ${fmt(toISO(new Date(s.date)))}`}>
                <Photo path={s.view} thumb />
                {s.video && <span className="rc-tile-time" aria-hidden="true"><Icon name="play" />{timeText(s.dur)}</span>}
                {n >= 0 && <span className="al-n" aria-hidden="true">{n + 1}</span>}
              </button>
            )
          })}
        </div></div>
      ) : <p className="small muted al-none">There’s nothing in the Gavvy Cam gallery yet.</p>}
      <p className="small muted">Videos show up here after you share them in the gallery.</p>
      <button type="button" className="btn block" onClick={add} disabled={!chosen.length || Boolean(busy)}>{busy || (chosen.length ? `Add ${chosen.length}` : 'Choose some')}</button>
    </div>
  )
}
