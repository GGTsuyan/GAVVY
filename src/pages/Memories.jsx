import { useEffect, useMemo, useRef, useState } from 'react'
import { useStore } from '../lib/store'
import { fmt, toISO, todayISO } from '../lib/dates'
import { deletePhoto, uploadPhoto, usePhoto } from '../lib/photos'
import { currentSpot, geocode, locationError, locationPermission, reverseGeocode } from '../lib/geo'
import { Moth } from '../components/sigils'
import { DeleteButton, Empty, Fab, Field, Icon, PageHead, Photo, Sheet, Who, useForm, useToast, useNewParam } from '../components/ui'

const CATS = ['Dates', 'Trips', 'Firsts', 'Everyday', 'Special']
const monthLabel = (k) => (k === 'undated' ? 'Undated' : new Date(`${k}-01T12:00:00`).toLocaleDateString(undefined, { month: 'long', year: 'numeric' }))

export default function Memories() {
  const { list, nameOf } = useStore()
  const [cat, setCat] = useState('All')
  const [editing, setEditing] = useState(null) // item or 'new'
  const [viewing, setViewing] = useState(null)
  const [info, setInfo] = useState(false)
  useNewParam(() => setEditing('new'))
  const all = useMemo(() => [...list('memory')].sort((a, b) => (b.data.date || '').localeCompare(a.data.date || '')), [list])
  const shown = cat === 'All' ? all : all.filter((m) => m.data.category === cat)
  const groups = useMemo(() => {
    const g = new Map()
    for (const m of shown) { const k = (m.data.date || '').slice(0, 7) || 'undated'; if (!g.has(k)) g.set(k, []); g.get(k).push(m) }
    return [...g.entries()]
  }, [shown])

  return (
    <>
      <PageHead title="Memories" sub={all.length ? `${all.length} ${all.length === 1 ? 'moment' : 'moments'} kept` : 'Our moments, kept safe'} />
      {all.length > 0 && (
        <div className="seg" role="tablist">
          {['All', ...CATS].map((c) => <button key={c} className={cat === c ? 'on' : ''} onClick={() => setCat(c)} role="tab" aria-selected={cat === c}>{c}</button>)}
        </div>
      )}
      {shown.length === 0 ? (
        <Empty title={all.length ? `No ${cat.toLowerCase()} memories yet` : 'Start your album'} text="Add a photo and a few words about the moment." action={<button className="btn" onClick={() => setEditing('new')}><Icon name="plus" />Add memory</button>} />
      ) : (
        groups.map(([key, items]) => (
          <section key={key} className="mem-group">
            <div className="mem-month"><span className="eyebrow">{monthLabel(key)}</span><span className="rule" /><span className="eyebrow">{items.length}</span></div>
            <div className="board">
              {items.map((m) => (
                <button key={m.id} className={`mem ${m.data.photo ? '' : 'text'}`} onClick={() => { setViewing(m); setInfo(!m.data.photo) }}>
                  <Photo path={m.data.photo} alt={m.data.title} className="img" fallback={<span className="img blank"><Moth size={40} /></span>} />
                  <span className="mem-cap">
                    <span className="cap">{m.data.title}</span>
                    <span className="dt">{fmt(m.data.date)}{m.data.location ? ` · ${m.data.location}` : ''}</span>
                  </span>
                </button>
              ))}
            </div>
          </section>
        ))
      )}
      <Fab label="Add memory" onClick={() => setEditing('new')} />
      {viewing && !info && <Lightbox items={shown.filter((x) => x.data.photo)} start={viewing} onClose={() => setViewing(null)} onInfo={(m) => { setViewing(m); setInfo(true) }} />}
      {viewing && info && <Detail item={viewing} nameOf={nameOf} onClose={() => { setInfo(false); setViewing(null) }} onEdit={() => { setEditing(viewing); setViewing(null); setInfo(false) }} />}
      {editing && <Editor item={editing === 'new' ? null : editing} onClose={() => setEditing(null)} />}
    </>
  )
}

// Full-screen photo viewer: swipe or use arrow keys to move between memories.
// The previous, current and next photos sit side by side on one track that
// follows the finger 1:1, then glides to the next photo on release.
const SLIDE_MS = 260
export function Lightbox({ items, start, onClose, onInfo, caption }) {
  const [i, setI] = useState(() => Math.max(0, items.findIndex((m) => m.id === start.id)))
  const [dx, setDx] = useState(0)
  const [anim, setAnim] = useState(false)
  const stage = useRef(null)
  const touch = useRef(null)
  const busy = useRef(false)
  const m = items[i]
  const width = () => stage.current?.clientWidth || window.innerWidth

  // Glide one photo over (d = 1 next, -1 previous), or back to centre (d = 0)
  const slide = (d) => {
    if (busy.current) return
    const target = i + d
    if (d && (target < 0 || target >= items.length)) d = 0
    busy.current = true
    setAnim(true)
    setDx(-d * width())
    setTimeout(() => {
      // Swap index and reset the offset in the same frame, with no transition
      setAnim(false)
      if (d) setI(target)
      setDx(0)
      busy.current = false
    }, SLIDE_MS)
  }
  const slideRef = useRef(slide)
  slideRef.current = slide

  useEffect(() => {
    const onKey = (e) => { if (e.key === 'Escape') onClose(); if (e.key === 'ArrowRight') slideRef.current(1); if (e.key === 'ArrowLeft') slideRef.current(-1) }
    document.addEventListener('keydown', onKey)
    const prev = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => { document.removeEventListener('keydown', onKey); document.body.style.overflow = prev }
  }, [onClose])
  if (!m) return null

  const onStart = (e) => {
    if (busy.current || e.touches.length > 1) { touch.current = null; return }
    const t = e.touches[0]
    touch.current = { x: t.clientX, y: t.clientY, t: performance.now(), axis: null, dx: 0, dy: 0 }
  }
  const onMove = (e) => {
    const s = touch.current
    if (!s) return
    const t = e.touches[0]
    s.dx = t.clientX - s.x
    s.dy = t.clientY - s.y
    if (!s.axis && Math.hypot(s.dx, s.dy) > 8) s.axis = Math.abs(s.dx) > Math.abs(s.dy) ? 'x' : 'y'
    if (s.axis !== 'x') return
    // Resist past the first and last photo
    const edge = (s.dx > 0 && i === 0) || (s.dx < 0 && i === items.length - 1)
    setDx(edge ? s.dx * 0.3 : s.dx)
  }
  const onEnd = () => {
    const s = touch.current
    touch.current = null
    if (!s) return
    if (s.axis === 'y') { if (s.dy > 90) onClose(); return }
    if (s.axis !== 'x') return
    const v = s.dx / Math.max(1, performance.now() - s.t) // px per ms
    const far = Math.abs(s.dx) > width() * 0.2 || Math.abs(v) > 0.4
    slide(far ? (s.dx < 0 ? 1 : -1) : 0)
  }

  return (
    <div className="lightbox" role="dialog" aria-modal="true" aria-label={m.data.title} onTouchStart={onStart} onTouchMove={onMove} onTouchEnd={onEnd} onTouchCancel={onEnd}>
      <div className="lb-top">
        <span className="eyebrow">{i + 1} / {items.length}</span>
        <div className="row" style={{ gap: 4 }}>
          <button className="icon-btn" onClick={() => onInfo(m)} aria-label="Details and edit"><Icon name="edit" /></button>
          <button className="icon-btn" onClick={onClose} aria-label="Close"><Icon name="x" /></button>
        </div>
      </div>
      <div className="lb-stage" ref={stage}>
        <div className={`lb-track${anim ? ' anim' : ''}`} style={{ transform: `translate3d(${dx}px,0,0)` }}>
          {[-1, 0, 1].map((o) => {
            const it = items[i + o]
            return it && (
              <div key={it.id} className="lb-slide" style={{ transform: `translate3d(${o * 100}%,0,0)` }} aria-hidden={o !== 0}>
                <Photo path={it.data.photo} alt={it.data.title} className="lb-img" eager fallback={<div className="lb-img blank"><Moth size={72} /></div>} />
              </div>
            )
          })}
        </div>
      </div>
      <div className="lb-cap">
        <b>{m.data.title}</b>
        <span className="small muted">{caption ? caption(m) : <>{fmt(m.data.date)}{m.data.location ? ` · ${m.data.location}` : ''}</>}</span>
        {m.data.story && <p className="lb-story">{m.data.story}</p>}
      </div>
      {i > 0 && <button className="lb-nav prev" onClick={() => slide(-1)} aria-label="Previous"><Icon name="left" /></button>}
      {i < items.length - 1 && <button className="lb-nav next" onClick={() => slide(1)} aria-label="Next"><Icon name="right" /></button>}
    </div>
  )
}

function Detail({ item, nameOf, onClose, onEdit }) {
  const { remove } = useStore()
  const d = item.data
  return (
    <Sheet title={d.title} onClose={onClose}>
      <div className="mem-detail">
        {d.photo && <Photo path={d.photo} alt={d.title} />}
        <p className="small muted" style={{ margin: '12px 0 6px' }}>
          {fmt(d.date)}{d.location ? `, ${d.location}` : ''}{d.category ? ` (${d.category})` : ''}
        </p>
        {d.story && <p className="note-body">{d.story}</p>}
        <p style={{ marginTop: 12 }}><Who slot={item.created_by} name={`Added by ${nameOf(item.created_by)}`} /></p>
      </div>
      <div className="sheet-actions">
        <button className="btn ghost" onClick={onEdit}><Icon name="edit" />Edit</button>
        <DeleteButton onConfirm={async () => { onClose(); await remove(item.id); deletePhoto(d.photo) }} />
      </div>
    </Sheet>
  )
}

function Editor({ item, onClose }) {
  const { add, update } = useStore()
  const toast = useToast()
  const [v, setV, bind] = useForm(item?.data || { title: '', story: '', date: todayISO(), location: '', category: 'Everyday', emoji: '💗' })
  const [spot, setSpot] = useState(null) // { lat, lng, label } found from the photo or the phone
  const [finding, setFinding] = useState('')
  const [file, setFile] = useState(null)
  const [preview, setPreview] = useState(null)
  const [busy, setBusy] = useState(false)
  const input = useRef(null)
  const existing = usePhoto(item?.data.photo)

  const choose = (e) => {
    const f = e.target.files?.[0]
    if (!f) return
    setFile(f); setPreview(URL.createObjectURL(f))
    readPhotoPlace(f)
  }
  // Read where and when the photo was taken (iPhone keeps this when location is on for the camera)
  const readPhotoPlace = async (f) => {
    try {
      const exifr = (await import('exifr')).default
      const meta = await exifr.parse(f, { gps: true, pick: ['DateTimeOriginal', 'GPSLatitude', 'GPSLongitude', 'GPSLatitudeRef', 'GPSLongitudeRef'] })
      if (!item && meta?.DateTimeOriginal instanceof Date) setV((s) => ({ ...s, date: toISO(meta.DateTimeOriginal) }))
      if (meta?.latitude == null) return
      setFinding('photo')
      const lat = +meta.latitude.toFixed(5), lng = +meta.longitude.toFixed(5)
      const label = await reverseGeocode(lat, lng)
      setSpot({ lat, lng, label })
      setV((s) => (s.location ? s : { ...s, location: label }))
    } catch { /* no location in this photo */ } finally { setFinding('') }
  }
  const useHere = async () => {
    setFinding('here')
    const s = await currentSpot()
    if (s.error) { setFinding(''); return toast(locationError(s.error, await locationPermission()), 'err') }
    const label = await reverseGeocode(s.lat, s.lng)
    setSpot({ lat: s.lat, lng: s.lng, label })
    setV((x) => ({ ...x, location: label || x.location }))
    setFinding('')
  }
  const save = async () => {
    if (!v.title.trim()) return toast('Give this memory a title', 'err')
    setBusy(true)
    try {
      let photo = item?.data.photo || null
      if (file) photo = await uploadPhoto(file)
      const data = { ...v, title: v.title.trim(), photo }
      if (spot && v.location === spot.label) Object.assign(data, { lat: spot.lat, lng: spot.lng })
      else if (v.location && v.location !== item?.data.location) Object.assign(data, (await geocode(v.location)) || { lat: null, lng: null })
      if (!v.location) Object.assign(data, { lat: null, lng: null })
      if (item) { await update(item.id, data); if (file && item.data.photo) deletePhoto(item.data.photo) }
      else await add('memory', data)
      toast(item ? 'Memory updated' : 'Memory saved')
      onClose()
    } catch (e) {
      toast(`Photo upload failed: ${e.message}`, 'err')
    }
    setBusy(false)
  }

  return (
    <Sheet title={item ? 'Edit memory' : 'New memory'} onClose={onClose}>
      <button type="button" className="photo-pick" onClick={() => input.current.click()}>
        {preview || existing ? <img src={preview || existing} alt="" /> : <><Icon name="photo" width="32" height="32" /><span>Add a photo</span></>}
      </button>
      <input ref={input} type="file" accept="image/*" hidden onChange={choose} />
      <Field label="Title"><input {...bind('title')} placeholder="Our first ramen date" maxLength={80} /></Field>
      <div className="two">
        <Field label="Date"><input type="date" {...bind('date')} /></Field>
        <Field label="Category">
          <select {...bind('category')}>{CATS.map((c) => <option key={c}>{c}</option>)}</select>
        </Field>
      </div>
      <Field label="Where" help="Filled in from the photo when it has a location. On iPhone, photos only keep their location if Location Services is on for the Camera, and if you pick “Options → Location” when sharing.">
        <input {...bind('location')} placeholder="Place or city, shows on our map" />
        <div className="row small muted" style={{ marginTop: 8, gap: 10, flexWrap: 'wrap' }}>
          {finding === 'photo' ? <span>Finding where this photo was taken…</span>
            : spot && v.location === spot.label ? <span><Icon name="pin" width="14" height="14" /> Pinned on the map</span> : null}
          <button type="button" className="link" onClick={useHere} disabled={!!finding}>{finding === 'here' ? 'Finding you…' : 'Use where I am'}</button>
        </div>
      </Field>
      <Field label="The story"><textarea {...bind('story')} placeholder="What made it special?" /></Field>
      <button className="btn block" onClick={save} disabled={busy}>{busy ? 'Saving…' : 'Save memory'}</button>
    </Sheet>
  )
}
