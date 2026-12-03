// Gavvy Cam: a retro camera with built-in looks (4S, digicam, film, flip phone…).
// Opened from the camera button in the top bar. Photos go to the phone (share sheet → Save Image),
// nothing is uploaded to Gavvy.
// - live preview through the chosen look; swipe the preview or tap a card to change it
// - hold a card to see the original
// - flash, self-timer, light leak (before or after the shot), date stamp on the looks that have one
// - pick a photo from the library to run it through any look
import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { Icon, useBackClose, useToast } from './ui'
import { getStream, stopShared } from './Camera'
import { PRESETS, presetById, createRenderer, makeLeak, renderFinal, saveToPhone, loadImageFile, stampText } from '../lib/retro'

const load = (k, d) => { try { return localStorage.getItem(k) ?? d } catch { return d } }
const save = (k, v) => { try { localStorage.setItem(k, v) } catch { /* ignore */ } }
const wait = (ms) => new Promise((r) => setTimeout(r, ms))
const nextFrame = (v) => new Promise((r) => (v.requestVideoFrameCallback ? v.requestVideoFrameCallback(() => r()) : requestAnimationFrame(() => r())))
const TIMERS = [0, 3, 10]
const SRC_MAX = 2048

// A little buzz: Android vibrates; iPhone (Safari 18+) gives a tick from a hidden switch
function haptic() {
  try { navigator.vibrate?.(20) } catch { /* ignore */ }
  try {
    const l = document.createElement('label')
    const i = document.createElement('input')
    i.type = 'checkbox'
    i.setAttribute('switch', '')
    l.appendChild(i)
    l.style.display = 'none'
    document.body.appendChild(l)
    l.click()
    l.remove()
  } catch { /* ignore */ }
}

// The square middle of the video frame, as you see it (selfies mirrored)
function grab(v, mirror) {
  const side = Math.min(v.videoWidth, v.videoHeight)
  const c = document.createElement('canvas')
  c.width = c.height = Math.min(SRC_MAX, side)
  const ctx = c.getContext('2d')
  if (mirror) { ctx.translate(c.width, 0); ctx.scale(-1, 1) }
  ctx.imageSmoothingQuality = 'high'
  ctx.drawImage(v, (v.videoWidth - side) / 2, (v.videoHeight - side) / 2, side, side, 0, 0, c.width, c.height)
  return c
}

export default function RetroCam({ onClose }) {
  useBackClose(onClose)
  const toast = useToast()
  const video = useRef(null)
  const view = useRef(null)
  const gallery = useRef(null)
  const reel = useRef(null)
  const renderer = useRef(null)
  const hold = useRef(0)
  const swipe = useRef(null)
  const countRef = useRef(null)

  const [facing, setFacing] = useState(() => load('gavvy-retro-facing', 'environment'))
  const [presetId, setPresetId] = useState(() => presetById(load('gavvy-retro-preset', '4s')).id)
  const [flash, setFlash] = useState(() => load('gavvy-retro-flash', 'off') === 'on')
  const [leakOn, setLeakOn] = useState(() => load('gavvy-retro-leak', 'off') === 'on')
  const [stamp, setStamp] = useState(() => load('gavvy-retro-stamp', 'on') === 'on')
  const [timer, setTimer] = useState(() => Number(load('gavvy-retro-timer', '0')) || 0)
  const [state, setState] = useState('starting') // starting | live | error | denied
  const [torch, setTorch] = useState(false)
  const [shot, setShot] = useState(null) // { source, date, seed, leak }
  const [last, setLast] = useState(null) // { shot, thumb }
  const [raw, setRaw] = useState(false)
  const [count, setCount] = useState(0)
  const [snap, setSnap] = useState(0)
  const [flashing, setFlashing] = useState(false)
  const [busy, setBusy] = useState(false)
  const [thumbs, setThumbs] = useState({})
  const [label, setLabel] = useState(0)
  const [wake, setWake] = useState(0)
  const [previewLeak, setPreviewLeak] = useState(() => makeLeak())

  const preset = presetById(presetId)
  const front = facing === 'user'
  const live = state === 'live' && !shot

  // what the drawing loop reads every frame
  const cur = useRef({})
  cur.current = { preset, front, raw, leak: leakOn ? previewLeak : null }

  // ---- camera ----
  useEffect(() => {
    let alive = true
    setState((s) => (s === 'live' ? s : 'starting'))
    ;(async () => {
      try {
        const s = await getStream(facing, null, facing)
        if (!alive) return
        const v = video.current
        if (v.srcObject !== s) v.srcObject = s
        await v.play().catch(() => {})
        const track = s.getVideoTracks()[0]
        setTorch(!!track?.getCapabilities?.().torch)
        setState('live')
        track?.addEventListener('ended', () => alive && setWake((n) => n + 1), { once: true })
      } catch (e) {
        if (alive) setState(e?.name === 'NotAllowedError' ? 'denied' : 'error')
      }
    })()
    return () => { alive = false }
  }, [facing, wake])

  useEffect(() => {
    const onVis = () => { if (!document.hidden) setWake((n) => n + 1) }
    document.addEventListener('visibilitychange', onVis)
    return () => {
      document.removeEventListener('visibilitychange', onVis)
      clearInterval(countRef.current)
      stopShared()
      window.dispatchEvent(new Event('gavvy-cam-wake')) // the Locket camera picks its stream back up
    }
  }, [])

  // ---- drawing ----
  const sizeFor = (p) => {
    const css = view.current?.clientWidth || 360
    return Math.min(p.out, Math.round(css * Math.min(2, window.devicePixelRatio || 1)), 1080)
  }

  useEffect(() => {
    renderer.current = createRenderer(view.current.querySelector('canvas'))
    if (!renderer.current) setState('error')
  }, [])

  // live preview
  useEffect(() => {
    if (!live || !renderer.current) return
    let id = 0
    const loop = () => {
      const v = video.current, c = cur.current
      if (v?.readyState >= 2) renderer.current.draw(v, c.preset, { size: sizeFor(c.preset), mirror: c.front, raw: c.raw, leak: c.leak })
      id = requestAnimationFrame(loop)
    }
    id = requestAnimationFrame(loop)
    return () => cancelAnimationFrame(id)
  }, [live])

  // the shot (after taking it, or a photo from the library)
  useEffect(() => {
    if (!shot || !renderer.current) return
    const r = renderer.current
    r.draw(shot.source, preset, { size: sizeFor(preset), seed: shot.seed, raw, leak: shot.leak })
    if (raw) return
    const t = document.createElement('canvas')
    t.width = t.height = 120
    t.getContext('2d').drawImage(r.canvas, 0, 0, 120, 120)
    setLast({ shot, thumb: t.toDataURL('image/jpeg', 0.7) })
  }, [shot, preset, raw]) // eslint-disable-line react-hooks/exhaustive-deps

  // little previews on the cards, made from one frame
  useEffect(() => {
    if (state !== 'live') return
    const t = setTimeout(() => {
      const v = video.current
      if (!v?.videoWidth) return
      const tr = createRenderer(document.createElement('canvas'), true)
      if (!tr) return
      const src = grab(v, front)
      const out = {}
      PRESETS.forEach((p, i) => { tr.draw(src, p, { size: 144, seed: 0.5, upload: i === 0 }); out[p.id] = tr.canvas.toDataURL('image/jpeg', 0.75) })
      tr.gl.getExtension('WEBGL_lose_context')?.loseContext()
      setThumbs(out)
    }, 700)
    return () => clearTimeout(t)
  }, [state, facing]) // eslint-disable-line react-hooks/exhaustive-deps

  // ---- presets ----
  const pick = (id) => {
    setPresetId(id)
    save('gavvy-retro-preset', id)
    setLabel((n) => n + 1)
    reel.current?.querySelector(`[data-id="${id}"]`)?.scrollIntoView({ inline: 'center', block: 'nearest', behavior: 'smooth' })
  }
  useEffect(() => { reel.current?.querySelector(`[data-id="${presetId}"]`)?.scrollIntoView({ inline: 'center', block: 'nearest' }) }, []) // eslint-disable-line react-hooks/exhaustive-deps
  const step = (d) => {
    const i = PRESETS.findIndex((p) => p.id === presetId)
    pick(PRESETS[(i + d + PRESETS.length) % PRESETS.length].id)
  }
  const onTouchStart = (e) => { const t = e.touches[0]; swipe.current = e.touches.length === 1 ? { x: t.clientX, y: t.clientY } : null }
  const onTouchEnd = (e) => {
    const s = swipe.current
    swipe.current = null
    if (!s) return
    const t = e.changedTouches[0]
    const dx = t.clientX - s.x, dy = t.clientY - s.y
    if (Math.abs(dx) > 40 && Math.abs(dx) > Math.abs(dy) * 1.5) step(dx < 0 ? 1 : -1)
  }
  const holdStart = () => { clearTimeout(hold.current); hold.current = setTimeout(() => setRaw(true), 220) }
  const holdEnd = () => { clearTimeout(hold.current); setRaw(false) }

  // ---- toggles ----
  const toggle = (setter, key, value) => { setter(value); save(key, value === true ? 'on' : value === false ? 'off' : String(value)) }
  const toggleLeak = () => {
    if (shot) setShot({ ...shot, leak: shot.leak ? null : makeLeak() })
    else toggle(setLeakOn, 'gavvy-retro-leak', !leakOn)
  }
  const flip = () => { const n = front ? 'environment' : 'user'; save('gavvy-retro-facing', n); setFacing(n) }

  // ---- shooting ----
  async function take(autoSave) {
    const v = video.current
    if (!v?.videoWidth) return
    setBusy(true)
    haptic()
    const track = video.current.srcObject?.getVideoTracks?.()[0]
    let source
    try {
      if (flash && !front && torch) {
        await track.applyConstraints({ advanced: [{ torch: true }] }).catch(() => {})
        await wait(450)
        await nextFrame(v)
        source = grab(v, front)
        track.applyConstraints({ advanced: [{ torch: false }] }).catch(() => {})
      } else if (flash) {
        setFlashing(true)
        await wait(320)
        await nextFrame(v)
        source = grab(v, front)
        setFlashing(false)
      } else {
        source = grab(v, front)
      }
    } finally { setFlashing(false); setBusy(false) }
    setSnap((n) => n + 1)
    const s = { source, date: new Date(), seed: Math.random(), leak: leakOn ? previewLeak : null }
    setPreviewLeak(makeLeak()) // the next one gets a different leak
    setShot(s)
    if (autoSave) keep(s)
  }

  async function keep(s = shot) {
    if (!s || busy) return
    setBusy(true)
    try {
      const blob = await renderFinal(s.source, preset, { leak: s.leak, seed: s.seed, stamp, date: s.date })
      const how = await saveToPhone(blob, s.date)
      toast(how === 'shared' ? 'Saved' : 'Downloaded')
      setShot(null)
    } catch (e) {
      if (e?.name === 'AbortError') { /* closed the share sheet */ }
      else if (e?.name === 'NotAllowedError') toast('Tap the save button to keep it')
      else toast(`Couldn't save: ${e?.message || e}`, 'err')
    } finally { setBusy(false) }
  }

  const shutter = () => {
    if (shot) return keep()
    if (count) { clearInterval(countRef.current); setCount(0); return }
    if (!timer) return take(true)
    let n = timer
    setCount(n)
    countRef.current = setInterval(() => {
      n -= 1
      if (n > 0) { setCount(n); return }
      clearInterval(countRef.current)
      setCount(0)
      take(false) // too long after the tap for the share sheet; the save button is right there
    }, 1000)
  }

  const onPick = async (e) => {
    const f = e.target.files?.[0]
    e.target.value = ''
    if (!f) return
    try {
      const { canvas, date } = await loadImageFile(f, SRC_MAX)
      setShot({ source: canvas, date, seed: Math.random(), leak: leakOn ? makeLeak() : null })
    } catch { toast("Couldn't open that photo", 'err') }
  }

  const leakShown = shot ? !!shot.leak : leakOn
  const showStamp = preset.stamp && stamp && !raw
  const canShoot = shot || state === 'live'

  return (
    <div className="rc" data-no-pull>
      <div className="rc-top">
        <button type="button" className="icon-btn" onClick={onClose} aria-label="Close camera"><Icon name="x" /></button>
        <div className="rc-brand">Gavvy Cam</div>
        <button type="button" className="icon-btn" onClick={() => gallery.current.click()} aria-label="Filter a photo from your library"><Icon name="photo" /></button>
      </div>

      <div className="rc-body">
        <div className="rc-view" ref={view} onTouchStart={onTouchStart} onTouchEnd={onTouchEnd}>
          <video ref={video} playsInline muted autoPlay aria-hidden="true" />
          <canvas aria-label={`Preview, ${preset.name}`} />
          {showStamp && <span className="rc-stamp">{stampText(shot?.date || new Date())}</span>}
          {snap > 0 && <i key={snap} className="rc-snap" aria-hidden="true" />}
          {label > 0 && <span key={label} className="rc-name">{preset.name}</span>}
          {count > 0 && <span key={count} className="rc-count">{count}</span>}
          {raw && <span className="rc-raw">Original</span>}
          {!shot && state !== 'live' && (
            <div className="cam-msg">
              {state === 'starting' && 'Opening camera…'}
              {state === 'error' && <>Camera isn't available here.<br />Pick a photo to filter instead.</>}
              {state === 'denied' && <>Camera is blocked.<br /><span className="small">In Safari: tap <b>aA</b> → Website Settings → Camera → Allow.<br />Or pick a photo to filter.</span></>}
            </div>
          )}
          <div className="rc-tools left">
            {!shot && state === 'live' && (
              <>
                <button type="button" className={`rc-tool ${flash ? 'on' : ''}`} onClick={() => toggle(setFlash, 'gavvy-retro-flash', !flash)} aria-label={flash ? 'Flash on' : 'Flash off'} aria-pressed={flash}><Icon name={flash ? 'bolt' : 'bolt-off'} /></button>
                <button type="button" className={`rc-tool ${timer ? 'on' : ''}`} onClick={() => toggle(setTimer, 'gavvy-retro-timer', TIMERS[(TIMERS.indexOf(timer) + 1) % TIMERS.length])} aria-label={timer ? `Self-timer ${timer} seconds` : 'Self-timer off'}>
                  <Icon name="timer" />{timer > 0 && <b>{timer}</b>}
                </button>
              </>
            )}
          </div>
          <div className="rc-tools right">
            {(shot || state === 'live') && (
              <button type="button" className={`rc-tool ${leakShown ? 'on' : ''}`} onClick={toggleLeak} aria-label={leakShown ? 'Light leak on' : 'Light leak off'} aria-pressed={leakShown}><Icon name="leak" /></button>
            )}
            {preset.stamp && (shot || state === 'live') && (
              <button type="button" className={`rc-tool ${stamp ? 'on' : ''}`} onClick={() => toggle(setStamp, 'gavvy-retro-stamp', !stamp)} aria-label={stamp ? 'Date stamp on' : 'Date stamp off'} aria-pressed={stamp}><Icon name="cal" /></button>
            )}
          </div>
        </div>

        <div className="rc-reel" ref={reel} role="listbox" aria-label="Looks">
          {PRESETS.map((p) => (
            <button
              key={p.id}
              type="button"
              data-id={p.id}
              role="option"
              aria-selected={p.id === presetId}
              className={`rc-card ${p.id === presetId ? 'on' : ''}`}
              onClick={() => pick(p.id)}
              onPointerDown={holdStart}
              onPointerUp={holdEnd}
              onPointerLeave={holdEnd}
              onPointerCancel={holdEnd}
              onContextMenu={(e) => e.preventDefault()}
            >
              <span className="rc-card-img">{thumbs[p.id] && <img src={thumbs[p.id]} alt="" draggable="false" />}</span>
              <span className="rc-card-name">{p.name}</span>
            </button>
          ))}
        </div>
      </div>

      <div className="rc-bar">
        {shot ? (
          <button type="button" className="cam-side" onClick={() => setShot(null)} aria-label="Back to camera"><Icon name="left" /></button>
        ) : last ? (
          <button type="button" className="rc-last" onClick={() => setShot(last.shot)} aria-label="Last photo"><img src={last.thumb} alt="" /></button>
        ) : <span className="rc-gap" />}
        <button type="button" className={`cam-shutter ${shot ? 'rc-save' : ''} ${count ? 'counting' : ''}`} onClick={shutter} disabled={!canShoot || busy} aria-label={shot ? 'Save to Photos' : count ? 'Cancel timer' : 'Take photo'}>
          <span>{shot && <Icon name="download" />}</span>
        </button>
        {shot ? (
          shot.leak ? <button type="button" className="cam-side" onClick={() => setShot({ ...shot, leak: makeLeak() })} aria-label="New light leak"><Icon name="shuffle" /></button> : <span className="rc-gap" />
        ) : (
          <button type="button" className="cam-side" onClick={flip} disabled={state === 'starting'} aria-label="Switch camera"><Icon name="flip" /></button>
        )}
      </div>

      <input ref={gallery} type="file" accept="image/*" hidden onChange={onPick} />
      {flashing && createPortal(<div className="cam-flash" aria-hidden="true" />, document.body)}
    </div>
  )
}
