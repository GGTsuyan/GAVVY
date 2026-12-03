// Gavvy Cam gallery: every photo taken with Gavvy Cam, kept on this phone.
// Each photo keeps its original shot, so its look can be changed any time:
// Edit (look, shape, date stamp, light leak, exposure, strength, grain, vignette, warmth),
// Download (share sheet → Save Image puts it in Photos), or Save to Memories (opens the memory form first).
import { lazy, Suspense, useEffect, useRef, useState } from 'react'
import { Icon, useBackClose, useToast } from './ui'
import { toISO, fmt } from '../lib/dates'
import { PRESETS, RATIOS, presetById, ratioById, cropOf, effGrain, effVig, makeLeak, renderCanvas, renderFinal, renderThumb, blobToCanvas, saveToPhone, putShot, deleteShot } from '../lib/retro'

// originals, decoded (a few at a time)
const MemoryEditor = lazy(() => import('../pages/Memories').then((m) => ({ default: m.Editor })))

const cache = new Map()
async function sourceOf(shot) {
  if (cache.has(shot.id)) return cache.get(shot.id)
  const p = blobToCanvas(shot.src)
  cache.set(shot.id, p)
  if (cache.size > 4) cache.delete(cache.keys().next().value)
  return p
}

export default function CamGallery({ shots, setShots, startEdit, onClose, onHome }) {
  useBackClose(onClose)
  const [open, setOpen] = useState(startEdit || null)
  const [editing, setEditing] = useState(startEdit || null)
  const shot = shots.find((s) => s.id === open)

  return (
    <div className="rc rc-gal">
      <div className="rc-top">
        <div className="rc-side"><button type="button" className="icon-btn" onClick={onClose} aria-label="Back to camera"><Icon name="left" /></button></div>
        <div className="rc-title">Gallery <span>{shots.length}</span></div>
        <div className="rc-side end"><button type="button" className="icon-btn" onClick={onHome} aria-label="Home"><Icon name="home" /></button></div>
      </div>
      {shots.length ? (
        <div className="rc-grid">
          {shots.map((s) => (
            <button key={s.id} type="button" onClick={() => setOpen(s.id)} aria-label={`Photo from ${fmt(toISO(new Date(s.date)))}`}>
              <img src={s.thumb} alt="" loading="lazy" />
            </button>
          ))}
        </div>
      ) : (
        <div className="rc-empty">Photos you take with Gavvy Cam show up here.</div>
      )}
      {shot && !editing && <Viewer shot={shot} setShots={setShots} onEdit={() => setEditing(shot.id)} onClose={() => setOpen(null)} onHome={onHome} />}
      {shot && editing && <Editor shot={shot} setShots={setShots} onHome={onHome} onClose={() => { setEditing(null); if (startEdit && open === startEdit) setOpen(startEdit) }} />}
    </div>
  )
}

function Viewer({ shot, setShots, onEdit, onClose, onHome }) {
  useBackClose(onClose)
  const toast = useToast()
  const [url, setUrl] = useState(null)
  const [busy, setBusy] = useState('')
  const [memFile, setMemFile] = useState(null) // the finished photo, while the memory form is open
  const date = new Date(shot.date)

  useEffect(() => {
    let alive = true, u = null
    ;(async () => {
      try {
        const src = await sourceOf(shot)
        const c = renderCanvas(src, shot.edits, date, 1600)
        const b = await new Promise((r) => c.toBlob(r, 'image/jpeg', 0.9))
        if (alive && b) { u = URL.createObjectURL(b); setUrl(u) }
      } catch { if (alive) toast("Couldn't open this photo", 'err') }
    })()
    return () => { alive = false; if (u) URL.revokeObjectURL(u) }
  }, [shot]) // eslint-disable-line react-hooks/exhaustive-deps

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

  const remove = async () => {
    if (!window.confirm('Delete this photo from the Gavvy Cam gallery?')) return
    await deleteShot(shot.id).catch(() => {})
    cache.delete(shot.id)
    setShots((l) => l.filter((s) => s.id !== shot.id))
    onClose()
  }

  return (
    <div className="rc rc-viewer">
      <div className="rc-top">
        <div className="rc-side"><button type="button" className="icon-btn" onClick={onClose} aria-label="Back to gallery"><Icon name="left" /></button></div>
        <div className="rc-title">{fmt(toISO(date))}<span>{presetById(shot.edits.preset).name} · {shot.edits.ratio}</span></div>
        <div className="rc-side end">
          <button type="button" className="icon-btn" onClick={onHome} aria-label="Home"><Icon name="home" /></button>
          <button type="button" className="icon-btn" onClick={remove} aria-label="Delete photo"><Icon name="trash" /></button>
        </div>
      </div>
      <div className="rc-stage">
        <img className="rc-photo" src={url || shot.thumb} alt="" style={{ '--ar': ratioById(shot.edits.ratio).ar }} />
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

function Editor({ shot, setShots, onClose, onHome }) {
  useBackClose(onClose)
  const toast = useToast()
  const canvas = useRef(null)
  const reel = useRef(null)
  const [src, setSrc] = useState(null)
  const [draft, setDraft] = useState(shot.edits)
  const [tab, setTab] = useState('looks')
  const [raw, setRaw] = useState(false)
  const [thumbs, setThumbs] = useState({})
  const [busy, setBusy] = useState(false)
  const [asking, setAsking] = useState(false) // "Save your edit?" before going Home with changes
  const date = new Date(shot.date)
  const dirty = JSON.stringify(draft) !== JSON.stringify(shot.edits)
  const home = () => (dirty ? setAsking(true) : onHome())
  const set = (patch) => setDraft((d) => ({ ...d, ...patch }))

  useEffect(() => { sourceOf(shot).then(setSrc).catch(() => toast("Couldn't open this photo", 'err')) }, [shot]) // eslint-disable-line react-hooks/exhaustive-deps

  // the looks, made from this photo
  useEffect(() => {
    if (!src) return
    const t = setTimeout(() => {
      const out = {}
      for (const p of PRESETS) out[p.id] = renderThumb(src, { ...draft, preset: p.id, ratio: '1:1', leak: null, stamp: false }, date, 144)
      setThumbs(out)
      reel.current?.querySelector(`[data-id="${draft.preset}"]`)?.scrollIntoView({ inline: 'center', block: 'nearest' })
    }, 60)
    return () => clearTimeout(t)
  }, [src]) // eslint-disable-line react-hooks/exhaustive-deps

  // draw the preview (once per frame at most, while sliding)
  useEffect(() => {
    if (!src) return
    const id = requestAnimationFrame(() => {
      const c = canvas.current
      if (!c) return
      const box = c.parentElement.getBoundingClientRect()
      const long = Math.min(1440, Math.round(Math.max(box.width, box.height) * Math.min(2, window.devicePixelRatio || 1)))
      const ctx = c.getContext('2d')
      if (raw) {
        const ar = ratioById(draft.ratio).ar
        const cr = cropOf(src.width, src.height, ar)
        c.width = Math.round(ar >= 1 ? long : long * ar)
        c.height = Math.round(ar >= 1 ? long / ar : long)
        ctx.drawImage(src, cr.x, cr.y, cr.w, cr.h, 0, 0, c.width, c.height)
        return
      }
      const out = renderCanvas(src, draft, date, long)
      c.width = out.width
      c.height = out.height
      ctx.drawImage(out, 0, 0)
    })
    return () => cancelAnimationFrame(id)
  }, [src, draft, raw]) // eslint-disable-line react-hooks/exhaustive-deps

  const done = async (then = onClose) => {
    if (!src) return
    setBusy(true)
    try {
      const next = { ...shot, edits: draft, thumb: renderThumb(src, draft, date) }
      await putShot(next)
      setShots((l) => l.map((s) => (s.id === shot.id ? next : s)))
      then()
    } catch (e) { toast(`Couldn't save the edit: ${e?.message || e}`, 'err') } finally { setBusy(false) }
  }

  return (
    <div className="rc rc-editor">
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
          className="rc-view rc-edit-view"
          style={{ '--ar': ratioById(draft.ratio).ar }}
          onPointerDown={() => setRaw(true)}
          onPointerUp={() => setRaw(false)}
          onPointerLeave={() => setRaw(false)}
          onPointerCancel={() => setRaw(false)}
          onContextMenu={(e) => e.preventDefault()}
        >
          <canvas ref={canvas} aria-label="Edited photo" />
          {raw ? <span className="rc-raw">Original</span> : <span className="rc-hint">Hold to compare</span>}
        </div>
      </div>

      <div className="rc-panel">
        <div className="seg rc-seg" role="tablist">
          <button type="button" role="tab" aria-selected={tab === 'looks'} className={tab === 'looks' ? 'on' : ''} onClick={() => setTab('looks')}>Looks</button>
          <button type="button" role="tab" aria-selected={tab === 'adjust'} className={tab === 'adjust' ? 'on' : ''} onClick={() => setTab('adjust')}>Adjust</button>
        </div>

        {tab === 'looks' ? (
          <>
            <div className="rc-reel" ref={reel} role="listbox" aria-label="Looks">
              {PRESETS.map((p) => (
                <button key={p.id} type="button" data-id={p.id} role="option" aria-selected={p.id === draft.preset} className={`rc-card ${p.id === draft.preset ? 'on' : ''}`} onClick={() => set({ preset: p.id, grain: null, vig: null })}>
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
                <button type="button" className={`chip ${draft.leak ? 'on' : ''}`} onClick={() => set({ leak: draft.leak ? null : makeLeak() })}><Icon name="leak" />Leak</button>
                {draft.leak && <button type="button" className="chip" onClick={() => set({ leak: makeLeak() })} aria-label="New light leak"><Icon name="shuffle" /></button>}
              </div>
            </div>
          </>
        ) : (
          <div className="rc-sliders">
            {SLIDERS.map((s) => {
              const v = s.get(draft)
              return (
                <label key={s.k} className="rc-slider">
                  <span>{s.label}<b>{s.show(v)}</b></span>
                  <input type="range" min={s.min} max={s.max} step={s.step} value={v} onChange={(e) => set({ [s.k]: Number(e.target.value) })} onDoubleClick={() => set({ [s.k]: RESET[s.k] })} />
                </label>
              )
            })}
            <button type="button" className="link rc-reset" onClick={() => set(RESET)}>Reset adjustments</button>
          </div>
        )}
      </div>
    </div>
  )
}

function AskSave({ busy, onKeep, onDiscard, onSave }) {
  useBackClose(onKeep)
  return (
    <div className="rc-ask" role="dialog" aria-modal="true" aria-labelledby="rc-ask-title" onClick={(e) => { if (e.target === e.currentTarget) onKeep() }}>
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
