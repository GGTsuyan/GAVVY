import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { useStore } from '../lib/store'
import { fmt, toISO, todayISO } from '../lib/dates'
import { MOST, albumData, albumOf, albumText, slidesOf } from '../lib/album'
import { filesIn } from '../lib/deletions'
import { deletePhoto, photoUrl, prefetchPhoto, uploadPhoto } from '../lib/photos'
import { AlbumStrip, CamPicker, newEntry, savedEntry, useEntryUrl } from '../components/AlbumEdit'
import { currentSpot, geocode, locationError, locationPermission, reverseGeocode } from '../lib/geo'
import { Moth } from '../components/sigils'
import { DateInput, DeleteButton, Empty, Fab, Field, Icon, PageHead, Photo, Sheet, Who, frameStyle, useBackClose, useForm, useNewParam, useToast } from '../components/ui'

const CATS = ['Dates', 'Trips', 'Firsts', 'Everyday', 'Special']
const monthLabel = (k) => (k === 'undated' ? 'Undated' : new Date(`${k}-01T12:00:00`).toLocaleDateString(undefined, { month: 'long', year: 'numeric' }))

export default function Memories() {
  const { list, nameOf } = useStore()
  const [cat, setCat] = useState('All')
  const [editing, setEditing] = useState(null) // item or 'new'
  const [viewing, setViewing] = useState(null)
  const [info, setInfo] = useState(false)
  useNewParam(() => setEditing('new'))
  const memories = list('memory')
  const all = useMemo(() => [...memories].sort((a, b) => (b.data.date || '').localeCompare(a.data.date || '')), [memories])
  const shown = useMemo(() => (cat === 'All' ? all : all.filter((m) => m.data.category === cat)), [all, cat])
  const slides = useMemo(() => slidesOf(shown), [shown])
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
              {items.map((m, k) => (
                <button key={m.id} data-photo-id={m.id} onPointerDown={() => prefetchPhoto(m.data.photo)} className={`mem ${m.data.photo ? '' : 'text'}`} onClick={() => { setViewing(m); setInfo(!m.data.photo) }}>
                  <Photo path={m.data.photo} alt={m.data.title} className="img" thumb={k % 3 !== 0} frame={m.data.frame} fallback={<span className="img blank"><Moth size={40} /></span>} />
                  <AlbumCount data={m.data} />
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
      {viewing && !info && <Lightbox items={slides} start={viewing} onClose={() => setViewing(null)} onInfo={(m) => { setViewing(m.memory); setInfo(true) }} />}
      {viewing && info && <Detail item={viewing} nameOf={nameOf} onOpen={(s) => { setInfo(false); setViewing(s) }} onClose={() => { setInfo(false); setViewing(null) }} onEdit={() => { setEditing(viewing); setViewing(null); setInfo(false) }} />}
      {editing && <Editor item={editing === 'new' ? null : editing} onClose={() => setEditing(null)} />}
    </>
  )
}

// Full-screen photo viewer, shared by Memories, Tattoos and Doodle.
// - Previous / current / next sit side by side on one track that follows the
//   finger 1:1, then glides on release. Two more on each side are preloaded.
// - Pinch or double-tap to zoom; drag to look around while zoomed.
// - Drag down to close: the photo follows the finger and the backdrop fades.
// - Phone back gesture closes it (useBackClose).
const SLIDE_MS = 260
const MAX_ZOOM = 4
const NO_ZOOM = { z: 1, x: 0, y: 0 }
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v))
const dist = (a, b) => Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY)
// Grid tiles mark themselves with data-photo-id so the viewer can grow out of
// them and shrink back into them.
// on-screen box of a tile's photo (its button when the photo is zoomed by a frame)
const tileBox = (img, frame) => (frame?.z > 1 ? img.parentElement : img).getBoundingClientRect()
const tileImg = (id) => {
  const img = document.querySelector(`[data-photo-id="${id}"] img`)
  const r = img?.getBoundingClientRect()
  return r && r.width && r.bottom > 0 && r.top < window.innerHeight ? img : null
}
const calm = () => window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
// Move a copy of the photo between its grid tile and its place in the viewer.
// The copy sits at its full-screen size and is moved with transform + a crop
// mask, so the phone never has to redo layout mid-animation.
// big: the whole photo on screen. small: the tile (photo cropped to cover it).
function fly(src, big, small, opening, ms, frame) {
  const el = document.createElement('img')
  el.src = src
  el.className = 'lb-fly'
  Object.assign(el.style, { left: `${big.left}px`, top: `${big.top}px`, width: `${big.width}px`, height: `${big.height}px` })
  document.body.appendChild(el)
  // the part of the photo the tile shows (cover crop, moved and zoomed by the frame)
  const fx = (frame?.x ?? 50) / 100, fy = (frame?.y ?? 50) / 100, z = frame?.z || 1
  const s = Math.max(small.width / big.width, small.height / big.height)
  const cw = small.width / s, ch = small.height / s
  const vw = cw / z, vh = ch / z
  const vl = (big.width - cw) * fx + cw * fx * (1 - 1 / z)
  const vt = (big.height - ch) * fy + ch * fy * (1 - 1 / z)
  const S = s * z
  const tx = small.left + small.width / 2 - big.left - big.width / 2 - (vl + vw / 2 - big.width / 2) * S
  const ty = small.top + small.height / 2 - big.top - big.height / 2 - (vt + vh / 2 - big.height / 2) * S
  const clip = `inset(${vt}px ${big.width - vl - vw}px ${big.height - vt - vh}px ${vl}px)`
  const atTile = { transform: `translate3d(${tx}px, ${ty}px, 0) scale(${S})`, clipPath: clip }
  const atFull = { transform: 'translate3d(0, 0, 0) scale(1)', clipPath: 'inset(0px 0px 0px 0px round 4px)' }
  const a = el.animate(opening ? [atTile, atFull] : [atFull, atTile], { duration: ms, easing: 'cubic-bezier(.2, .8, .2, 1)', fill: 'forwards' })
  return { el, done: a.finished.catch(() => {}) }
}
// Wait (up to 1.5s) until the viewer's own photo is downloaded and decoded
async function photoReady(stage) {
  const t0 = performance.now()
  while (performance.now() - t0 < 1500) {
    const img = stage?.querySelector('.lb-slide.cur img.lb-img')
    if (img?.complete && img.naturalWidth) { await img.decode?.().catch(() => {}); return }
    await new Promise((r) => requestAnimationFrame(r))
  }
}

export function Lightbox({ items, start, onClose, onInfo, caption }) {
  const [i, setI] = useState(() => Math.max(0, items.findIndex((m) => m.id === start.id)))
  const [dx, setDx] = useState(0)
  const [dy, setDy] = useState(0)
  const [zoom, setZoom] = useState(NO_ZOOM)
  const [anim, setAnim] = useState(false)
  const stage = useRef(null)
  const touch = useRef(null)
  const lastTap = useRef(null)
  const busy = useRef(false)
  const root = useRef(null)
  const closing = useRef(false)
  const [flying, setFlying] = useState(() => !calm() && !!tileImg(start.id))
  // opened with the grow animation: never play the plain fade-in afterwards
  const [flew] = useState(flying)
  const m = items[i]
  const fadeUi = (from, to, ms) => root.current?.querySelectorAll('.lb-backdrop, .lb-top, .lb-cap, .lb-nav').forEach((el) => el.animate([{ opacity: from }, { opacity: to }], { duration: ms, easing: 'ease', fill: to ? 'none' : 'forwards' }))

  // Open: the photo grows out of the tile that was tapped
  useLayoutEffect(() => {
    const tile = flying && tileImg(start.id)
    if (!tile || !stage.current) { setFlying(false); return }
    const st = stage.current.getBoundingClientRect()
    const w = st.width - 16
    const ratio = (tile.naturalWidth || 4) / (tile.naturalHeight || 5)
    const tw = Math.min(w, st.height * ratio)
    const th = tw / ratio
    const to = { left: st.left + 8 + (w - tw) / 2, top: st.top + (st.height - th) / 2, width: tw, height: th }
    tile.style.visibility = 'hidden'
    fadeUi(0, 1, 260)
    const f = fly(tile.currentSrc || tile.src, to, tileBox(tile, start.data.frame), true, 340, start.data.frame)
    let alive = true
    // keep the flying copy until the real photo can take its place
    Promise.all([f.done, photoReady(stage.current)]).then(() => {
      if (!alive) return
      setFlying(false)
      requestAnimationFrame(() => requestAnimationFrame(() => { f.el.remove(); tile.style.visibility = '' }))
    })
    return () => { alive = false; f.el.remove(); tile.style.visibility = '' }
  }, []) // eslint-disable-line react-hooks/exhaustive-deps

  // Close: shrink back into the tile, if it's on screen
  const close = () => {
    if (closing.current) return
    closing.current = true
    const tile = tileImg(items[i]?.id)
    const img = stage.current?.querySelector('.lb-slide.cur img.lb-img')
    const r = img?.getBoundingClientRect()
    if (calm() || flying || !tile || !r?.width || zoom.z > 1.01) { onClose(); return }
    setFlying(true)
    tile.style.visibility = 'hidden'
    fadeUi(1, 0, 220)
    const f = fly(img.currentSrc || img.src, r, tileBox(tile, items[i].data.frame), false, 280, items[i].data.frame)
    f.done.then(() => { tile.style.visibility = ''; f.el.remove(); onClose() })
  }
  useBackClose(close)

  const box = () => {
    const r = stage.current?.getBoundingClientRect() || { left: 0, top: 0, width: window.innerWidth, height: window.innerHeight }
    const img = stage.current?.querySelector('.lb-slide.cur .lb-img')
    return { cx: r.left + r.width / 2, cy: r.top + r.height / 2, w: r.width, h: r.height, iw: img?.offsetWidth || r.width, ih: img?.offsetHeight || r.height }
  }
  // Keep a zoomed photo from being dragged off screen
  const fit = (z, x, y) => {
    const b = box()
    const mx = Math.max(0, (b.iw * z - b.w) / 2)
    const my = Math.max(0, (b.ih * z - b.h) / 2)
    return { z, x: clamp(x, -mx, mx), y: clamp(y, -my, my) }
  }
  // Run a state change with the CSS transition on, then switch it off
  const animate = (change, after) => {
    busy.current = true
    setAnim(true)
    change()
    setTimeout(() => { setAnim(false); after?.(); busy.current = false }, SLIDE_MS)
  }

  // Glide one photo over (d = 1 next, -1 previous), or back to centre (d = 0)
  const slide = (d) => {
    if (busy.current) return
    const target = i + d
    if (d && (target < 0 || target >= items.length)) d = 0
    animate(() => { setDx(-d * (stage.current?.clientWidth || window.innerWidth)); setDy(0) }, () => {
      // swap photo and reset the offset in the same frame, with no transition
      if (d) { setI(target); setZoom(NO_ZOOM) }
      setDx(0)
    })
  }
  const slideRef = useRef(slide)
  slideRef.current = slide
  const closeRef = useRef(close)
  closeRef.current = close

  useEffect(() => {
    const onKey = (e) => { if (e.key === 'Escape') closeRef.current(); if (e.key === 'ArrowRight') slideRef.current(1); if (e.key === 'ArrowLeft') slideRef.current(-1) }
    document.addEventListener('keydown', onKey)
    const prev = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => { document.removeEventListener('keydown', onKey); document.body.style.overflow = prev }
  }, [onClose])
  useEffect(() => { for (const o of [2, -2, 3]) prefetchPhoto(items[i + o]?.data.photo) }, [i]) // eslint-disable-line react-hooks/exhaustive-deps
  if (!m) return null

  const onStart = (e) => {
    // let the story text scroll on its own
    if (busy.current || e.target.closest?.('.lb-story, button:not(.lb-play)')) { touch.current = null; return }
    const [a, b] = e.touches
    if (b && m.data.video) { touch.current = null; return }
    if (b) {
      // second finger down: pinch, focused on the point between the fingers
      touch.current = { mode: 'pinch', d0: dist(a, b), z0: zoom, mx: (a.clientX + b.clientX) / 2, my: (a.clientY + b.clientY) / 2 }
      setDx(0); setDy(0)
      return
    }
    touch.current = { mode: zoom.z > 1 ? 'pan' : null, x: a.clientX, y: a.clientY, t: performance.now(), dx: 0, dy: 0, z0: zoom }
  }
  const onMove = (e) => {
    const s = touch.current
    if (!s) return
    const [a, b] = e.touches
    if (s.mode === 'pinch') {
      if (!b) return
      const c = box()
      const z = clamp(s.z0.z * (dist(a, b) / s.d0), 0.8, MAX_ZOOM)
      const mx = (a.clientX + b.clientX) / 2 - c.cx
      const my = (a.clientY + b.clientY) / 2 - c.cy
      // the spot that was under the fingers stays under them
      const qx = (s.mx - c.cx - s.z0.x) / s.z0.z
      const qy = (s.my - c.cy - s.z0.y) / s.z0.z
      setZoom({ z, x: mx - z * qx, y: my - z * qy })
      return
    }
    s.dx = a.clientX - s.x
    s.dy = a.clientY - s.y
    if (s.mode === 'pan') { setZoom(fit(s.z0.z, s.z0.x + s.dx, s.z0.y + s.dy)); return }
    if (!s.mode && Math.hypot(s.dx, s.dy) > 8) s.mode = Math.abs(s.dx) > Math.abs(s.dy) ? 'x' : 'y'
    if (s.mode === 'x') {
      const edge = (s.dx > 0 && i === 0) || (s.dx < 0 && i === items.length - 1)
      setDx(edge ? s.dx * 0.3 : s.dx) // resist past the first and last photo
    } else if (s.mode === 'y') {
      setDy(s.dy > 0 ? s.dy : s.dy * 0.3)
    }
  }
  const onEnd = (e) => {
    const s = touch.current
    if (!s) return
    if (s.mode === 'pinch') {
      if (e.touches?.length) return // wait for both fingers to lift
      touch.current = null
      animate(() => setZoom(zoom.z < 1.05 ? NO_ZOOM : fit(Math.min(zoom.z, MAX_ZOOM), zoom.x, zoom.y)))
      return
    }
    touch.current = null
    const ms = Math.max(1, performance.now() - s.t)
    if (!s.mode || (s.mode === 'pan' && Math.hypot(s.dx, s.dy) < 8)) {
      // double tap: zoom in on that spot, or back out
      const now = performance.now()
      const p = m.data.video ? null : lastTap.current
      if (ms < 300 && p && now - p.t < 320 && Math.hypot(s.x - p.x, s.y - p.y) < 30) {
        lastTap.current = null
        const c = box()
        animate(() => setZoom(zoom.z > 1 ? NO_ZOOM : fit(2.5, (s.x - c.cx) * -1.5, (s.y - c.cy) * -1.5)))
      } else lastTap.current = { t: now, x: s.x, y: s.y }
      return
    }
    if (s.mode === 'x') {
      const far = Math.abs(s.dx) > (stage.current?.clientWidth || window.innerWidth) * 0.2 || Math.abs(s.dx / ms) > 0.4
      slide(far ? (s.dx < 0 ? 1 : -1) : 0)
    } else if (s.mode === 'y') {
      if (s.dy > 120 || (s.dy > 30 && s.dy / ms > 0.5)) close()
      else animate(() => setDy(0))
    }
  }

  const fade = 1 - Math.min(Math.max(dy, 0) / 400, 0.85)
  const shrink = 1 - Math.min(Math.max(dy, 0) / 2000, 0.15)
  return createPortal(
    <div ref={root} className={`lightbox${anim ? ' anim' : ''}${dy ? ' down' : ''}${flying ? ' flying' : ''}${flew ? ' flew' : ''}`} style={{ '--fade': fade }} role="dialog" aria-modal="true" aria-label={m.data.title} onTouchStart={onStart} onTouchMove={onMove} onTouchEnd={onEnd} onTouchCancel={onEnd}>
      <div className="lb-backdrop" />
      <div className="lb-top">
        <span className="eyebrow">{(m.nth ?? i) + 1} / {m.outOf ?? items.length}</span>
        <div className="row" style={{ gap: 4 }}>
          <button className="icon-btn" onClick={() => onInfo(m)} aria-label="Details and edit"><Icon name="edit" /></button>
          <button className="icon-btn" onClick={close} aria-label="Close"><Icon name="x" /></button>
        </div>
      </div>
      <div className="lb-stage" ref={stage}>
        <div className="lb-track" style={{ transform: `translate3d(${dx}px,${dy}px,0) scale(${shrink})` }}>
          {[-1, 0, 1].map((o) => {
            const it = items[i + o]
            return it && (
              <div key={it.id} className={`lb-slide${o === 0 ? ' cur' : ''}`} style={{ transform: `translate3d(${o * 100}%,0,0)` }} aria-hidden={o !== 0}>
                <div className="lb-zoom" style={o === 0 && zoom.z !== 1 ? { transform: `translate3d(${zoom.x}px,${zoom.y}px,0) scale(${zoom.z})` } : undefined}>
                  {it.data.video ? <SlideVideo data={it.data} active={o === 0} /> : <Photo path={it.data.photo} alt={it.data.title} className="lb-img" eager fallback={<div className="lb-img blank"><Moth size={72} /></div>} />}
                </div>
              </div>
            )
          })}
        </div>
      </div>
      <div className="lb-cap">
        <b>{m.data.title}</b>
        <span className="small muted">{m.of > 1 && <b className="lb-of">{m.k + 1} of {m.of}</b>}{caption ? caption(m) : <>{fmt(m.data.date)}{m.data.location ? ` · ${m.data.location}` : ''}</>}</span>
        {m.data.story && <p className="lb-story">{m.data.story}</p>}
      </div>
      {i > 0 && <button className="lb-nav prev" onClick={() => slide(-1)} aria-label="Previous"><Icon name="left" /></button>}
      {i < items.length - 1 && <button className="lb-nav next" onClick={() => slide(1)} aria-label="Next"><Icon name="right" /></button>}
    </div>,
    document.body,
  )
}

// How many are in there, on the tile
function AlbumCount({ data }) {
  const all = albumOf(data)
  if (all.length < 2 && !all[0]?.video) return null
  return <span className="mem-count" role="img" aria-label={albumText(all)}><Icon name={all.length > 1 ? 'layers' : 'play'} />{all.length > 1 && all.length}</span>
}

// A video in the viewer. Tap to play or pause; swiping goes on to the next one, like with photos.
function SlideVideo({ data, active }) {
  const video = useRef(null)
  const [src, setSrc] = useState(null)
  const [state, setState] = useState('') // '', wait, play, failed
  const wanted = useRef(false) // tapped before the link was there
  // The link is fetched when the slide comes up: an iPhone only plays right inside a tap, not after waiting for something
  useEffect(() => {
    if (!active) { video.current?.pause(); wanted.current = false; setState(''); return }
    let alive = true
    photoUrl(data.video).then((url) => {
      if (!alive) return
      if (url) setSrc(url)
      else if (wanted.current) { wanted.current = false; setState('failed') }
    })
    return () => { alive = false }
  }, [active, data.video])
  // NotAllowedError: the tap was too long ago, so the button waits for a new one
  const play = () => { wanted.current = false; setState('wait'); video.current.play().catch((e) => { if (e.name !== 'AbortError') setState(e.name === 'NotAllowedError' ? '' : 'failed') }) }
  useEffect(() => { if (src && wanted.current) play() }, [src])
  const tap = async () => {
    if (!active || state === 'wait') return
    if (state === 'play') { video.current.pause(); return }
    if (src && state !== 'failed') { play(); return }
    wanted.current = true
    setState('wait')
    if (!src && state !== 'failed') return // it's on its way
    const url = await photoUrl(data.video, true)
    if (!wanted.current) return
    if (!url) { wanted.current = false; setState('failed') } else if (url === src) { video.current.load(); play() } else setSrc(url)
  }
  return (
    <div className={`lb-video ${state}`} onClick={tap}>
      <Photo path={data.photo} alt={data.title} className="lb-img" eager />
      <video ref={video} src={src || undefined} playsInline preload="metadata" onPlaying={() => setState('play')} onPause={() => setState((s) => (s === 'play' ? '' : s))} onError={() => src && setState('failed')} />
      <button type="button" className="lb-play" tabIndex={active ? 0 : -1} aria-label={state === 'play' ? 'Pause' : 'Play video'}><Icon name={state === 'play' ? 'pause' : 'play'} /></button>
      {state === 'failed' && <p className="lb-failed" role="alert">{navigator.onLine ? 'The video didn’t open. Tap to try again.' : 'You need internet to play this.'}</p>}
    </div>
  )
}

function Detail({ item, nameOf, onClose, onEdit, onOpen }) {
  const { remove } = useStore()
  const d = item.data, slides = slidesOf([item])
  return (
    <Sheet title={d.title} onClose={onClose}>
      <div className="mem-detail">
        {d.photo && <Photo path={d.photo} alt={d.title} />}
        {slides.length > 1 && (
          <div className="al-strip">
            {slides.map((s, i) => (
              <button key={s.id} type="button" onClick={() => onOpen(s)} aria-label={`Open ${s.data.video ? 'video' : 'photo'} ${i + 1}`}>
                <Photo path={s.data.photo} thumb />
                {s.data.video && <span className="rc-tile-time" aria-hidden="true"><Icon name="play" /></span>}
              </button>
            ))}
          </div>
        )}
        <p className="small muted" style={{ margin: '12px 0 6px' }}>
          {fmt(d.date)}{d.location ? `, ${d.location}` : ''}{d.category ? ` (${d.category})` : ''}
        </p>
        {d.story && <p className="note-body">{d.story}</p>}
        <p style={{ marginTop: 12 }}><Who slot={item.created_by} name={`Added by ${nameOf(item.created_by)}`} /></p>
      </div>
      <div className="sheet-actions">
        <button className="btn ghost" onClick={onEdit}><Icon name="edit" />Edit</button>
        <DeleteButton onConfirm={() => { onClose(); remove(item.id) }} />
      </div>
    </Sheet>
  )
}

// The memory form. Gavvy Cam opens it with a finished photo (file) and its date (initial).
export function Editor({ item, onClose, file: givenFile = null, initial = null, onSaved }) {
  const { add, update, list } = useStore()
  const toast = useToast()
  const [v, setV, bind] = useForm(item?.data || { title: '', story: '', date: todayISO(), location: '', category: 'Everyday', emoji: '💗', ...initial })
  const [spot, setSpot] = useState(null) // { lat, lng, label } found from the photo or the phone
  const [finding, setFinding] = useState('')
  const [entries, setEntries] = useState(() => (givenFile ? [] : albumOf(item?.data).map(savedEntry)))
  const [reading, setReading] = useState(0) // photos still being read
  const [picking, setPicking] = useState(false)
  const [frame, setFrame] = useState(item?.data.frame || null)
  const [busy, setBusy] = useState('')
  const input = useRef(null)
  const cover = entries.find((e) => !e.video) || entries[0]
  const coverUrl = useEntryUrl(cover)
  // Previews are let go when the form closes, not when a photo is taken out: it may still be on screen
  const urls = useRef(new Set())
  useEffect(() => { for (const e of entries) if (e.preview) urls.current.add(e.preview) }, [entries])
  useEffect(() => () => { for (const u of urls.current) URL.revokeObjectURL(u) }, [])
  const change = (next) => {
    const was = cover?.key, is = (next.find((e) => !e.video) || next[0])?.key
    if (was !== is) setFrame(null) // it was for the other photo
    setEntries(next)
  }

  const choose = (e) => {
    const files = [...(e.target.files || [])]
    e.target.value = ''
    addFiles(files)
  }
  const addFiles = async (files) => {
    const room = MOST - entries.length
    if (files.length > room) toast(`One memory can hold ${MOST}, so the last ${files.length - room === 1 ? 'one was' : `${files.length - room} were`} left out`, 'err')
    const some = files.slice(0, room)
    if (!some.length) return
    if (!entries.length) readPhotoPlace(some[0])
    if (!entries.some((e) => !e.video)) setFrame(null) // a photo becomes the cover
    setReading(some.length)
    let bad = 0
    for (const f of some) {
      try { const e = await newEntry(f); setEntries((xs) => [...xs, e]) } catch { bad++ }
      setReading((n) => n - 1)
    }
    if (bad) toast(`${bad === 1 ? 'One photo' : `${bad} photos`} couldn’t be opened`, 'err')
  }
  useEffect(() => { if (givenFile) addFiles([givenFile]) }, []) // eslint-disable-line react-hooks/exhaustive-deps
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
    setBusy('Saving…')
    const sent = []
    try {
      const fresh = entries.filter((e) => e.file).length, ready = []
      for (const e of entries) {
        if (!e.file) { ready.push(e); continue }
        if (fresh > 1) setBusy(`Saving ${sent.length + 1} of ${fresh}…`)
        const photo = await uploadPhoto(e.file)
        sent.push(photo)
        ready.push({ photo })
      }
      // Your partner may have added some while this was open
      const before = new Set(filesIn(item?.data)), now = item && list('memory').find((x) => x.id === item.id)
      if (now) for (const e of albumOf(now.data)) if (!before.has(e.photo || e.video)) ready.push(e)
      const album = albumData(ready)
      const data = { ...v, title: v.title.trim(), ...album, frame: album.photo ? frame : null }
      if (!data.more.length && !item?.data.more) delete data.more
      if (spot && v.location === spot.label) Object.assign(data, { lat: spot.lat, lng: spot.lng })
      else if (v.location && v.location !== item?.data.location) Object.assign(data, (await geocode(v.location)) || { lat: null, lng: null })
      if (!v.location) Object.assign(data, { lat: null, lng: null })
      if (item) {
        await update(item.id, data)
        // the ones taken out; a file that something else still uses is kept (lib/deletions.js)
        const still = new Set(filesIn(data))
        for (const path of filesIn(item.data)) if (!still.has(path)) deletePhoto(path)
      }
      else await add('memory', data)
      toast(item ? 'Memory updated' : 'Memory saved')
      onSaved?.()
      onClose()
    } catch (e) {
      for (const path of sent) deletePhoto(path)
      toast(`Photo upload failed: ${e.message}`, 'err')
    }
    setBusy('')
  }

  return (
    <Sheet title={item ? 'Edit memory' : 'New memory'} onClose={onClose}>
      {picking && <CamPicker have={entries} onClose={() => setPicking(false)} onPick={(got) => { change([...entries, ...got]); setPicking(false) }} />}
      <div hidden={picking}>
      <button type="button" className="photo-pick" onClick={() => input.current.click()} disabled={reading > 0 || entries.length >= MOST} aria-label={entries.length ? 'Add more photos' : undefined}>
        {coverUrl ? <img src={coverUrl} alt="" /> : reading || cover ? <span>Opening…</span> : <><Icon name="photo" width="32" height="32" /><span>Add photos</span></>}
      </button>
      <input ref={input} type="file" accept="image/*" multiple hidden onChange={choose} />
      <AlbumStrip entries={entries} onChange={change} onAdd={() => input.current.click()} onGallery={() => setPicking(true)} />
      {coverUrl && <CoverFramer src={coverUrl} frame={frame} onChange={setFrame} title={v.title} sub={`${v.date ? fmt(v.date) : ''}${v.location ? ` · ${v.location}` : ''}`} />}
      <Field label="Title"><input {...bind('title')} placeholder="Our first ramen date" maxLength={80} /></Field>
      <div className="two">
        <Field label="Date"><DateInput type="date" required {...bind('date')} /></Field>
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
      <button className="btn block" onClick={save} disabled={Boolean(busy) || reading > 0}>{busy || (reading ? 'Opening photos…' : 'Save memory')}</button>
      </div>
    </Sheet>
  )
}

// Cover: choose which part of the photo the grid tile shows. Saved as
// data.frame = { x, y, z } (focus point in %, zoom). The photo itself is untouched.
const NO_FRAME = { x: 50, y: 50, z: 1 }
const MAX_FRAME_ZOOM = 3
function CoverFramer({ src, frame, onChange, title, sub }) {
  const f = frame || NO_FRAME
  const [shape, setShape] = useState('wide') // the grid uses both: big tiles are wide, small ones tall
  const [drag, setDrag] = useState(false)
  const box = useRef(null)
  const nat = useRef({ w: 4, h: 5 })
  const pts = useRef(new Map())
  const g = useRef(null)
  const set = (n) => {
    const v = { x: Math.round(clamp(n.x, 0, 100) * 10) / 10, y: Math.round(clamp(n.y, 0, 100) * 10) / 10, z: Math.round(clamp(n.z, 1, MAX_FRAME_ZOOM) * 100) / 100 }
    onChange(v.x === 50 && v.y === 50 && v.z === 1 ? null : v)
  }
  // how many screen pixels the photo moves for each 1% of focus change
  const pxPerPct = (axis, z) => {
    const r = box.current.getBoundingClientRect()
    const c = Math.max(r.width / nat.current.w, r.height / nat.current.h)
    const free = axis === 'x' ? nat.current.w * c - r.width : nat.current.h * c - r.height
    const size = axis === 'x' ? r.width : r.height
    return (free * z + size * (z - 1)) / 100
  }
  const begin = () => {
    const p = [...pts.current.values()]
    g.current = { f, p0: p.map((q) => ({ ...q })), d0: p[1] ? Math.hypot(p[0].x - p[1].x, p[0].y - p[1].y) : 0 }
  }
  const down = (e) => {
    box.current.setPointerCapture?.(e.pointerId)
    pts.current.set(e.pointerId, { x: e.clientX, y: e.clientY })
    begin(); setDrag(true)
  }
  const move = (e) => {
    if (!pts.current.has(e.pointerId) || !g.current) return
    pts.current.set(e.pointerId, { x: e.clientX, y: e.clientY })
    const p = [...pts.current.values()]
    const s = g.current
    if (p[1] && s.d0) { set({ ...s.f, z: s.f.z * Math.hypot(p[0].x - p[1].x, p[0].y - p[1].y) / s.d0 }); return }
    const dx = p[0].x - s.p0[0].x, dy = p[0].y - s.p0[0].y
    const kx = pxPerPct('x', s.f.z), ky = pxPerPct('y', s.f.z)
    set({ x: kx > 0.01 ? s.f.x - dx / kx : s.f.x, y: ky > 0.01 ? s.f.y - dy / ky : s.f.y, z: s.f.z })
  }
  const up = (e) => {
    pts.current.delete(e.pointerId)
    if (pts.current.size) begin(); else { g.current = null; setDrag(false) }
  }
  return (
    <div className="field framer">
      <div className="framer-head">
        <span className="field-l">Cover</span>
        <div className="framer-shape" role="group" aria-label="Tile shape">
          <button type="button" className={shape === 'wide' ? 'on' : ''} aria-pressed={shape === 'wide'} onClick={() => setShape('wide')}>Wide</button>
          <button type="button" className={shape === 'tall' ? 'on' : ''} aria-pressed={shape === 'tall'} onClick={() => setShape('tall')}>Tall</button>
        </div>
      </div>
      <div ref={box} className={`mem framer-box ${shape}${drag ? ' drag' : ''}`} onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up}
        role="img" aria-label="Cover preview. Drag to move, pinch to zoom.">
        <img src={src} alt="" className="img" style={frameStyle(f)} draggable={false} onLoad={(e) => { nat.current = { w: e.target.naturalWidth || 4, h: e.target.naturalHeight || 5 } }} />
        <span className="mem-cap"><span className="cap">{title || 'Title'}</span><span className="dt">{sub}</span></span>
        <i className="framer-grid" aria-hidden="true" />
      </div>
      <div className="framer-row">
        <Icon name="photo" width="16" height="16" />
        <input type="range" min="1" max={MAX_FRAME_ZOOM} step="0.01" value={f.z} onChange={(e) => set({ ...f, z: Number(e.target.value) })} aria-label="Zoom" />
        <button type="button" className="link" onClick={() => onChange(null)} disabled={!frame}>Reset</button>
      </div>
      <p className="small muted">Drag to move, pinch or slide to zoom. This only changes the tile in the grid, the photo stays whole.</p>
    </div>
  )
}
