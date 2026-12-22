// Gavvy Cam gallery: every photo either of you took with Gavvy Cam, shared between both phones.
// Show everyone's, or just Gab's or Avi's. Each photo keeps its original shot, so its look can be changed any time:
// Edit (look, shape, date stamp, light leak, exposure, strength, grain, vignette, warmth),
// Download (share sheet → Save Image puts it in Photos), or Save to Memories (opens the memory form first).
import { lazy, Suspense, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { Icon, Photo, useFullLayer, useToast } from './ui'
import { FxCards, FxSliders } from './Effects'
import { useStore } from '../lib/store'
import { deletePhoto } from '../lib/photos'
import { sourceOf, uploadView } from '../lib/camshots'
import { toISO, fmt } from '../lib/dates'
import { DEVELOP_VERSION, get as getEdit, resolve, set as setEdit } from '../lib/develop/model'
import { CAMERA_RENDER_VERSION, PRESETS, RATIOS, fxOf, withFx, presetById, ratioById, cropOf, effGrain, effVig, makeLeak, renderCanvas, renderFinal, renderThumb, saveToPhone } from '../lib/retro'

const MemoryEditor = lazy(() => import('../pages/Memories').then((m) => ({ default: m.Editor })))
const editsKey = (shot) => JSON.stringify(shot.edits)
const WHO_KEY = 'gavvy-cam-who'

export default function CamGallery({ shots, startEdit, onClose, onHome }) {
  const root = useRef(null)
  useFullLayer(root, onClose)
  const { nameOf } = useStore()
  const [open, setOpen] = useState(startEdit || null)
  const [editing, setEditing] = useState(startEdit || null)
  const [who, setWho] = useState(() => { try { return localStorage.getItem(WHO_KEY) || 'all' } catch { return 'all' } })
  const pickWho = (w) => { setWho(w); try { localStorage.setItem(WHO_KEY, w) } catch { /* ignore */ } }
  const shown = who === 'all' ? shots : shots.filter((s) => s.by === who)
  const shot = shots.find((s) => s.id === open)
  const WHO = [{ id: 'all', name: 'All' }, { id: '1', name: nameOf('1') }, { id: '2', name: nameOf('2') }]

  return (
    <div className="rc rc-gal" ref={root} role="dialog" aria-modal="true" aria-label="Gallery" tabIndex={-1}>
      <div className="rc-top">
        <div className="rc-side"><button type="button" className="icon-btn" onClick={onClose} aria-label="Back to camera"><Icon name="left" /></button></div>
        <div className="rc-title">Gallery <span>{shown.length}</span></div>
        <div className="rc-side end"><button type="button" className="icon-btn" onClick={onHome} aria-label="Home"><Icon name="home" /></button></div>
      </div>
      <div className="rc-chips rc-who" role="group" aria-label="Who took it">
        {WHO.map((w) => (
          <button key={w.id} type="button" className={`chip ${who === w.id ? 'on' : ''}`} aria-pressed={who === w.id} onClick={() => pickWho(w.id)}>
            {w.id !== 'all' && <i className={`rc-dot p${w.id}`} />}{w.name}
          </button>
        ))}
      </div>
      {shown.length ? (
        <div className="rc-grid">
          {shown.map((s) => (
            <button key={s.id} type="button" onClick={() => setOpen(s.id)} aria-label={`Photo by ${nameOf(s.by)} from ${fmt(toISO(new Date(s.date)))}`}>
              <Photo path={s.view} thumb />
              {who === 'all' && <i className={`rc-dot rc-by p${s.by}`} aria-hidden="true" />}
            </button>
          ))}
        </div>
      ) : (
        <div className="rc-empty">{who === 'all' ? 'Photos either of you take with Gavvy Cam show up here.' : `No photos from ${nameOf(who)} yet.`}</div>
      )}
      {shot && !editing && <Viewer shot={shot} onEdit={() => setEditing(shot.id)} onClose={() => setOpen(null)} onHome={onHome} />}
      {shot && editing && <Editor shot={shot} onHome={onHome} onClose={() => { setEditing(null); if (startEdit && open === startEdit) setOpen(startEdit) }} />}
    </div>
  )
}

function Viewer({ shot, onEdit, onClose, onHome }) {
  const root = useRef(null)
  useFullLayer(root, onClose)
  const toast = useToast()
  const { remove, nameOf } = useStore()
  const [url, setUrl] = useState(null)
  const [busy, setBusy] = useState('')
  const [memFile, setMemFile] = useState(null) // the finished photo, while the memory form is open
  const date = new Date(shot.date)

  useEffect(() => {
    let alive = true, u = null
    setUrl(null)
    ;(async () => {
      try {
        const src = await sourceOf(shot)
        const c = renderCanvas(src, shot.edits, date, 1600)
        const b = await new Promise((r) => c.toBlob(r, 'image/jpeg', 0.9))
        if (alive && b) { u = URL.createObjectURL(b); setUrl(u) }
      } catch { if (alive) toast("Couldn't open this photo", 'err') }
    })()
    return () => { alive = false; if (u) URL.revokeObjectURL(u) }
  }, [shot.photo, editsKey(shot)]) // eslint-disable-line react-hooks/exhaustive-deps

  const finalBlob = async () => renderFinal(await sourceOf(shot), shot.edits, date)

  const download = async () => {
    setBusy('dl')
    try {
      const how = await saveToPhone(await finalBlob(), date)
      toast(how === 'shared' ? 'Saved' : 'Downloaded')
    } catch (e) {
      if (e?.name !== 'AbortError') toast(e?.name === 'NotAllowedError' ? 'Tap Download again' : `Couldn't save: ${e?.message || e}`, 'err')
    } finally { setBusy('') }
  }

  // the finished photo goes into the memory form, so a title, story, place and category can be added first
  const toMemories = async () => {
    setBusy('mem')
    try {
      const blob = await finalBlob()
      setMemFile(new File([blob], 'gavvy-cam.jpg', { type: 'image/jpeg' }))
    } catch (e) {
      toast(`Couldn't prepare the photo: ${e?.message || e}`, 'err')
    } finally { setBusy('') }
  }

  // goes to Recently deleted for 30 days, like everything else
  const del = () => {
    if (!window.confirm('Delete this photo for both of you? It stays in Recently deleted for 30 days.')) return
    remove(shot.id)
    onClose()
  }

  return (
    <div className="rc rc-viewer" ref={root} role="dialog" aria-modal="true" aria-label="Photo" tabIndex={-1}>
      <div className="rc-top">
        <div className="rc-side"><button type="button" className="icon-btn" onClick={onClose} aria-label="Back to gallery"><Icon name="left" /></button></div>
        <div className="rc-title">{fmt(toISO(date))}<span>by {nameOf(shot.by)} · {presetById(shot.edits.preset).name} · {shot.edits.ratio}</span></div>
        <div className="rc-side end">
          <button type="button" className="icon-btn" onClick={onHome} aria-label="Home"><Icon name="home" /></button>
          <button type="button" className="icon-btn" onClick={del} aria-label="Delete photo"><Icon name="trash" /></button>
        </div>
      </div>
      <div className="rc-stage">
        {url
          ? <img className="rc-photo" src={url} alt="" style={{ '--ar': ratioById(shot.edits.ratio).ar }} />
          : <Photo path={shot.view} thumb eager className="rc-photo" />}
      </div>
      <div className="rc-actions">
        <button type="button" onClick={onEdit}><Icon name="edit" />Edit</button>
        <button type="button" onClick={download} disabled={!!busy}><Icon name="download" />{busy === 'dl' ? 'Saving…' : 'Download'}</button>
        <button type="button" onClick={toMemories} disabled={!!busy}><Icon name="heart" />{busy === 'mem' ? 'Opening…' : 'Memories'}</button>
      </div>
      {memFile && (
        <Suspense fallback={null}>
          <MemoryEditor file={memFile} initial={{ date: toISO(date), emoji: '📷' }} onClose={() => setMemFile(null)} />
        </Suspense>
      )}
    </div>
  )
}

const SLIDERS = [
  { k: 'ev', label: 'Exposure', min: -2, max: 2, step: 0.1, get: (e) => e.ev || 0, show: (v) => `${v > 0 ? '+' : ''}${v.toFixed(1)}` },
  { k: 'strength', label: 'Filter strength', min: 0, max: 1, step: 0.01, get: (e) => e.strength ?? 1, show: (v) => `${Math.round(v * 100)}%` },
  { k: 'grain', label: 'Grain', min: 0, max: 0.3, step: 0.005, get: effGrain, show: (v) => `${Math.round((v / 0.3) * 100)}` },
  { k: 'vig', label: 'Vignette', min: 0, max: 1, step: 0.01, get: effVig, show: (v) => `${Math.round(v * 100)}` },
  { k: 'warm', label: 'Warmth', min: -1, max: 1, step: 0.05, get: (e) => e.warm || 0, show: (v) => `${v > 0 ? '+' : ''}${Math.round(v * 100)}` },
]
const RESET = { ev: 0, strength: 1, grain: null, vig: null, warm: 0 }
// Newer photos keep adjustments in `dev`, added to the look's own amount. The sliders show the two together.
const isNew = (e) => e.renderVersion === DEVELOP_VERSION
const signed = (v) => `${v > 0 ? '+' : ''}${Math.round(v)}`
const dev = (key, sign, rest) => ({
  key, ...rest,
  get: (e) => sign * getEdit(resolve(e), key),
  put: (e, v) => ({ dev: setEdit(e.dev, key, sign * v - getEdit(resolve({ ...e, dev: {} }), key)) }),
  reset: (e) => ({ dev: setEdit(e.dev, key, 0) }),
})
const NEW_SLIDERS = [
  { key: 'light.exp', label: 'Exposure', min: -3, max: 3, step: 0.05, get: (e) => getEdit(e.dev, 'light.exp'), put: (e, v) => ({ dev: setEdit(e.dev, 'light.exp', v) }), reset: (e) => ({ dev: setEdit(e.dev, 'light.exp', 0) }), show: (v) => `${v > 0 ? '+' : ''}${v.toFixed(1)}` },
  { key: 'strength', label: 'Filter strength', min: 0, max: 1, step: 0.01, get: (e) => e.strength ?? 1, put: (e, v) => ({ strength: v }), reset: () => ({ strength: 1 }), show: (v) => `${Math.round(v * 100)}%` },
  dev('fx.grain', 1, { label: 'Grain', min: 0, max: 100, step: 1, show: (v) => `${Math.round(v)}` }),
  dev('fx.vig', -1, { label: 'Vignette', min: 0, max: 100, step: 1, show: (v) => `${Math.round(v)}` }),
  { key: 'color.temp', label: 'Warmth', min: -100, max: 100, step: 1, get: (e) => getEdit(e.dev, 'color.temp'), put: (e, v) => ({ dev: setEdit(e.dev, 'color.temp', v) }), reset: (e) => ({ dev: setEdit(e.dev, 'color.temp', 0) }), show: signed },
]
const OLD_SLIDERS = SLIDERS.map((s) => ({ ...s, key: s.k, put: (e, v) => ({ [s.k]: v }), reset: () => ({ [s.k]: RESET[s.k] }) }))
const slidersOf = (e) => (isNew(e) ? NEW_SLIDERS : OLD_SLIDERS)
// Another look: its own grain and vignette come with it
const withLook = (e, preset) => (isNew(e) ? { preset, dev: NEW_SLIDERS.filter((s) => s.key.startsWith('fx.')).reduce((d, s) => setEdit(d, s.key, 0), e.dev) } : { preset, renderVersion: CAMERA_RENDER_VERSION, grain: null, vig: null })
const MAX_PREVIEW_ZOOM = 4

function Editor({ shot, onClose, onHome }) {
  const toast = useToast()
  const { update } = useStore()
  const preview = useRef(null)
  const canvas = useRef(null)
  const reel = useRef(null)
  const controls = useRef(null)
  const controlsScroll = useRef(0)
  const touches = useRef(new Map())
  const pinch = useRef(null)
  const [src, setSrc] = useState(null)
  const [draft, setDraft] = useState(shot.edits)
  const [tab, setTab] = useState('looks')
  const [raw, setRaw] = useState(false)
  const [expanded, setExpanded] = useState(false)
  const [previewLong, setPreviewLong] = useState(0)
  const [thumbs, setThumbs] = useState({})
  const [busy, setBusy] = useState(false)
  const [asking, setAsking] = useState(false) // "Save your edit?" before going Home with changes
  const date = new Date(shot.date)
  const dirty = JSON.stringify(draft) !== JSON.stringify(shot.edits)
  const home = () => (dirty ? setAsking(true) : onHome())
  const set = (patch) => setDraft((d) => ({ ...d, ...patch }))
  const root = useRef(null)
  useFullLayer(root, () => expanded ? setExpanded(false) : onClose())

  const resetZoom = () => {
    pinch.current = null
    canvas.current.style.transform = ''
  }
  const startCompareOrPinch = (e) => {
    if (e.button !== 0 || e.target.closest('button') || !src) return
    if (e.pointerType !== 'touch') { setRaw(true); return }

    const points = touches.current
    if (points.size >= 2) return
    e.currentTarget.setPointerCapture(e.pointerId)
    points.set(e.pointerId, { x: e.clientX, y: e.clientY })
    if (points.size === 1) { setRaw(true); return }

    const [a, b] = points.values()
    const frame = e.currentTarget.getBoundingClientRect()
    pinch.current = {
      frame,
      distance: Math.max(1, Math.hypot(b.x - a.x, b.y - a.y)),
      x: (a.x + b.x) / 2 - frame.left,
      y: (a.y + b.y) / 2 - frame.top,
    }
    setRaw(false)
  }
  const movePinch = (e) => {
    const points = touches.current
    if (!points.has(e.pointerId)) return
    points.set(e.pointerId, { x: e.clientX, y: e.clientY })
    const start = pinch.current
    if (!start) return

    const [a, b] = points.values()
    const { frame } = start
    const scale = Math.min(MAX_PREVIEW_ZOOM, Math.max(1, Math.hypot(b.x - a.x, b.y - a.y) / start.distance))
    const x = Math.min(0, Math.max(frame.width * (1 - scale), (a.x + b.x) / 2 - frame.left - start.x * scale))
    const y = Math.min(0, Math.max(frame.height * (1 - scale), (a.y + b.y) / 2 - frame.top - start.y * scale))
    canvas.current.style.transform = `translate(${x}px, ${y}px) scale(${scale})`
  }
  const endCompareOrPinch = (e) => {
    if (e.pointerType === 'touch' && !touches.current.delete(e.pointerId)) return
    if (pinch.current) resetZoom()
    setRaw(false)
  }
  const togglePreview = () => {
    if (!expanded) controlsScroll.current = controls.current.scrollTop
    resetZoom()
    setRaw(false)
    setExpanded(!expanded)
  }
  const selectTab = (next) => {
    if (tab === next) return
    controls.current.scrollTop = 0
    setTab(next)
  }

  useLayoutEffect(() => {
    if (!expanded) controls.current.scrollTop = controlsScroll.current
  }, [expanded])

  useLayoutEffect(() => {
    const frame = preview.current
    const measure = () => {
      const { width, height } = frame.getBoundingClientRect()
      setPreviewLong(Math.min(1440, Math.round(Math.max(width, height) * Math.min(2, window.devicePixelRatio || 1))))
    }
    const observer = new ResizeObserver(measure)
    observer.observe(frame)
    measure()
    return () => observer.disconnect()
  }, [])

  useEffect(() => { sourceOf(shot).then(setSrc).catch(() => toast("Couldn't open this photo", 'err')) }, [shot.photo]) // eslint-disable-line react-hooks/exhaustive-deps

  // the looks, made from this photo
  useEffect(() => {
    if (!src) return
    const t = setTimeout(() => {
      const out = {}
      for (const p of PRESETS) out[p.id] = renderThumb(src, { ...draft, ...withLook(draft, p.id), ratio: '1:1', fx: null, leak: null, stamp: false }, date, 144)
      setThumbs(out)
      reel.current?.querySelector(`[data-id="${draft.preset}"]`)?.scrollIntoView({ inline: 'center', block: 'nearest' })
    }, 60)
    return () => clearTimeout(t)
  }, [src]) // eslint-disable-line react-hooks/exhaustive-deps

  // draw the preview (once per frame at most, while sliding)
  useEffect(() => {
    if (!src || !previewLong) return
    const id = requestAnimationFrame(() => {
      const c = canvas.current
      if (!c) return
      const ctx = c.getContext('2d')
      if (raw) {
        const ar = ratioById(draft.ratio).ar
        const cr = cropOf(src.width, src.height, ar)
        c.width = Math.round(ar >= 1 ? previewLong : previewLong * ar)
        c.height = Math.round(ar >= 1 ? previewLong / ar : previewLong)
        ctx.drawImage(src, cr.x, cr.y, cr.w, cr.h, 0, 0, c.width, c.height)
        return
      }
      const out = renderCanvas(src, draft, date, previewLong)
      c.width = out.width
      c.height = out.height
      ctx.drawImage(out, 0, 0)
    })
    return () => cancelAnimationFrame(id)
  }, [src, draft, raw, previewLong]) // eslint-disable-line react-hooks/exhaustive-deps

  const done = async (then = onClose) => {
    if (!src) return
    setBusy(true)
    try {
      if (dirty) {
        const view = await uploadView(src, draft, date)
        await update(shot.id, { edits: draft, view })
        if (shot.view && shot.view !== view) deletePhoto(shot.view)
      }
      then()
    } catch (e) { toast(`Couldn't save the edit: ${e?.message || e}`, 'err') } finally { setBusy(false) }
  }

  return (
    <div className={`rc rc-editor ${expanded ? 'rc-expanded' : ''}`} ref={root} role="dialog" aria-modal="true" aria-label="Edit photo" tabIndex={-1}>
      <div className="rc-top">
        <div className="rc-side"><button type="button" className="icon-btn" onClick={onClose} aria-label="Cancel"><Icon name="x" /></button></div>
        <div className="rc-title">Edit</div>
        <div className="rc-side end">
          <button type="button" className="icon-btn" onClick={home} aria-label="Home"><Icon name="home" /></button>
          <button type="button" className="icon-btn rc-done" onClick={() => done()} disabled={busy || !src} aria-label="Save edit"><Icon name="check" /></button>
        </div>
      </div>
      {asking && <AskSave busy={busy} onKeep={() => setAsking(false)} onDiscard={onHome} onSave={() => done(onHome)} />}
      <div className="rc-stage">
        <div
          ref={preview}
          className="rc-view rc-edit-view"
          style={{ '--ar': ratioById(draft.ratio).ar }}
          onPointerDown={startCompareOrPinch}
          onPointerMove={movePinch}
          onPointerUp={endCompareOrPinch}
          onPointerLeave={(e) => { if (e.pointerType !== 'touch') endCompareOrPinch(e) }}
          onPointerCancel={endCompareOrPinch}
          onLostPointerCapture={endCompareOrPinch}
          onContextMenu={(e) => e.preventDefault()}
        >
          <canvas ref={canvas} aria-label="Edited photo" />
          {raw ? <span className="rc-raw">Original</span> : <span className="rc-hint">Hold to compare</span>}
          <button type="button" className="rc-expand" onClick={togglePreview} aria-label={expanded ? 'Restore editing controls' : 'Expand preview'} aria-expanded={expanded}>
            <Icon name={expanded ? 'collapse' : 'expand'} />
          </button>
        </div>
      </div>

      <div className="rc-panel" hidden={expanded}>
        <div className="seg rc-seg" role="tablist">
          <button type="button" role="tab" aria-selected={tab === 'looks'} className={tab === 'looks' ? 'on' : ''} onClick={() => selectTab('looks')}>Looks</button>
          <button type="button" role="tab" aria-selected={tab === 'adjust'} className={tab === 'adjust' ? 'on' : ''} onClick={() => selectTab('adjust')}>Adjust</button>
        </div>

        <div className="rc-panel-scroll" ref={controls}>
          {tab === 'looks' ? (
            <>
              <div className="rc-reel" ref={reel} role="listbox" aria-label="Looks">
                {PRESETS.map((p) => (
                  <button key={p.id} type="button" data-id={p.id} role="option" aria-selected={p.id === draft.preset} className={`rc-card ${p.id === draft.preset ? 'on' : ''}`} onClick={() => set(withLook(draft, p.id))}>
                    <span className="rc-card-img">{thumbs[p.id] && <img src={thumbs[p.id]} alt="" draggable="false" />}</span>
                    <span className="rc-card-name">{p.name}</span>
                  </button>
                ))}
              </div>
              <div className="rc-opts">
                <div className="rc-chips" role="group" aria-label="Shape">
                  {RATIOS.map((r) => <button key={r.id} type="button" className={`chip ${draft.ratio === r.id ? 'on' : ''}`} onClick={() => set({ ratio: r.id })}>{r.id}</button>)}
                </div>
                <div className="rc-chips">
                  <button type="button" className={`chip ${draft.stamp ? 'on' : ''}`} onClick={() => set({ stamp: !draft.stamp })}><Icon name="cal" />Date</button>
                </div>
              </div>
            </>
          ) : (
            <div className="rc-sliders">
              <div className="rc-fxbox">
                <span className="rc-fxlabel">Effect</span>
                <FxCards fx={fxOf(draft)} onPick={(v) => setDraft((d) => withFx(d, v))} />
                <FxSliders fx={fxOf(draft)} onChange={(v) => setDraft((d) => ({ ...d, fx: v }))} />
                {fxOf(draft)?.id === 'leak' && <button type="button" className="chip rc-newleak" onClick={() => set({ leak: makeLeak() })}><Icon name="shuffle" />New leak</button>}
              </div>
              {slidersOf(draft).map((s) => {
                const v = s.get(draft)
                return (
                  <label key={s.key} className="rc-slider">
                    <span>{s.label}<b>{s.show(v)}</b></span>
                    <input type="range" min={s.min} max={s.max} step={s.step} value={v} onChange={(e) => set(s.put(draft, Number(e.target.value)))} onDoubleClick={() => set(s.reset(draft))} />
                  </label>
                )
              })}
              <button type="button" className="link rc-reset" onClick={() => setDraft((d) => slidersOf(d).reduce((e, s) => ({ ...e, ...s.reset(e) }), d))}>Reset adjustments</button>
            </div>
          )}
        </div>
      </div>
    </div>
  )
}

function AskSave({ busy, onKeep, onDiscard, onSave }) {
  const root = useRef(null)
  useFullLayer(root, onKeep)
  return (
    <div className="rc-ask" ref={root} tabIndex={-1} role="dialog" aria-modal="true" aria-labelledby="rc-ask-title" onClick={(e) => { if (e.target === e.currentTarget) onKeep() }}>
      <div className="rc-ask-card">
        <h3 id="rc-ask-title">Save your edit?</h3>
        <p>You changed this photo. Save it before going Home?</p>
        <div className="rc-ask-row">
          <button type="button" className="btn ghost sm" onClick={onKeep}>Keep editing</button>
          <button type="button" className="btn danger sm" onClick={onDiscard}>Discard</button>
          <button type="button" className="btn sm" onClick={onSave} disabled={busy}>{busy ? 'Saving…' : 'Save'}</button>
        </div>
      </div>
    </div>
  )
}
