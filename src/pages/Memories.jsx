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

// Full-screen photo viewer: swipe or use arrow keys to move between memories
export function Lightbox({ items, start, onClose, onInfo, caption }) {
  const [i, setI] = useState(() => Math.max(0, items.findIndex((m) => m.id === start.id)))
  const [dx, setDx] = useState(0)
  const touch = useRef(null)
  const m = items[i]
  const go = (d) => setI((n) => Math.min(items.length - 1, Math.max(0, n + d)))
  useEffect(() => {
    const onKey = (e) => { if (e.key === 'Escape') onClose(); if (e.key === 'ArrowRight') go(1); if (e.key === 'ArrowLeft') go(-1) }
    document.addEventListener('keydown', onKey)
    const prev = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => { document.removeEventListener('keydown', onKey); document.body.style.overflow = prev }
  }, [onClose]) // eslint-disable-line react-hooks/exhaustive-deps
  if (!m) return null
  const start_ = (e) => { touch.current = { x: e.touches[0].clientX, y: e.touches[0].clientY } }
  const move = (e) => { if (touch.current) setDx(e.touches[0].clientX - touch.current.x) }
  const end = (e) => {
    if (!touch.current) return
    const dy = e.changedTouches[0].clientY - touch.current.y
    if (dx < -50) go(1); else if (dx > 50) go(-1); else if (dy > 90) onClose()
    touch.current = null; setDx(0)
  }
  return (
    <div className="lightbox" role="dialog" aria-modal="true" aria-label={m.data.title} onTouchStart={start_} onTouchMove={move} onTouchEnd={end}>
      <div className="lb-top">
        <span className="eyebrow">{i + 1} / {items.length}</span>
        <div className="row" style={{ gap: 4 }}>
          <button className="icon-btn" onClick={() => onInfo(m)} aria-label="Details and edit"><Icon name="edit" /></button>
          <button className="icon-btn" onClick={onClose} aria-label="Close"><Icon name="x" /></button>
        </div>
      </div>
      <div className="lb-stage" style={{ transform: `translateX(${dx}px)` }}>
        <Photo key={m.id} path={m.data.photo} alt={m.data.title} className="lb-img" fallback={<div className="lb-img blank"><Moth size={72} /></div>} />
      </div>
      <div className="lb-cap">
        <b>{m.data.title}</b>
        <span className="small muted">{caption ? caption(m) : <>{fmt(m.data.date)}{m.data.location ? ` · ${m.data.location}` : ''}</>}</span>
        {m.data.story && <p className="lb-story">{m.data.story}</p>}
      </div>
      {i > 0 && <button className="lb-nav prev" onClick={() => go(-1)} aria-label="Previous"><Icon name="left" /></button>}
      {i < items.length - 1 && <button className="lb-nav next" onClick={() => go(1)} aria-label="Next"><Icon name="right" /></button>}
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
